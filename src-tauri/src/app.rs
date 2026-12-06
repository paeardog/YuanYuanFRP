//! Application state shared by all Tauri commands.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter};
use tokio::sync::{oneshot, Mutex};

use crate::autostart;
use crate::loghub::{LogHub, LogSource};
use crate::runner::Runner;
use crate::store::{validate_settings, Store};
use crate::types::{
    AppState, AppUpdateProgress, DownloadProgress, ProcessFailure, Profile, ProfileProcess,
    RuntimeInfo, Settings, ValidationIssue, STATUS_ERROR, STATUS_STOPPED,
};
use crate::update::{cleanup_app_updates, download_app_update, Updater};
use crate::validation::validate_profile;

#[derive(Default)]
pub(crate) struct Operations {
    // A manual action invalidates startup auto-connect.
    generation: u64,
    connections: BTreeMap<String, Connection>,
    install: Option<FrpcInstall>,
    closing: bool,
}

struct FrpcInstall {
    cancel: Option<oneshot::Sender<()>>,
}

struct Connection {
    runner: Runner,
    source: LogSource,
    retry_at: Option<Instant>,
    reconnect: bool,
}

impl Operations {
    fn begin_install(&mut self) -> oneshot::Receiver<()> {
        debug_assert!(self.install.is_none());
        let (cancel, cancelled) = oneshot::channel();
        self.install = Some(FrpcInstall { cancel: Some(cancel) });
        cancelled
    }

    fn request_install_cancel(&mut self) -> bool {
        let Some(install) = &mut self.install else {
            return false;
        };
        // Keep the install active until its worker has dropped the download and sent its final event.
        if let Some(cancel) = install.cancel.take() {
            let _ = cancel.send(());
        }
        true
    }

    pub(crate) async fn has_child(&self, id: &str) -> bool {
        if let Some(connection) = self.connections.get(id) {
            connection.runner.snapshot().await.has_child
        } else {
            false
        }
    }

    pub(crate) fn forget_profile(&mut self, id: &str) {
        self.connections.remove(id);
    }

    async fn has_running_children(&self) -> bool {
        for connection in self.connections.values() {
            if connection.runner.snapshot().await.has_child {
                return true;
            }
        }
        false
    }

    async fn stop_connection(&mut self, id: &str) -> Result<(), String> {
        if let Some(connection) = self.connections.get_mut(id) {
            connection.retry_at = None;
            connection.reconnect = false;
            connection.runner.stop().await?;
        }
        self.forget_profile(id);
        Ok(())
    }

    async fn stop_connections(&mut self) -> Result<(), String> {
        let ids: Vec<_> = self.connections.keys().cloned().collect();
        let mut errors = Vec::new();
        for id in ids {
            if let Err(error) = self.stop_connection(&id).await {
                errors.push(error);
            }
        }
        if errors.is_empty() {
            Ok(())
        } else {
            Err(errors.join("。"))
        }
    }
}

pub struct App {
    pub(crate) operations: Mutex<Operations>,
    pub store: Mutex<Store>,
    pub logs: Arc<LogHub>,
    updater: Mutex<Updater>,
    runtime: Mutex<RuntimeInfo>,
    app_update_active: Mutex<bool>,
}

impl App {
    pub fn new(config_dir: PathBuf, app_dir: &Path) -> Self {
        cleanup_app_updates(&config_dir.join("temp"));
        let mut store = Store::load(config_dir);
        let logs = Arc::new(LogHub::new(1000));
        for warning in store.take_load_warnings() {
            logs.add_with_level("warning", &warning);
        }
        let updater = Updater::new(app_dir, store.dir());

        Self {
            operations: Mutex::new(Operations::default()),
            store: Mutex::new(store),
            logs,
            updater: Mutex::new(updater),
            runtime: Mutex::new(RuntimeInfo::default()),
            app_update_active: Mutex::new(false),
        }
    }

    pub async fn snapshot(&self) -> AppState {
        let operation = self.operations.lock().await;
        self.snapshot_with(&operation).await
    }

    async fn snapshot_with(&self, operation: &Operations) -> AppState {
        let (profiles, active_profile_id, settings) = {
            let store = self.store.lock().await;
            (
                store.profiles().to_vec(),
                store.active_profile_id().to_string(),
                store.settings().clone(),
            )
        };
        let mut processes = Vec::with_capacity(operation.connections.len());
        for (id, connection) in &operation.connections {
            let child = connection.runner.snapshot().await;
            processes.push(ProfileProcess {
                profile_id: id.clone(),
                status: child.status,
                running: child.has_child,
                reconnecting: connection.retry_at.is_some(),
                pid: child.pid,
                started_at: child.started_at,
            });
        }
        let selected = processes
            .iter()
            .find(|process| process.profile_id == active_profile_id);
        let mut runtime = self.runtime.lock().await.clone();
        if let Some(process) = selected {
            runtime.pid = process.pid;
            runtime.started_at.clone_from(&process.started_at);
        }
        AppState {
            profiles,
            active_profile_id,
            running: selected.is_some_and(|process| process.running),
            status: selected
                .map_or_else(|| STATUS_STOPPED.into(), |process| process.status.clone()),
            settings,
            runtime,
            processes,
        }
    }

    pub(crate) async fn emit_state(&self, app: &AppHandle, operation: &Operations) {
        let state = self.snapshot_with(operation).await;
        let _ = app.emit("state:changed", state);
    }

    pub async fn validate(&self, profile: &Profile) -> Vec<ValidationIssue> {
        let store = self.store.lock().await;
        validate_profile(profile, store.profiles(), &profile.id)
    }

    pub async fn change_settings(&self, app: &AppHandle, settings: Settings) -> Result<(), String> {
        validate_settings(&settings)?;
        let operation = self.operations.lock().await;
        let mut store = self.store.lock().await;
        let previous = store.settings().clone();
        let changed = previous.auto_start != settings.auto_start
            || (settings.auto_start && previous.start_minimized != settings.start_minimized);

        if changed {
            Self::apply_autostart(&settings).inspect_err(|err| {
                self.logs
                    .add_with_level("error", &format!("更新开机启动设置失败：{err}"));
            })?;
        }
        if let Err(err) = store.update_settings(settings) {
            if changed {
                if let Err(rollback) = Self::apply_autostart(&previous) {
                    self.logs
                        .add_with_level("error", &format!("恢复开机启动设置失败：{rollback}"));
                }
            }
            self.logs
                .add_with_level("error", &format!("保存应用设置失败：{err}"));
            return Err(err);
        }
        drop(store);
        self.emit_state(app, &operation).await;
        Ok(())
    }

    fn apply_autostart(settings: &Settings) -> Result<(), String> {
        if settings.auto_start {
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            autostart::enable(&exe.to_string_lossy(), settings.start_minimized)
        } else {
            autostart::disable()
        }
    }

    async fn prepare_profile(&self, id: &str) -> Result<(Profile, PathBuf, PathBuf), String> {
        let (profile, store_dir) = {
            let store = self.store.lock().await;
            let profile = store
                .find_profile(id)
                .cloned()
                .ok_or_else(|| "请先选择一个配置".to_string())?;

            if let Some(issue) = validate_profile(&profile, store.profiles(), &profile.id).first() {
                return Err(issue.message.clone());
            }
            (profile, store.dir().to_path_buf())
        };

        let updater = self.updater.lock().await;
        let version = updater.verify_binary().await;
        let info = updater.info_for_version(version.as_deref().unwrap_or_default());
        *self.runtime.lock().await = info;
        version?;

        Ok((profile, store_dir, updater.binary_path()))
    }

    async fn selected_or(&self, profile_id: Option<&str>) -> String {
        if let Some(profile_id) = profile_id {
            return profile_id.to_owned();
        }
        self.store.lock().await.active_profile_id().to_owned()
    }

    async fn profile_source(&self, id: &str) -> LogSource {
        self.store
            .lock()
            .await
            .find_profile(id)
            .map(LogSource::for_profile)
            .unwrap_or_default()
    }

    async fn start_connection(
        &self,
        operation: &mut Operations,
        id: &str,
        restart: bool,
    ) -> Result<(), String> {
        if operation.closing {
            return Err("应用正在退出".into());
        }
        if operation.install.is_some() {
            return Err("请等待 frpc 安装完成后再启动".into());
        }
        if let Some(connection) = operation.connections.get_mut(id) {
            connection.retry_at = None;
            if !restart {
                let _ = connection.runner.check_exit().await;
                if connection.runner.snapshot().await.has_child {
                    return Ok(());
                }
            }
        }

        let (profile, store_dir, frpc_path) = self.prepare_profile(id).await?;
        let connection = operation
            .connections
            .entry(id.to_owned())
            .or_insert_with(|| Connection {
                runner: Runner::new(self.logs.clone()),
                source: LogSource::default(),
                retry_at: None,
                reconnect: false,
            });

        if restart {
            connection.runner.stop().await?;
        }
        connection.source = LogSource::for_profile(&profile);
        connection
            .runner
            .start(&profile, &store_dir, &frpc_path)
            .await?;
        connection.reconnect = true;
        Ok(())
    }

    pub async fn start(
        &self,
        app: &AppHandle,
        profile_id: Option<&str>,
        restart: bool,
    ) -> Result<(), String> {
        let mut operation = self.operations.lock().await;
        if operation.install.is_none() && !operation.closing {
            operation.generation += 1;
        }
        let id = self.selected_or(profile_id).await;
        let result = self.start_connection(&mut operation, &id, restart).await;
        if let Err(err) = &result {
            let action = if restart { "重启" } else { "启动" };
            let source = self.profile_source(&id).await;
            self.logs
                .add_profile_line("error", &format!("frpc {action}失败：{err}"), &source);
        }
        self.emit_state(app, &operation).await;
        result
    }

    pub async fn stop(&self, app: &AppHandle, profile_id: Option<&str>) -> Result<(), String> {
        let mut operation = self.operations.lock().await;
        operation.generation += 1;
        let id = self.selected_or(profile_id).await;
        let result = operation.stop_connection(&id).await;
        if let Err(err) = &result {
            let source = self.profile_source(&id).await;
            self.logs
                .add_profile_line("error", &format!("停止 frpc 失败：{err}"), &source);
        }
        self.emit_state(app, &operation).await;
        result
    }

    pub async fn stop_all(&self, app: &AppHandle) -> Result<(), String> {
        let mut operation = self.operations.lock().await;
        operation.generation += 1;
        let result = operation.stop_connections().await;
        if let Err(err) = &result {
            self.logs
                .add_with_level("error", &format!("停止全部 frpc 进程时出错：{err}"));
        }
        self.emit_state(app, &operation).await;
        result
    }

    pub async fn activate(&self, app: &AppHandle, id: &str) -> Result<(), String> {
        let mut operation = self.operations.lock().await;
        {
            let mut store = self.store.lock().await;
            if id == store.active_profile_id() {
                return Ok(());
            }
            store.set_active_profile(id)?;
        }
        operation.generation += 1;
        self.emit_state(app, &operation).await;
        Ok(())
    }

    pub async fn monitor_exit(&self, app: &AppHandle) {
        let mut operation = self.operations.lock().await;
        if operation.closing {
            return;
        }
        let auto_reconnect = self.store.lock().await.settings().auto_reconnect;
        let install_in_progress = operation.install.is_some();
        let mut changed = false;
        let mut ready = Vec::new();
        let mut failures = Vec::new();
        for (id, connection) in &mut operation.connections {
            if !auto_reconnect && connection.retry_at.take().is_some() {
                changed = true;
            }
            if let Some(exit) = connection.runner.check_exit().await {
                changed = true;
                failures.push(ProcessFailure {
                    profile_id: id.clone(),
                    profile_name: connection.source.profile_name.to_string(),
                    status: exit.status,
                    message: exit.message,
                });
                if auto_reconnect && connection.reconnect {
                    connection.retry_at = Some(Instant::now() + Duration::from_secs(5));
                    self.logs.add_profile_line(
                        "warning",
                        "frpc 意外退出，5 秒后自动重连",
                        &connection.source,
                    );
                }
            }
            if !install_in_progress
                && connection
                    .retry_at
                    .is_some_and(|time| time <= Instant::now())
            {
                connection.retry_at = None;
                ready.push(id.clone());
                changed = true;
            }
        }
        for id in ready {
            if let Err(err) = self.start_connection(&mut operation, &id, false).await {
                let source = self.profile_source(&id).await;
                let message = format!("自动重连失败：{err}");
                self.logs.add_profile_line("error", &message, &source);
                failures.push(ProcessFailure {
                    profile_id: id.clone(),
                    profile_name: source.profile_name.to_string(),
                    status: STATUS_ERROR.into(),
                    message,
                });
            }
        }
        if changed {
            self.emit_state(app, &operation).await;
        }
        for failure in failures {
            let _ = app.emit("process:failed", failure);
        }
    }

    pub async fn frpc_versions(&self, app: &AppHandle) -> Result<Vec<String>, String> {
        let versions = crate::update::list_versions().await.inspect_err(|err| {
            self.logs
                .add_with_level("warning", &format!("获取 frpc 版本列表失败：{err}"));
        })?;
        // 列表按新到旧返回；顺带回填 latest，避免「最新版本」为空时跳过旧版警告。
        if let Some(latest) = versions.first() {
            // Match start and check_for_update: acquire operations before updater.
            let operation = self.operations.lock().await;
            if !operation.closing && operation.install.is_none() {
                let mut updater = self.updater.lock().await;
                updater.set_latest_version(latest.clone());
                *self.runtime.lock().await = updater.installed_info().await;
                self.emit_state(app, &operation).await;
            }
        }
        Ok(versions)
    }

    pub async fn check_for_update(&self, app: &AppHandle) -> Result<RuntimeInfo, String> {
        if self.operations.lock().await.install.is_some() {
            return Err("frpc 安装正在进行".into());
        }
        let latest = Updater::latest_version().await.inspect_err(|err| {
            self.logs
                .add_with_level("warning", &format!("检查 frpc 更新失败：{err}"));
        })?;

        let operation = self.operations.lock().await;
        if operation.closing || operation.install.is_some() {
            return Ok(self.snapshot_with(&operation).await.runtime);
        }
        let mut updater = self.updater.lock().await;
        updater.set_latest_version(latest);
        *self.runtime.lock().await = updater.installed_info().await;
        self.emit_state(app, &operation).await;
        Ok(self.snapshot_with(&operation).await.runtime)
    }

    pub async fn download_app_update(self: &Arc<Self>, app: &AppHandle) -> Result<(), String> {
        {
            let mut active = self.app_update_active.lock().await;
            if *active {
                return Err("应用更新正在进行".into());
            }
            *active = true;
        }
        let result = self.run_app_update(app).await;
        if let Err(error) = &result {
            let _ = app.emit(
                "app-update:progress",
                AppUpdateProgress {
                    stage: "error".into(),
                    error: error.clone(),
                    ..Default::default()
                },
            );
            self.logs
                .add_with_level("warning", &format!("下载应用更新失败：{error}"));
            *self.app_update_active.lock().await = false;
        }
        result
    }

    async fn run_app_update(self: &Arc<Self>, app: &AppHandle) -> Result<(), String> {
        #[cfg(not(windows))]
        {
            let _ = app;
            return Err("应用内更新仅支持 Windows".into());
        }
        #[cfg(windows)]
        {
            if self.operations.lock().await.closing {
                return Err("应用正在退出".into());
            }
            let (temp_root, current_version) = {
                let store = self.store.lock().await;
                (store.dir().join("temp"), app.package_info().version.to_string())
            };
            let package = download_app_update(&current_version, &temp_root, |progress| {
                let _ = app.emit("app-update:progress", progress);
            })
            .await?;
            let _ = app.emit(
                "app-update:progress",
                AppUpdateProgress {
                    stage: "launching".into(),
                    percent: 100,
                    ..Default::default()
                },
            );
            let mut command = tokio::process::Command::new(&package.installer);
            command.arg("/UPDATE").current_dir(&package.dir);
            command.creation_flags(0x0800_0000);
            let child = command.spawn().map_err(|error| {
                let _ = std::fs::remove_dir_all(&package.dir);
                format!("启动更新安装器失败：{error}")
            })?;
            let _ = app.emit(
                "app-update:progress",
                AppUpdateProgress {
                    stage: "launched".into(),
                    percent: 100,
                    ..Default::default()
                },
            );
            self.logs
                .add_with_level("info", "应用更新安装包已下载并启动，准备退出当前程序");
            drop(child);
            let state = self.clone();
            let exit_app = app.clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(Duration::from_millis(300)).await;
                if let Err(error) = state.shutdown(&exit_app).await {
                    state
                        .logs
                        .add_with_level("error", &format!("更新前退出程序失败：{error}"));
                    exit_app.exit(0);
                }
            });
            Ok(())
        }
    }

    pub async fn install(
        self: &Arc<Self>,
        app: &AppHandle,
        on_launch: bool,
        version: Option<String>,
    ) -> Result<(), String> {
        let mut operation = self.operations.lock().await;
        if operation.install.is_some() {
            return Ok(());
        }
        if operation.closing {
            return Err("应用正在退出".into());
        }
        if operation.has_running_children().await {
            return Err("请先停止全部 frpc 进程再更新".into());
        }

        let source = {
            let store = self.store.lock().await;
            if on_launch && store.settings().auto_install_frpc != Some(true) {
                return Err("尚未允许自动下载安装 frpc".into());
            }
            store.settings().frpc_source.clone()
        };
        let resume_startup = on_launch && operation.generation == 0;
        operation.generation += 1;
        let generation = operation.generation;
        let cancelled = operation.begin_install();
        let state = self.clone();
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            if state
                .run_install(&app, &source, version, cancelled)
                .await
                && resume_startup
            {
                state.connect_on_startup(&app, generation, true).await;
            }
        });
        Ok(())
    }

    pub async fn cancel_install(&self) -> Result<(), String> {
        if self.operations.lock().await.request_install_cancel() {
            Ok(())
        } else {
            Err("当前没有正在进行的 frpc 下载".into())
        }
    }

    async fn run_install(
        &self,
        app: &AppHandle,
        source: &str,
        version: Option<String>,
        cancelled: oneshot::Receiver<()>,
    ) -> bool {
        self.logs.add_with_level("info", "开始下载安装并校验 frpc");
        let terminal_progress = std::sync::Mutex::new(None::<DownloadProgress>);
        let install = async {
            let mut updater = self.updater.lock().await;
            updater.set_source(source);
            let report = |progress: DownloadProgress| {
                if progress.active {
                    let _ = app.emit("update:progress", progress);
                } else if let Ok(mut terminal) = terminal_progress.lock() {
                    *terminal = Some(progress);
                }
            };
            let result = match &version {
                Some(version) => updater.install_version(version, report).await,
                None => updater.install_latest(report).await,
            };
            let info = updater.installed_info().await;
            (result, info)
        };
        let (result, info) = tokio::select! {
            biased;
            _ = cancelled => {
                let mut operation = self.operations.lock().await;
                if operation.closing {
                    operation.install = None;
                    return false;
                }
                self.logs.add_with_level("info", "frpc 下载安装已取消");
                self.emit_state(app, &operation).await;
                let _ = app.emit(
                    "update:progress",
                    DownloadProgress {
                        active: false,
                        stage: "cancelled".into(),
                        percent: 0,
                        downloaded: 0,
                        total: 0,
                        error: String::new(),
                    },
                );
                operation.install = None;
                return false;
            }
            outcome = install => outcome,
        };

        let mut operation = self.operations.lock().await;
        if operation.closing {
            operation.install = None;
            return false;
        }
        match &result {
            Ok(()) => self
                .logs
                .add_with_level("info", &format!("frpc {} 安装完成", info.version)),
            Err(err) => self
                .logs
                .add_with_level("error", &format!("frpc 安装失败：{err}")),
        }
        *self.runtime.lock().await = info;
        self.emit_state(app, &operation).await;
        if let Ok(Some(progress)) = terminal_progress.into_inner() {
            let _ = app.emit("update:progress", progress);
        }
        operation.install = None;
        result.is_ok()
    }

    pub async fn startup(&self, app: &AppHandle) {
        let installed = {
            let mut operation = self.operations.lock().await;
            if operation.closing || operation.install.is_some() {
                return;
            }
            let info = self.updater.lock().await.installed_info().await;
            let installed = info.installed;
            *self.runtime.lock().await = info;
            self.emit_state(app, &operation).await;
            if operation.generation != 0 {
                return;
            }

            let settings = self.store.lock().await.settings().clone();
            if !installed && settings.auto_install_frpc == Some(true) {
                let cancelled = operation.begin_install();
                drop(operation);
                self.run_install(app, &settings.frpc_source, None, cancelled)
                    .await
            } else {
                installed
            }
        };
        self.connect_on_startup(app, 0, installed).await;
    }

    async fn connect_on_startup(&self, app: &AppHandle, generation: u64, installed: bool) {
        let mut operation = self.operations.lock().await;
        if operation.generation != generation || operation.closing {
            return;
        }
        let (auto_connect, id) = {
            let store = self.store.lock().await;
            (
                store.settings().auto_connect,
                store.active_profile_id().to_owned(),
            )
        };
        if auto_connect && !id.is_empty() {
            if !installed {
                self.logs
                    .add_with_level("warning", "frpc 不可用，已跳过启动时自动连接");
            } else if let Err(err) = self.start_connection(&mut operation, &id, false).await {
                let source = self.profile_source(&id).await;
                self.logs
                    .add_profile_line("error", &format!("启动时自动连接失败：{err}"), &source);
            }
            self.emit_state(app, &operation).await;
        }
    }

    pub async fn shutdown(&self, app: &AppHandle) -> Result<(), String> {
        let mut operation = self.operations.lock().await;
        if operation.closing {
            return Ok(());
        }
        operation.generation += 1;
        operation.closing = true;
        if let Err(err) = operation.stop_connections().await {
            operation.closing = false;
            self.logs
                .add_with_level("error", &format!("退出前停止 frpc 失败：{err}"));
            self.emit_state(app, &operation).await;
            return Err(err);
        }
        if operation.request_install_cancel() {
            // Let the install future drop its staging directory before exit.
            drop(self.updater.lock().await);
        }
        app.exit(0);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cancelled_install_keeps_its_slot_until_the_worker_finishes() {
        let mut operation = Operations::default();
        assert!(!operation.request_install_cancel());

        let mut first = operation.begin_install();
        assert!(operation.request_install_cancel());
        assert_eq!(first.try_recv(), Ok(()));
        assert!(operation.install.is_some());
        assert!(operation.request_install_cancel());

        // The first worker has now finished handling cancellation.
        operation.install = None;
        let mut second = operation.begin_install();
        assert_eq!(second.try_recv(), Err(oneshot::error::TryRecvError::Empty));
        assert!(operation.request_install_cancel());
        assert_eq!(second.try_recv(), Ok(()));
    }
}

import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

// ---------------------------------------------------------------------------
// Wire types — mirror src-tauri/src/types.rs (camelCase over the bridge).
// ---------------------------------------------------------------------------

export type ProxyType = "tcp" | "udp" | "http" | "https";

export interface ProxyConfig {
  id: string;
  name: string;
  type: ProxyType;
  localIP: string;
  localPort: number;
  remotePort: number;
  customDomains: string[];
  disabled: boolean;
}

export interface Profile {
  id: string;
  name: string;
  serverAddr: string;
  serverPort: number;
  publicHost: string;
  token: string;
  proxies: ProxyConfig[];
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  language: string;
  theme: string;
  themeStyle: string;
  themeColor: string;
  closeToTray: boolean;
  autoStart: boolean;
  autoConnect: boolean;
  autoUpdate: boolean;
  autoInstallFrpc: boolean | null;
  autoCheckAppUpdates: boolean | null;
  startMinimized: boolean;
  frpcSource: string;
  autoReconnect: boolean;
}

export interface RuntimeInfo {
  probed: boolean;
  installed: boolean;
  version: string;
  latestVersion: string;
  path: string;
  updateAvailable: boolean;
  pid: number;
  startedAt: string;
}

export interface ProfileProcess {
  profileId: string;
  status: string;
  running: boolean;
  reconnecting: boolean;
  pid: number;
  startedAt: string;
}

export interface AppState {
  profiles: Profile[];
  activeProfileId: string;
  running: boolean;
  status: string;
  settings: Settings;
  runtime: RuntimeInfo;
  processes: ProfileProcess[];
}

export interface LogEntry {
  id: number;
  time: string;
  level: string;
  message: string;
  profileId: string;
  tunnel: string;
  /** "frpc" for child output, "app" for messages produced by the client. */
  source: string;
}

/** An frpc process failed after it was started (start failure or crash). */
export interface ProcessFailure {
  profileId: string;
  profileName: string;
  status: string;
  message: string;
}

export interface ValidationIssue {
  field: string;
  message: string;
}

export interface DownloadProgress {
  active: boolean;
  stage: string;
  percent: number;
  downloaded: number;
  total: number;
  error: string;
}

export type Unsubscribe = () => void;

// ---------------------------------------------------------------------------
// Environment detection
// ---------------------------------------------------------------------------

function isTauriEnvironment(): boolean {
  if (typeof window === "undefined") return false;
  return "__TAURI_INTERNALS__" in window || "__TAURI__" in window;
}

const isTauri = isTauriEnvironment();

export function isTauriApp(): boolean {
  return isTauri;
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

export async function getState(): Promise<AppState> {
  if (isTauri) return invoke<AppState>("get_state");
  return mockState();
}

export async function saveProfile(profile: Profile): Promise<Profile> {
  if (isTauri) return invoke<Profile>("save_profile", { profile });
  return saveMockProfile(profile);
}

export async function deleteProfile(id: string): Promise<void> {
  if (isTauri) return invoke<void>("delete_profile", { id });
  if (mockStateValue.processes.some((process) => process.profileId === id)) throw new Error("请先停止运行中的配置再删除");
  if (id === mockStateValue.activeProfileId) throw new Error("请先取消选择当前配置");
  mockStateValue.profiles = mockStateValue.profiles.filter((p) => p.id !== id);
}

export async function duplicateProfile(id: string): Promise<Profile> {
  if (isTauri) return invoke<Profile>("duplicate_profile", { id });
  const src = mockStateValue.profiles.find((p) => p.id === id);
  if (!src) throw new Error("配置不存在");
  const baseName = `${src.name} 副本`;
  let name = baseName;
  for (let suffix = 1; mockStateValue.profiles.some((p) => p.name === name); suffix++) {
    name = `${baseName} ${suffix}`;
  }
  return saveMockProfile({
    ...src,
    id: "",
    name,
    proxies: src.proxies.map((p) => ({ ...p, id: "" })),
  });
}

export async function activateProfile(id: string): Promise<void> {
  if (isTauri) return invoke<void>("activate_profile", { id });
  if (id && !mockStateValue.profiles.some((p) => p.id === id)) throw new Error("配置不存在");
  mockStateValue.activeProfileId = id;
}

let mockNextProcessId = 1000;

export async function start(profileId?: string): Promise<void> {
  if (isTauri) return invoke<void>("start", { profileId });
  const id = profileId ?? mockStateValue.activeProfileId;
  const profile = mockStateValue.profiles.find((item) => item.id === id);
  if (!profile) throw new Error("请先选择一个配置");
  if (!mockStateValue.runtime.installed) throw new Error("请先安装 frpc");
  if (mockStateValue.processes.some((process) => process.profileId === id)) return;
  mockStateValue.processes.push({
    profileId: id,
    status: "running",
    running: true,
    reconnecting: false,
    startedAt: new Date().toISOString(),
    pid: ++mockNextProcessId,
  });
  addMockLog(`[${profile.name}] frpc 已启动（预览模式）`, profile.id);
}

export async function stop(profileId?: string): Promise<void> {
  if (isTauri) return invoke<void>("stop", { profileId });
  const id = profileId ?? mockStateValue.activeProfileId;
  if (mockStateValue.processes.some((process) => process.profileId === id)) {
    const profile = mockStateValue.profiles.find((item) => item.id === id);
    addMockLog(`[${profile?.name ?? id}] frpc 已停止（预览模式）`, id);
  }
  mockStateValue.processes = mockStateValue.processes.filter((process) => process.profileId !== id);
}

export async function stopAll(): Promise<void> {
  if (isTauri) return invoke<void>("stop_all");
  for (const process of mockStateValue.processes) await stop(process.profileId);
}

export async function restart(profileId?: string): Promise<void> {
  if (isTauri) return invoke<void>("restart", { profileId });
  await stop(profileId);
  await start(profileId);
}

export async function getLogs(): Promise<LogEntry[]> {
  if (isTauri) return invoke<LogEntry[]>("get_logs");
  return mockLogEntries.slice();
}

export async function clearLogs(): Promise<number> {
  if (isTauri) return invoke<number>("clear_logs");
  mockLogEntries.length = 0;
  return mockNextLogId;
}

export async function validateProfile(profile: Profile): Promise<ValidationIssue[]> {
  if (isTauri) return invoke<ValidationIssue[]>("validate_profile", { profile });
  return validateMockProfile(profile);
}

export async function updateSettings(settings: Settings): Promise<void> {
  if (isTauri) return invoke<void>("update_settings", { settings });
  mockStateValue.settings = settings;
}

export async function checkForUpdate(): Promise<RuntimeInfo> {
  if (isTauri) return invoke<RuntimeInfo>("check_for_update");
  return { ...mockStateValue.runtime };
}

export interface AppReleaseCheck {
  latestVersion: string | null;
  updateAvailable: boolean;
}

export interface AppUpdateProgress {
  stage: string;
  percent: number;
  downloaded: number;
  total: number;
  error: string;
}

export async function checkAppUpdate(onLaunch = false): Promise<AppReleaseCheck> {
  if (isTauri) return invoke<AppReleaseCheck>("check_app_update", { onLaunch });
  return { latestVersion: null, updateAvailable: false };
}

export async function downloadAppUpdate(): Promise<void> {
  if (isTauri) return invoke<void>("download_app_update");
  throw new Error("浏览器预览不支持应用内更新");
}

export async function openAppReleases(): Promise<void> {
  if (isTauri) return invoke<void>("open_app_releases");
  window.open("https://github.com/paeardog/YuanYuanFRP/releases", "_blank", "noopener,noreferrer");
}

export async function installUpdate(onLaunch = false, version?: string): Promise<void> {
  if (isTauri) return invoke<void>("install_update", { onLaunch, version: version ?? null });
  if (mockStateValue.processes.length) throw new Error("请先停止全部 frpc 进程再更新");
  mockStateValue.runtime = {
    ...mockStateValue.runtime,
    installed: true,
    version: version ?? "0.72.0",
    latestVersion: "0.72.0",
    updateAvailable: false,
  };
  addMockLog("frpc 已安装（预览模式）");
}

export async function listFrpcVersions(): Promise<string[]> {
  if (isTauri) return invoke<string[]>("list_frpc_versions");
  return ["0.72.0", "0.71.1", "0.70.0", "0.61.1"];
}

export async function cancelUpdate(): Promise<void> {
  if (isTauri) return invoke<void>("cancel_update");
}

export async function hideWindow(): Promise<void> {
  if (isTauri) return invoke<void>("hide_window");
}

export async function showWindow(): Promise<void> {
  if (isTauri) return invoke<void>("show_window");
}

export async function quit(): Promise<void> {
  if (isTauri) return invoke<void>("quit");
}

/** Opens (or reveals) the frpc TOML generated for a profile. */
export async function openConfigFile(profileId: string, reveal = false): Promise<string> {
  if (isTauri) return invoke<string>("open_config_file", { profileId, reveal });
  return "(browser preview) toml/<profile-id>.toml";
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

async function subscribe<T>(event: string, cb: (payload: T) => void): Promise<Unsubscribe> {
  if (!isTauri) return () => {};
  const unlisten: UnlistenFn = await listen<T>(event, (e) => cb(e.payload));
  return unlisten;
}

export function onStateChange(cb: (state: AppState) => void): Promise<Unsubscribe> {
  return subscribe<AppState>("state:changed", cb);
}

export function onLogsBatch(cb: (logs: LogEntry[]) => void): Promise<Unsubscribe> {
  if (!isTauri) {
    mockLogSubscribers.add(cb);
    return Promise.resolve(() => { mockLogSubscribers.delete(cb); });
  }
  return subscribe<LogEntry[]>("logs:batch", cb);
}

export function onProcessFailed(cb: (failure: ProcessFailure) => void): Promise<Unsubscribe> {
  return subscribe<ProcessFailure>("process:failed", cb);
}

export function onUpdateProgress(cb: (progress: DownloadProgress) => void): Promise<Unsubscribe> {
  return subscribe<DownloadProgress>("update:progress", cb);
}

export function onAppUpdateProgress(cb: (progress: AppUpdateProgress) => void): Promise<Unsubscribe> {
  return subscribe<AppUpdateProgress>("app-update:progress", cb);
}

// ---------------------------------------------------------------------------
// Browser preview data (never used inside the Tauri shell)
// ---------------------------------------------------------------------------

const mockStateValue: AppState = {
  profiles: [
    {
      id: "demo-home",
      name: "家庭服务器",
      serverAddr: "frp.example.com",
      serverPort: 7000,
      publicHost: "home.example.com",
      token: "",
      proxies: [
        {
          id: "p1",
          name: "SSH",
          type: "tcp",
          localIP: "127.0.0.1",
          localPort: 22,
          remotePort: 6022,
          customDomains: [],
          disabled: false,
        },
        {
          id: "p2",
          name: "Web",
          type: "http",
          localIP: "127.0.0.1",
          localPort: 8080,
          remotePort: 0,
          customDomains: ["home.example.com"],
          disabled: false,
        },
      ],
      createdAt: "2026-11-26T12:00:00Z",
      updatedAt: "2026-11-26T12:00:00Z",
    },
    {
      id: "demo-office",
      name: "办公网络",
      serverAddr: "10.0.0.5",
      serverPort: 7000,
      publicHost: "",
      token: "",
      proxies: [
        {
          id: "p3",
          name: "RDP",
          type: "tcp",
          localIP: "127.0.0.1",
          localPort: 3389,
          remotePort: 6389,
          customDomains: [],
          disabled: false,
        },
      ],
      createdAt: "2026-11-26T12:00:00Z",
      updatedAt: "2026-11-26T12:00:00Z",
    },
  ],
  activeProfileId: "demo-home",
  running: false,
  status: "stopped",
  settings: {
    language: "zh-CN",
    theme: "system",
    themeStyle: "material",
    themeColor: "teal",
    closeToTray: true,
    autoStart: false,
    autoConnect: false,
    autoUpdate: true,
    autoInstallFrpc: null,
    autoCheckAppUpdates: null,
    startMinimized: false,
    frpcSource: "ghproxy",
    autoReconnect: true,
  },
  processes: [],
  runtime: {
    probed: true,
    installed: false,
    version: "",
    latestVersion: "0.72.0",
    path: "",
    updateAvailable: true,
    pid: 0,
    startedAt: "",
  },
};

function mockState(): AppState {
  const process = mockStateValue.processes.find((item) => item.profileId === mockStateValue.activeProfileId);
  return JSON.parse(JSON.stringify({
    ...mockStateValue,
    running: process?.running ?? false,
    status: process?.status ?? "stopped",
    runtime: {
      ...mockStateValue.runtime,
      pid: process?.pid ?? 0,
      startedAt: process?.startedAt ?? "",
    },
  }));
}

let mockNextProfileId = 0;

function saveMockProfile(profile: Profile): Profile {
  if (mockStateValue.processes.some((process) => process.profileId === profile.id)) {
    throw new Error("请先停止运行中的配置再修改");
  }
  const [issue] = validateMockProfile(profile);
  if (issue) throw new Error(issue.message);
  const idx = mockStateValue.profiles.findIndex((p) => p.id === profile.id);
  const now = new Date().toISOString();
  const saved: Profile = {
    ...profile,
    id: profile.id || `demo-profile-${++mockNextProfileId}`,
    name: profile.name.trim(),
    serverAddr: profile.serverAddr.trim(),
    publicHost: profile.publicHost?.trim() ?? "",
    proxies: profile.proxies.map((p, index) => ({
      ...p,
      id: p.id || `demo-tunnel-${++mockNextProfileId}-${index}`,
      name: p.name.trim(),
      localIP: p.localIP.trim() || "127.0.0.1",
      customDomains: p.customDomains.slice(),
    })),
    createdAt: idx >= 0 ? mockStateValue.profiles[idx].createdAt : now,
    updatedAt: now,
  };
  if (idx >= 0) {
    mockStateValue.profiles[idx] = saved;
  } else {
    mockStateValue.profiles.push(saved);
  }
  return saved;
}

function validateMockProfile(profile: Profile): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (field: string, message: string) => issues.push({ field, message });
  const validPort = (value: number) => Number.isInteger(value) && value > 0 && value <= 65535;
  const name = profile.name.trim().toLowerCase();
  if (!name) add("name", "配置名称不能为空");
  else if (mockStateValue.profiles.some((p) => p.id !== profile.id && p.name.toLowerCase() === name)) {
    add("name", "配置名称已存在");
  }
  const host = profile.serverAddr.trim();
  if (!host) add("serverAddr", "服务器地址不能为空");
  else if (!/^[\p{L}\d.:_-]+$/u.test(host)) add("serverAddr", "服务器地址应为域名或 IP");
  if (!validPort(profile.serverPort)) add("serverPort", "端口范围 1-65535");
  const publicHost = profile.publicHost?.trim() ?? "";
  const validPublicHost = publicHost.includes(":")
    ? URL.canParse(`http://[${publicHost}]/`)
    : publicHost.length <= 254
      && publicHost.replace(/\.$/, "").split(".").every(label => /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(label));
  if (publicHost && !validPublicHost) {
    add("publicHost", "访问地址应为域名或 IP，且无需填写端口。");
  }

  const names = new Set<string>();
  for (const [index, tunnel] of profile.proxies.entries()) {
    if (tunnel.disabled) continue;
    const field = `proxies[${index}].`;
    const tunnelName = tunnel.name.trim().toLowerCase();
    if (!tunnelName) add(`${field}name`, "隧道名称不能为空");
    else if (names.has(tunnelName)) add(`${field}name`, "隧道名称重复");
    names.add(tunnelName);
    if (!validPort(tunnel.localPort)) add(`${field}localPort`, "本地端口范围 1-65535");
    if (tunnel.type === "http" || tunnel.type === "https") {
      if (!tunnel.customDomains.some((domain) => domain.trim())) {
        add(`${field}customDomains`, "HTTP/HTTPS 隧道需要至少一个域名");
      }
    } else if (!validPort(tunnel.remotePort)) {
      add(`${field}remotePort`, "远程端口范围 1-65535");
    }
  }
  return issues;
}

const mockLogEntries: LogEntry[] = [
  { id: 1, time: new Date().toISOString(), level: "info", message: "已进入浏览器预览模式", profileId: "", tunnel: "", source: "app" },
];
const mockLogSubscribers = new Set<(batch: LogEntry[]) => void>();
let mockNextLogId = 1;

function addMockLog(message: string, profileId = "", tunnel = "") {
  const entry: LogEntry = { id: ++mockNextLogId, time: new Date().toISOString(), level: "info", message, profileId, tunnel, source: "app" };
  mockLogEntries.push(entry);
  if (mockLogEntries.length > 1000) mockLogEntries.shift();
  for (const cb of mockLogSubscribers) cb([entry]);
}

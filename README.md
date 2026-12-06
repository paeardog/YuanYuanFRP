# YuanYuanFRP

中文名：**源源FRP**

一个界面美观、资源占用低的 [FRP](https://github.com/fatedier/frp) 桌面客户端。

基于 **Tauri 2 (Rust) + Vue 3 + TypeScript** 开发。应用调用**外部官方 `frpc` 进程**，并提供安装和更新工具。

> 💡 设计原则：保持客户端轻量，frpc 作为独立进程运行，客户端只负责配置生成、进程管理与日志转发。

---

## ✨ 功能特性

- 🗂 **多 Profile 管理** —— 多个服务端/配置组一键切换，支持新建、复制、删除、激活
- 📌 **系统托盘** —— 可选择关闭窗口时驻留托盘，或退出并停止 frpc
- 🚀 **开机自启** —— Windows 写注册表 `Run`
- 📜 **实时日志** —— 支持搜索、级别筛选、暂停和清空，保留最近 1000 条并遮盖当前配置的令牌
- 🧩 **图形化配置 + 实时校验** —— 表单式填写，后端实时校验并生成标准 frpc TOML
- 🌙 **主题** —— 默认跟随系统深浅色，可手动切换深色 / 浅色，无边框自绘标题栏
- 🌐 **多语言** —— 中英双语
- ⬇️ **frpc 下载进度 + 国内加速源** —— 实时进度条，默认走国内镜像，失败自动回退官方源
- 🔄 **frpc 安装与更新** —— 可选择在启动时自动安装缺失或无法运行的 frpc。下载使用官方 SHA-256 校验，新文件通过版本自检后才替换现有文件

---

## 💧 Logo 的由来

Logo 就是那个哭哭啼啼的小家伙，没什么深意：

> **eardog.** 2026 年 11 月 28 日 19:28
> 没有钱钱
>
> **eardog.** 2026 年 11 月 28 日 19:28
> 当然哭哭啼啼
>
> **eardog.** 2026 年 11 月 28 日 19:28
> 我要写进说明文档

---

## 🖼 截图

> 待补充：请在此处放置应用截图。

```text
screenshots/
├── dashboard.png   # 总览 / 仪表盘
├── tunnels.png     # 隧道配置
├── logs.png        # 实时日志
└── settings.png    # 设置页
```

---

## ⬇️ 下载

前往 [Releases](https://github.com/paeardog/YuanYuanFRP/releases) 下载最新版本：

| 平台 | 文件 | 说明 |
|---|---|---|
| Windows 10/11 x64 | `YuanYuanFRP-Setup-<版本>.exe` | NSIS 安装器，可选择仅当前用户或所有用户 |
| macOS 10.15+ | `YuanYuanFRP_<版本>_universal.dmg` | 通用二进制，同时支持 Apple Silicon 与 Intel |

macOS 版本未使用 Apple 开发者证书签名及公证，首次打开若提示“无法验证开发者”，请右键点击应用选择“打开”，或执行：

```bash
xattr -dr com.apple.quarantine /Applications/YuanYuanFRP.app
```

---

## 🚀 快速开始

### 环境要求

- **Node.js** 20.19+（20.x）或 22.12+
- **Rust** 1.90+（Windows 推荐 `x86_64-pc-windows-msvc`）
- Windows 额外需要 **WebView2 Runtime**（Win11 自带）

### 开发

```bash
npm ci --prefix frontend
node frontend/node_modules/@tauri-apps/cli/tauri.js dev
```

### Windows 打包

```powershell
npm.cmd ci --prefix frontend
node frontend/node_modules/@tauri-apps/cli/tauri.js build --ci --no-sign --bundles nsis --target x86_64-pc-windows-msvc -- --locked
```

安装包生成在 `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/`。正式发布时使用发布者证书签名。

### 卸载

```bash
# 图形化：设置 → 应用 → YuanYuanFRP → 卸载
# 命令行（按安装位置二选一）：
"%PROGRAMFILES%\YuanYuanFRP\yuanyuanfrp.exe" --uninstall --yes
"%LOCALAPPDATA%\YuanYuanFRP\yuanyuanfrp.exe" --uninstall --yes
```

---

## 🧱 技术栈

| 层 | 技术 |
|---|---|
| 应用框架 | [Tauri 2](https://tauri.app) |
| 后端 | Rust（tokio / reqwest / serde） |
| 前端 | Vue 3 + TypeScript + Vite + naive-ui |
| 打包 | Tauri NSIS（安装时可选择仅当前用户或所有用户） |

---

## 🗂 项目结构

```
.
├── frontend/                  # Vue 前端
│   ├── src/
│   │   ├── api.ts             # Tauri invoke / event 封装（含浏览器预览 mock）
│   │   ├── store.ts           # 全局状态
│   │   └── components/        # TitleBar / Sidebar / Dashboard / Tunnels / Logs / Settings
│   └── dist/                  # 构建产物（被打包进 exe）
├── src-tauri/
│   ├── src/
│   │   ├── lib.rs             # 应用装配：窗口、托盘、日志推送、进程监控
│   │   ├── commands.rs        # 暴露给前端的 Tauri 命令
│   │   ├── app.rs             # 共享状态（store / runner / updater / logs）
│   │   ├── types.rs           # 数据模型（camelCase over the bridge）
│   │   ├── store.rs           # 配置持久化（%APPDATA%\YuanYuanFRP）
│   │   ├── runner.rs          # frpc 进程生命周期
│   │   ├── loghub.rs          # 日志环形缓冲 + 批量推送
│   │   ├── update.rs          # frpc 下载/校验/解压（多镜像回退）
│   │   ├── validation.rs      # 配置校验
│   │   ├── toml.rs            # frpc TOML 渲染
│   │   ├── autostart.rs       # 注册表 Run 项
│   │   └── uninstall.rs       # --uninstall 命令行卸载
│   ├── capabilities/          # 权限声明
│   ├── windows/hooks.nsi      # 安装器钩子（语言选择、Defender 排除项、卸载清理）
│   ├── windows/installer/     # 安装器位图（header / sidebar）与 defender.ps1
│   └── tauri.conf.json
└── README.md
```

---

## 🔧 配置与数据

| 路径 | 内容 |
|---|---|
| `%APPDATA%\YuanYuanFRP\profiles.json` | 所有配置组 |
| `%APPDATA%\YuanYuanFRP\settings.json` | 应用设置 |
| `%APPDATA%\YuanYuanFRP\active.json` | 当前激活的配置 |
| `%APPDATA%\YuanYuanFRP\toml\<id>.toml` | 运行时生成的 frpc 配置 |
| `%APPDATA%\YuanYuanFRP\bin\frpc.exe` | 托管的 frpc 二进制（固定位置，两种安装模式共用） |

---

## 📦 安装包说明

安装器为 Tauri NSIS：启动时先选择安装语言（中文 / English），再选择安装模式：

- **仅当前用户**：安装到 `%LOCALAPPDATA%\YuanYuanFRP`，卸载信息写入 HKCU，不需要管理员权限（普通用户账号）。
- **所有用户**：安装到 `C:\Program Files\YuanYuanFRP`，卸载信息写入 HKLM，需要管理员授权；没有管理员权限的账号无法选择此模式。

安装器在选择「为所有用户安装」时请求管理员授权。

- ✅ 创建桌面快捷方式
- ✅ 创建开始菜单项
- ✅ 卸载时勾选「删除应用程序数据」可清除当前用户的配置与 frpc 缓存（旧版数据会自动迁移到新目录）
- 💡 frpc 统一放在 `%APPDATA%\YuanYuanFRP\bin`，两种安装模式共用，重装/切换模式不用重新下载（旧版 `%APPDATA%\cn.yuanyuan.frp` 会自动迁移）
- 交互式安装可选择将安装目录和 `%APPDATA%\YuanYuanFRP\bin` 加入 Windows 安全中心排除项。仅当前用户安装且选择此项时，安装器会额外请求管理员授权。取消授权后安装可以继续。

---

## 📄 许可证

[MIT](./LICENSE) © 2026 eardog

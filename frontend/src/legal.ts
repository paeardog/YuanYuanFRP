import type { Locale } from "./i18n";

export const LEGAL_VERSION = "2026-11-27";

export type LegalTab = "privacy" | "terms" | "disclaimer" | "licenses";

export interface LegalSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface LegalDocument {
  title: string;
  summary: string;
  sections: LegalSection[];
}

export const MIT_LICENSE_TEXT = `MIT License

Copyright (c) 2026 eardog

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

const zh: Record<LegalTab, LegalDocument> = {
  privacy: {
    title: "隐私政策",
    summary:
      "YuanYuanFRP 在本地运行，不收集、不上传你的个人信息。以下说明数据如何保存，以及应用会发起哪些网络请求。",
    sections: [
      {
        heading: "我们收集什么",
        paragraphs: [
          "本软件没有账号体系，不包含统计分析、埋点、广告或崩溃上报组件。你的配置、日志和使用记录不会被发送给开发者。",
        ],
      },
      {
        heading: "仅保存在本机的数据",
        bullets: [
          "配置组、隧道和应用设置保存在 %APPDATA%\\YuanYuanFRP 下的 profiles.json、settings.json、active.json（旧版位于 %APPDATA%\\cn.yuanyuan.frp，会自动迁移）。",
          "服务器地址、端口和 Token 以明文 JSON 保存在上述文件中；本软件不会额外加密这些字段，请保护好你的 Windows 账户与磁盘数据。",
          "运行时会在 toml\\<配置 ID>.toml 生成 frpc 配置，其中可能包含 Token；请不要把该目录或文件分享给他人。",
          "日志仅保存在内存中，退出程序后即清空，不会写入文件或上传。",
          "主题和协议确认状态保存在 WebView 的 localStorage 中；卸载时勾选“删除应用程序数据”会一并清除。",
        ],
      },
      {
        heading: "网络请求",
        bullets: [
          "下载或更新 frpc：从 GitHub Releases 或 ghproxy 等镜像下载官方 frpc 压缩包，并校验 SHA256。",
          "应用和 frpc 通过 GitHub API 检查版本。启动时自动检查应用更新和自动安装缺失的 frpc 需要单独确认，可在设置中更改。",
          "连接 FRP：frpc 只连接你在配置中填写的 frps 服务器；隧道流量不经过开发者服务器，开发者无法读取其内容。",
          "上述请求会像普通网络访问一样携带 IP 地址、User-Agent 等常规信息，GitHub、镜像服务和你的 FRP 服务提供者可能按其隐私政策记录这些信息。",
        ],
      },
      {
        heading: "系统权限与本地设置",
        bullets: [
          "开机自启：仅在设置中开启后，写入当前用户注册表 HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run，关闭开关即移除。",
          "Windows 安全中心排除项：安装程序可在你确认管理员授权后，将安装目录加入排除项以减少误报；取消授权不会影响安装和使用。",
          "本软件不读取与 FRP 无关的个人文件，也不访问浏览器数据。",
        ],
      },
      {
        heading: "第三方组件与服务",
        paragraphs: [
          "本软件调用官方 frpc（Apache-2.0）、GitHub、镜像服务以及 Microsoft WebView2。它们由各自提供者运营，适用其自己的服务条款与隐私政策，开发者无法控制。",
        ],
      },
      {
        heading: "数据删除与未成年人",
        bullets: [
          "卸载时勾选“删除应用程序数据”，或手动删除 %APPDATA%\\YuanYuanFRP（以及旧版 %APPDATA%\\cn.yuanyuan.frp），即可清除本地数据。",
          "未成年人应在监护人指导下使用，并由监护人帮助理解本协议与网络安全风险。",
        ],
      },
      {
        heading: "协议更新与联系",
        paragraphs: [
          "协议内容发生重要变化时，本软件会提升版本号并在应用内重新征求同意。问题与建议请通过项目仓库的 Issues 反馈：https://github.com/paeardog/YuanYuanFRP",
        ],
      },
    ],
  },
  terms: {
    title: "用户协议",
    summary: "使用本软件即表示你已阅读并同意以下约定；如果你不同意，请停止使用并卸载。",
    sections: [
      {
        heading: "软件性质",
        bullets: [
          "YuanYuanFRP 是免费、开源的个人项目，以 MIT 许可证发布，不提供商业服务等级承诺（SLA）。",
          "隧道功能由独立的官方 frpc 进程完成。本项目不修改 frpc 源码，也不对其行为作出承诺。",
        ],
      },
      {
        heading: "合法与合规使用",
        bullets: [
          "你应遵守所在国家或地区的法律法规、网络服务提供商规则以及所用 FRP 服务端的条款。",
          "不得利用本软件进行未经授权的访问、绕过访问控制、网络攻击、传播违法或侵权内容，或侵害他人合法权益。",
          "把本地端口暴露到公网可能带来安全风险。请使用强口令、Token 和访问控制，只暴露必要的服务，并自行承担相应风险。",
        ],
      },
      {
        heading: "你的责任",
        bullets: [
          "妥善保管服务器地址、Token、证书和配置文件，不要分享给不可信的人。",
          "对通过本软件暴露的服务、传输的数据以及由此产生的后果负责。",
          "建议定期备份配置；删除或损坏本地文件可能导致配置丢失。",
        ],
      },
      {
        heading: "变更与停止",
        paragraphs: [
          "开发者可以随时更新、调整或停止维护本软件。重要变更会通过应用内提示或项目仓库公告说明。",
        ],
      },
      {
        heading: "与 MIT 许可证的关系",
        paragraphs: [
          "本协议不限制你在 MIT 许可证下依法享有的复制、修改、分发等权利；如本协议与 MIT 许可证存在冲突，以 MIT 许可证为准。",
        ],
      },
    ],
  },
  disclaimer: {
    title: "免责声明",
    summary:
      "请在使用前完整阅读。本软件按“现状”提供，不应被用于对可靠性、安全性要求极高的场景。",
    sections: [
      {
        heading: "无担保",
        paragraphs: [
          "在适用法律允许的最大范围内，本软件按“现状”和“现有”提供，不附带任何明示或默示的担保，包括但不限于适销性、特定用途适用性、不侵权、无病毒、不中断或无错误。",
        ],
      },
      {
        heading: "风险自担",
        paragraphs: [
          "你理解并同意：受网络、服务器、系统环境、配置错误或第三方服务变化影响，使用本软件或 frpc 可能导致连接中断、运行失败或数据泄露。相关风险由你自行承担。",
        ],
      },
      {
        heading: "责任限制",
        paragraphs: [
          "在适用法律允许的最大范围内，开发者不对任何间接、附带、特殊、惩罚性或后果性损害承担责任，包括但不限于数据丢失、服务中断、利润损失、账号封禁、安全事件、法律纠纷或第三方索赔。",
        ],
      },
      {
        heading: "高风险场景",
        paragraphs: [
          "本软件不适用于医疗、生命维持、航空、核设施、交通控制等一旦故障可能造成人身伤害或重大损失的场景。",
        ],
      },
      {
        heading: "第三方",
        paragraphs: [
          "frpc、GitHub、镜像服务、你的 FRP 服务提供者以及 Microsoft WebView2 等第三方组件或服务，由各自的提供者负责；开发者不对其可用性、安全性或行为作出承诺。",
        ],
      },
    ],
  },
  licenses: {
    title: "开源许可",
    summary: "YuanYuanFRP 以 MIT 许可证开源。感谢以下第三方组件及其作者。",
    sections: [
      {
        heading: "本软件",
        bullets: ["YuanYuanFRP — MIT License — Copyright © 2026 eardog"],
      },
      {
        heading: "第三方组件",
        bullets: [
          "frp / frpc — Apache-2.0 — 官方 FRP 客户端二进制，由本软件在运行时下载并调用",
          "Tauri — MIT 或 Apache-2.0 — 桌面应用框架",
          "Vue.js — MIT — 前端框架",
          "naive-ui — MIT — 界面组件库",
          "Vite — MIT — 前端构建工具",
          "Lucide — ISC — 图标",
          "Rust 标准库与第三方 crates — 各自许可证（通常为 MIT 或 Apache-2.0）",
          "WebView2 — Microsoft 专有组件，随 Windows 提供",
          "NSIS — zlib/libpng 类许可证 — Windows 安装程序",
        ],
      },
      {
        heading: "许可证文本",
        paragraphs: ["完整许可证文本可在各项目仓库或随软件提供的 LICENSE 文件中查看。本软件的 MIT 许可证全文如下："],
      },
    ],
  },
};

const en: Record<LegalTab, LegalDocument> = {
  privacy: {
    title: "Privacy Policy",
    summary:
      "YuanYuanFRP runs locally and does not collect or upload your personal information. This page explains what is stored on your device and which network requests the app makes.",
    sections: [
      {
        heading: "What we collect",
        paragraphs: [
          "The app has no accounts and contains no analytics, tracking, advertising, or crash-reporting components. Your profiles, logs, and usage are never sent to the developer.",
        ],
      },
      {
        heading: "Data stored only on this device",
        bullets: [
          "Profiles, tunnels, and app settings are stored under %APPDATA%\\YuanYuanFRP in profiles.json, settings.json, and active.json (older builds used %APPDATA%\\cn.yuanyuan.frp and migrate automatically).",
          "Server addresses, ports, and tokens are stored as plain JSON in those files. The app does not add encryption on top; protect your Windows account and disk.",
          "At runtime, toml\\<profile-id>.toml is generated for frpc and may contain your token. Do not share this folder or these files.",
          "Logs are kept in memory only and are lost when the app exits; they are never written to disk or uploaded.",
          "Theme and acceptance state are stored in WebView localStorage and are removed together with app data during uninstall.",
        ],
      },
      {
        heading: "Network requests",
        bullets: [
          "Downloading or updating frpc: the official frpc archive is downloaded from GitHub Releases or a mirror such as ghproxy and verified with SHA256.",
          "The app uses the GitHub API to check YuanYuanFRP and frpc versions. Automatic app update checks and frpc downloads on launch need separate approval, which you can change in Settings.",
          "Connecting to FRP: frpc connects only to the frps server you configure. Tunnel traffic does not pass through the developer's servers, and the developer cannot read it.",
          "Like any network request, these carry standard information such as IP address and User-Agent. GitHub, mirror operators, and your FRP provider may log it under their own policies.",
        ],
      },
      {
        heading: "System permissions and local settings",
        bullets: [
          "Start with Windows: only when enabled, the app writes to the current user's HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run key; turning it off removes the entry.",
          "Windows Security exclusions: with your administrator consent, the installer can add the install folder to exclusions to reduce false positives. Declining does not affect installation or use.",
          "The app does not read personal files unrelated to FRP or access browser data.",
        ],
      },
      {
        heading: "Third-party components and services",
        paragraphs: [
          "The app uses the official frpc (Apache-2.0), GitHub, mirror services, and Microsoft WebView2. These are operated by their respective providers under their own terms and privacy policies, which the developer does not control.",
        ],
      },
      {
        heading: "Data deletion and minors",
        bullets: [
          "To erase local data, select \"Delete application data\" during uninstall, or delete %APPDATA%\\YuanYuanFRP (and the legacy %APPDATA%\\cn.yuanyuan.frp) manually.",
          "Minors should use the app under the guidance of a guardian, who should help them understand this agreement and network security risks.",
        ],
      },
      {
        heading: "Changes and contact",
        paragraphs: [
          "When this policy changes materially, the app will bump its version and ask for your consent again. Questions and suggestions: https://github.com/paeardog/YuanYuanFRP/issues",
        ],
      },
    ],
  },
  terms: {
    title: "Terms of Use",
    summary:
      "By using this software, you confirm that you have read and agree to the following terms. If you do not agree, stop using and uninstall the app.",
    sections: [
      {
        heading: "Nature of the software",
        bullets: [
          "YuanYuanFRP is a free, open-source personal project released under the MIT License. It does not provide a commercial service-level agreement (SLA).",
          "Tunnels are handled by the separate official frpc process. This project does not modify frpc's source code and makes no promises about its behavior.",
        ],
      },
      {
        heading: "Lawful use",
        bullets: [
          "You must comply with the laws and regulations of your jurisdiction, your network provider's rules, and the terms of the FRP server you use.",
          "Do not use the app for unauthorized access, bypassing access controls, network attacks, distributing illegal or infringing content, or infringing the rights of others.",
          "Exposing local ports to the internet carries security risks. Use strong credentials, tokens, and access controls; expose only what is necessary and accept the associated risk.",
        ],
      },
      {
        heading: "Your responsibilities",
        bullets: [
          "Keep your server addresses, tokens, certificates, and configuration files safe and do not share them with untrusted parties.",
          "You are responsible for the services you expose, the data transmitted, and the consequences.",
          "Back up your configuration regularly; deleting or corrupting local files may cause data loss.",
        ],
      },
      {
        heading: "Changes and discontinuation",
        paragraphs: [
          "The developer may update, change, or stop maintaining the app at any time. Important changes will be announced in-app or in the project repository.",
        ],
      },
      {
        heading: "Relationship with the MIT License",
        paragraphs: [
          "These terms do not limit your rights under the MIT License to copy, modify, and distribute the software. If these terms conflict with the MIT License, the MIT License prevails.",
        ],
      },
    ],
  },
  disclaimer: {
    title: "Disclaimer",
    summary:
      "Please read this in full before use. The software is provided \"as is\" and should not be used in scenarios that demand high reliability or security.",
    sections: [
      {
        heading: "No warranty",
        paragraphs: [
          "To the maximum extent permitted by applicable law, the software is provided \"as is\" and \"as available\", without any express or implied warranty, including merchantability, fitness for a particular purpose, non-infringement, freedom from viruses, uninterrupted operation, or error-free operation.",
        ],
      },
      {
        heading: "Use at your own risk",
        paragraphs: [
          "You understand and agree that network conditions, servers, system environments, configuration errors, or changes in third-party services may cause connection failures, interruptions, or data exposure when using the app or frpc. You assume these risks.",
        ],
      },
      {
        heading: "Limitation of liability",
        paragraphs: [
          "To the maximum extent permitted by applicable law, the developer is not liable for any indirect, incidental, special, punitive, or consequential damages, including data loss, service interruption, lost profits, account bans, security incidents, legal disputes, or third-party claims.",
        ],
      },
      {
        heading: "High-risk environments",
        paragraphs: [
          "The app is not intended for medical, life-support, aviation, nuclear, traffic-control, or other scenarios where failure could cause personal injury or significant loss.",
        ],
      },
      {
        heading: "Third parties",
        paragraphs: [
          "Third-party components and services such as frpc, GitHub, mirror services, your FRP provider, and Microsoft WebView2 are the responsibility of their respective providers; the developer makes no commitments about their availability, security, or behavior.",
        ],
      },
    ],
  },
  licenses: {
    title: "Open-source licenses",
    summary: "YuanYuanFRP is open source under the MIT License. Thanks to the following third-party components and their authors.",
    sections: [
      {
        heading: "This software",
        bullets: ["YuanYuanFRP — MIT License — Copyright © 2026 eardog"],
      },
      {
        heading: "Third-party components",
        bullets: [
          "frp / frpc — Apache-2.0 — Official FRP client binary downloaded and launched at runtime",
          "Tauri — MIT or Apache-2.0 — Desktop application framework",
          "Vue.js — MIT — Front-end framework",
          "naive-ui — MIT — UI component library",
          "Vite — MIT — Front-end build tool",
          "Lucide — ISC — Icons",
          "Rust standard library and third-party crates — Their respective licenses (usually MIT or Apache-2.0)",
          "WebView2 — Proprietary Microsoft component included with Windows",
          "NSIS — zlib/libpng-style license — Windows installer",
        ],
      },
      {
        heading: "License texts",
        paragraphs: [
          "Full license texts are available in the respective project repositories or in the LICENSE file shipped with the software. The MIT License for this software follows.",
        ],
      },
    ],
  },
};

export const legalDocuments: Record<Locale, Record<LegalTab, LegalDocument>> = {
  "zh-CN": zh,
  en,
};

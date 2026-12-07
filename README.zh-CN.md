<p align="center">
  <img src="https://raw.githubusercontent.com/calabinet/calabi/main/docs/images/logo.svg" width="110" height="110" alt="Calabi">
</p>

<h1 align="center">Calabi for OpenWrt</h1>

<p align="center">
  <img alt="OpenWrt" src="https://img.shields.io/badge/OpenWrt-23.05%20%7C%2024.10%20%7C%2025.12%20x86__64-00B5E2?style=flat-square&logo=openwrt&logoColor=white">
  <img alt="LuCI" src="https://img.shields.io/badge/LuCI-native%20UI-4c8bf5?style=flat-square">
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/badge/License-Apache%202.0-3da639?style=flat-square"></a>
  <a href="https://github.com/calabinet/calabi-openwrt/releases"><img alt="Release" src="https://img.shields.io/github/v/release/calabinet/calabi-openwrt?style=flat-square&color=22d3ee&label=release"></a>
</p>

<p align="center"><b>面向 OpenWrt 路由器的 Calabi 软件包与原生 LuCI 管理界面</b></p>

<p align="center">
  <a href="README.md">English</a> | 中文
</p>

---

Calabi for OpenWrt 为 OpenWrt 路由器提供 WireGuard 组网、子网路由通告与本地服务接入能力。内置的原生 LuCI 应用同时支持 [calabi.net](https://calabi.net) API 密钥入网与自建 `calabi-coord` 邀请入网。

<p align="center">
  <img src="docs/images/openwrt-argon-overview.png" width="760" alt="OpenWrt Argon 主题下的 Calabi LuCI 概览页">
  <br>
  <sub>OpenWrt Argon 主题下的 Calabi LuCI 概览页，图中使用示例设备名称与流量数据。</sub>
</p>

本仓库维护 OpenWrt 软件包、LuCI 视图与 `rpcd` 桥接、`procd` 服务脚本以及 `fw4` 防火墙集成；底层守护进程来自 [calabinet/calabi](https://github.com/calabinet/calabi)，并通过 `core-source.json` 锁定到完整的公开提交。

## 兼容性

支持 **OpenWrt 23.05、24.10、25.12 x86/64**。前两者使用 IPK/opkg，25.12 使用原生 APK v3。**ImmortalWrt 23.05.4 x86/64** 是最初的 23.05 兼容性验证环境。内核模块请使用与设备固件版本匹配的软件源。

## 软件包组成

- **`calabi`** —— 安装共享守护进程、`procd` 系统服务，以及已授权子网所需的 `fw4` 规则集成。
- **`luci-app-calabi`** —— 通过 LuCI 权限体系与守护进程本地管理套接字，提供入网授权、概览、组网、子网路由、端点、日志及更新设置界面。

## 网络诊断

组网页提供按需网络检测，展示 NAT 类型、打洞能力以及本机、组网、外部和 IPv6 地址。仅在点击后执行检测，自建模式只使用其配置的 STUN 服务器。设备列表显示当前连接地址，并区分局域网／外部直连和平台／自建中继；离线设备不显示旧连接地址。

## 下载与安装

前往 **[GitHub Releases](https://github.com/calabinet/calabi-openwrt/releases/latest)** 下载对应固件系列的两个 `x86_64` 安装包和 `SHA256SUMS`。校验哈希后，在 LuCI 的「**系统 → 软件包**（System → Software）」页面中先安装 `calabi`，再安装 `luci-app-calabi`。保留匹配的固件源以安装依赖。25.12 首次安装前，请将[原生 APK 公钥](calabi-openwrt-apk.pub)放入 `/etc/apk/keys/`，权限 0644；指纹及独立的 Calabi 更新信封密钥说明见 [RELEASING.md](RELEASING.md)。

## Calabi 仓库导航

<!-- &#8288; 防止 GitHub 渲染表格时把短列折成一字一行。 -->
| 仓&#8288;库 | 提&#8288;供&#8288;内&#8288;容 |
|---|---|
| **[calabi](https://github.com/calabinet/calabi)** | 核心 CLI/守护进程（`calabi`）、边缘节点（`calabi-edge`）、协调器（`calabi-coord`）、自建管理台（`calabi-manager`）与本地 Web 控制台 |
| **[calabi-desktop](https://github.com/calabinet/calabi-desktop)** | Windows 与 macOS 原生桌面客户端（系统托盘、系统服务、RDP、SSH/SFTP、文件传送） |
| **[calabi-android](https://github.com/calabinet/calabi-android)** | Android 原生客户端（组网、文件传送、移动端 RDP 远程桌面） |
| **[calabi-openwrt](https://github.com/calabinet/calabi-openwrt)** | OpenWrt 软件包与 LuCI 管理界面（本仓） |

## 从源码构建与验证

锁定的 OpenWrt SDK / LuCI 版本、构建步骤与本地验证流程见 **[BUILD.md](BUILD.md)**。

## 参与贡献

欢迎向本仓提交 OpenWrt 打包、`procd`/`fw4` 集成及 LuCI 界面相关的 issue 与补丁；核心守护进程改动请提交至 [calabinet/calabi](https://github.com/calabinet/calabi)。

每次提交均需携带 **DCO** 签名：

```bash
git commit -s -m "your message"
```

安全漏洞请按 [Calabi 安全策略](https://github.com/calabinet/calabi/blob/main/SECURITY.md) 通过私下渠道报告，请勿公开提 issue。

## 致谢

Calabi for OpenWrt 的实现离不开以下开源项目及社区的支持：

- **[OpenWrt](https://openwrt.org/)** 与 **[LuCI](https://github.com/openwrt/luci)** —— 路由器操作系统、`procd`/`fw4` 集成与原生 Web 管理界面
- **[Calabi](https://github.com/calabinet/calabi/blob/main/README.zh-CN.md#致谢)** —— 基于 WireGuard、yamux 与 gRPC 构建的共享数据面

## 许可证

按 Apache-2.0 开源，详见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。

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

<p align="center"><b>OpenWrt packages and native LuCI integration for Calabi mesh, subnet routing, and local services</b></p>

<p align="center">
  English | <a href="README.zh-CN.md">中文</a>
</p>

---

Calabi for OpenWrt brings WireGuard mesh networking, advertised subnet routes, and local service endpoints to OpenWrt routers. The native LuCI application manages both [calabi.net](https://calabi.net) API key enrollment and self-hosted `calabi-coord` enrollment.

<p align="center">
  <img src="docs/images/openwrt-argon-overview.png" width="760" alt="Calabi for OpenWrt overview page in the LuCI Argon theme">
  <br>
  <sub>Calabi LuCI overview page in the OpenWrt Argon theme, rendered with example device names and traffic data.</sub>
</p>

This repository maintains the OpenWrt packages, LuCI views and `rpcd` bridge, `procd` service startup, and `fw4` firewall integration. The daemon comes from [calabinet/calabi](https://github.com/calabinet/calabi), pinned to a complete public commit in `core-source.json`.

## Compatibility

Supported x86/64 firmware series are **23.05, 24.10 and 25.12**. The first two use IPK/opkg; 25.12 uses native APK v3 packages. **ImmortalWrt 23.05.4 x86/64** remains the original 23.05 compatibility environment. Use kernel modules from the device's matching firmware feeds.

## Packages

- **`calabi`** — installs the shared daemon, its `procd` service, and the `fw4` integration for approved subnets.
- **`luci-app-calabi`** — provides the authorization flow, overview, mesh, subnets, endpoints, logs, and update settings using LuCI permissions and the daemon's local management socket.

## Network diagnostics

The Mesh page provides an on-demand network check showing NAT type, hole-punching capability, and local, mesh, external, and IPv6 addresses. Checks run only when requested, and self-hosted mode uses only its configured STUN servers. Peer connections show the active address and distinguish LAN/external direct connections from platform/self-hosted relays; offline peers do not show stale connection addresses.

## Download and install

Download the two `x86_64` packages for your firmware series and `SHA256SUMS` from **[GitHub Releases](https://github.com/calabinet/calabi-openwrt/releases/latest)**. Verify the checksums, then install `calabi` followed by `luci-app-calabi` in LuCI under **System → Software**. Keep matching firmware feeds enabled for dependencies. On 25.12, first install [the native APK public key](calabi-openwrt-apk.pub) in `/etc/apk/keys/` with mode 0644; see [RELEASING.md](RELEASING.md) for its fingerprint and the separate Calabi update-envelope key.

## Calabi repositories

<!-- &nbsp; prevents GitHub from wrapping short column values across lines. -->
| Repository | What&nbsp;it&nbsp;provides |
|---|---|
| **[calabi](https://github.com/calabinet/calabi)** | Core CLI/daemon (`calabi`), edge node (`calabi-edge`), coordinator (`calabi-coord`), self-hosted administration (`calabi-manager`), and local web console |
| **[calabi-desktop](https://github.com/calabinet/calabi-desktop)** | Native Windows and macOS desktop app (tray, system service, RDP, SSH/SFTP, file transfers) |
| **[calabi-android](https://github.com/calabinet/calabi-android)** | Native Android app (mesh, file transfers, mobile RDP) |
| **[calabi-openwrt](https://github.com/calabinet/calabi-openwrt)** | OpenWrt packages and LuCI web interface (this repository) |

## Build and verify

See **[BUILD.md](BUILD.md)** for the pinned OpenWrt SDK / LuCI inputs, build steps, and local verification procedure.

## Contributing

Issues and patches for the OpenWrt packaging, `procd`/`fw4` integration, and LuCI views belong here; core daemon changes belong in [calabinet/calabi](https://github.com/calabinet/calabi).

Every commit requires a **DCO** sign-off:

```bash
git commit -s -m "your message"
```

Report security vulnerabilities privately using the [Calabi security policy](https://github.com/calabinet/calabi/blob/main/SECURITY.md).

## Acknowledgments

Calabi for OpenWrt is built on top of open-source projects, including:

- **[OpenWrt](https://openwrt.org/)** & **[LuCI](https://github.com/openwrt/luci)** — router operating system, `procd`/`fw4` integration, and native web management interface
- **[Calabi](https://github.com/calabinet/calabi#acknowledgments)** — shared data plane built on WireGuard, yamux, and gRPC

## License

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

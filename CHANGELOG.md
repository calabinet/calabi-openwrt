# Changelog

## 2.13.0 (unreleased)

- **Added** — LuCI tools for on-demand network diagnostics and local listening-port inspection.
- **Added** — Updated self-hosted device, subnet, host substitute-address, service and approval views.
- **Changed** — Align LuCI buttons with the selected theme and group mesh settings into clearer tabs.
- **Changed** — Pin core 2.13.0; candidate package versions are calabi 2.13.0-1 and luci-app-calabi 0.1.0-37.
- **Added** — Separate package-manager support for OpenWrt 24.10 IPK and 25.12 APK v3 candidates, with strict signature and cross-series update checks. These candidates retain their separate device-acceptance and official-trust requirements; the stable support matrix is unchanged.

## 2.12.0 (2026-12-01)

- **Added:** On-demand NAT diagnostics in LuCI, with NAT type, hole-punching capability, network addresses and local check time.
- **Added:** Peer connection addresses and LAN/public direct-path and platform/self-hosted relay labels.
- **Fixed:** Offline peers no longer display stale connection addresses.
- **Changed:** Upgrade the shared core to 2.12.0, including synchronized hole punching, active reverse probing and LAN-first direct connections.
- **Changed:** Improve Chinese translations, legacy-core guidance and narrow-screen table scrolling.

## Installation

Target: OpenWrt 23.05 x86/64 with opkg. Use the device's matching firmware feeds for dependencies, especially kernel modules. Install calabi 2.12.0-1 before luci-app-calabi 0.1.0-33, then refresh LuCI. The core reconnects during installation, and the LuCI package restarts rpcd.

Network checks run only when requested. Self-hosted mode uses only its configured STUN servers. No RDP, clipboard or Calabi file-transfer features are included.

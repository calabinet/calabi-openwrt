# Release preparation

The current stable integration release is **2.13.0** for **23.05, 24.10 and 25.12 x86/64**. It ships `calabi 2.13.0-1` / `luci-app-calabi 0.1.0-37` on 23.05 and the native `-r1` / `-r37` revisions on 24.10 and 25.12. Never publish changed package contents under an existing package version.

1. Select a clean public integration commit. Record its full commit and tree IDs together with [core-source.json](core-source.json). Keep the Calabi core fixed to the commit in that lock.
2. Follow [BUILD.md](BUILD.md) to build from two independent source checkouts and SDK extractions. Compare the binaries, translation catalog and IPKs. Verify package versions, architecture, dependencies, root ownership and installed file modes. Preserve the manifest's production CA and linker flags.
3. Test both enrollment modes, direct and relayed paths, real subnet and substitute-address access, firewall reload, reboot and configuration preservation on a compatible device. Record actual results; source or browser checks do not replace device acceptance.
4. Prepare the two IPKs, `SHA256SUMS`, the source lock and `build-manifest.json`. The manifest must identify the exact integration/core/SDK sources, build tools and binary/package hashes.
5. Sign the manifest using the existing OpenWrt usign release key. Include the corresponding public key and verify the signature independently. The existing stable release key fingerprint is `2b3deda20a3a93f1`; keep its trust chain.
6. Review [CHANGELOG.md](CHANGELOG.md) and the completed verification record before creating the release tag and uploading final assets. Verify remote attachment hashes after uploading. Update the signed package feed only after the final packages and signatures pass verification.

The supported series are OpenWrt 23.05 and 24.10 with opkg/IPK, and 25.12 with native APK v3, all x86/64. Install the core package before LuCI. Keep each feed under `https://download.calabi.net/openwrt/<series>/x86_64/`.

For 25.12, install `calabi-openwrt-apk.pub` into `/etc/apk/keys/` with mode 0644 before using the signed APKs or native `packages.adb`. Public-key PEM SHA-256: `5e597e2c18138ce76fe4b0321e8b37593eccfa84c56a866672652f4eaf40902b`. The existing usign key still authenticates the Calabi update envelope and source provenance.

The SDK adbsign step needs `--allow-untrusted` only to read the maintainer's own reproducible unsigned build input. Final verification, repository access and device installation must use the trusted native public key without that option. Always verify the resulting package signature independently; an adbsign exit code alone does not establish trust.

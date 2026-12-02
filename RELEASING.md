# Release preparation

The current stable integration release is **2.12.0** with `calabi 2.12.0-1` and `luci-app-calabi 0.1.0-33`. The previous stable release already used LuCI `0.1.0-32`; do not publish different contents under that package version.

1. Select a clean public integration commit. Record its full commit and tree IDs together with [core-source.json](core-source.json). Keep the Calabi core fixed to the commit in that lock.
2. Follow [BUILD.md](BUILD.md) to build from two independent source checkouts and SDK extractions. Compare the binaries, translation catalog and IPKs. Verify package versions, architecture, dependencies, root ownership and installed file modes. Preserve the manifest's production CA and linker flags.
3. Test both enrollment modes, direct and relayed paths, real subnet and substitute-address access, firewall reload, reboot and configuration preservation on a compatible device. Record actual results; source or browser checks do not replace device acceptance.
4. Prepare the two IPKs, `SHA256SUMS`, the source lock and `build-manifest.json`. The manifest must identify the exact integration/core/SDK sources, build tools and binary/package hashes.
5. Sign the manifest using the existing OpenWrt usign release key. Include the corresponding public key and verify the signature independently. The existing stable release key fingerprint is `2b3deda20a3a93f1`; keep its trust chain.
6. Review [CHANGELOG.md](CHANGELOG.md) and the completed verification record before creating the release tag and uploading final assets. Verify remote attachment hashes after uploading. Update the signed package feed only after the final packages and signatures pass verification.

The target remains OpenWrt 23.05 x86/64 with opkg; ImmortalWrt 23.05.4 x86/64 is the initial compatibility test environment. Install the core package before LuCI. This preparation does not expand the supported architecture or firmware matrix.

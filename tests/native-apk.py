#!/usr/bin/env python3
"""Exercise apk v3 with temporary keys and a disposable user-namespace root.

Run through scripts/dev/build.ps1 wsl ... python3 this-file --apk <SDK-host-apk>.
Requires Linux unshare, OpenSSL and apk-tools 3; never changes system trust.
"""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apk', type=Path, required=True)
    args = parser.parse_args()
    apk = str(args.apk.resolve())

    def run(arguments, succeeds=True):
        result = subprocess.run([str(a) for a in arguments], capture_output=True, text=True, timeout=60)
        if (result.returncode == 0) != succeeds:
            raise AssertionError(f'{arguments}: {result.stdout} {result.stderr}')
        return result.stdout + result.stderr

    with tempfile.TemporaryDirectory(prefix='calabi-native-apk-') as directory:
        work = Path(directory)
        keys, empty, files, root = [work / name for name in ['keys', 'empty', 'files', 'root']]
        for path in [keys, empty, files, root]:
            path.mkdir()
        key = work / 'test-only.pem'
        run(['openssl', 'genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:2048', '-out', key])
        key.chmod(0o600)
        run(['openssl', 'pkey', '-in', key, '-pubout', '-out', keys / 'test-only.pem'])
        packages = []
        for revision in [1, 2, 3]:
            package = work / f'calabi-2.12.0-r{revision}.apk'
            run([apk, 'mkpkg', '--info', 'name:calabi', '--info', f'version:2.12.0-r{revision}',
                 '--info', 'arch:x86_64', '--files', files, '--output', package, '--sign-key', key])
            packages.append(package)
        run([apk, '--keys-dir', empty, 'verify', '--no-network', packages[1]], succeeds=False)
        run([apk, '--keys-dir', keys, 'verify', '--no-network', packages[1]])
        damaged = work / 'damaged.apk'
        data = bytearray(packages[1].read_bytes())
        data[len(data) // 2] ^= 1
        damaged.write_bytes(data)
        run([apk, '--keys-dir', keys, 'verify', '--no-network', damaged], succeeds=False)
        base = ['unshare', '-Ur', apk, '--root', root, '--root-tmpfs=no', '--keys-dir', keys,
                '--no-network', '--no-cache', '--repositories-file', '/dev/null']
        run([*base, 'add', '--initdb', '--no-scripts', packages[0]])
        preview = run([*base, 'add', '--simulate', packages[1]])
        assert '(1/1) Upgrading calabi (2.12.0-r1 -> 2.12.0-r2)' in preview
        run([*base, 'add', '--no-scripts', packages[1]])
        installed = json.loads(run([*base, 'query', '--format', 'json', '--fields', 'name,version',
                                    '--installed', '--from', 'installed', '*']))
        assert installed == [{'name': 'calabi', 'version': '2.12.0-r2'}]
        index = work / 'packages.adb'
        run([apk, '--keys-dir', keys, 'mkndx', '--sign-key', key, '--output', index, packages[2]])
        run([apk, '--keys-dir', empty, 'verify', '--no-network', index], succeeds=False)
        run([apk, '--keys-dir', keys, 'verify', '--no-network', index])
        available = json.loads(run([*base, '--repository', index, 'query', '--upgradable',
                                    '--format', 'json', '--fields', 'name,version', '*']))
        assert available == [{'name': 'calabi', 'version': '2.12.0-r3'}]
        # Local APK installation pins a file identity in world. Follow the name
        # before testing a repository transaction and require actual execution:
        # apk fix may otherwise exit zero while reporting "unavailable, skipped".
        run([*base, 'add', 'calabi'])
        upgraded = run([*base, '--repository', index, 'upgrade', '--available', 'calabi'])
        assert 'Upgrading calabi (2.12.0-r2 -> 2.12.0-r3)' in upgraded and 'skipped' not in upgraded
        reinstalled = run([*base, '--repository', index, 'fix', '--reinstall', 'calabi'])
        assert 'Reinstalling calabi (2.12.0-r3)' in reinstalled and 'skipped' not in reinstalled
        installed = json.loads(run([*base, 'query', '--format', 'json', '--fields', 'name,version',
                                    '--installed', '--from', 'installed', '*']))
        assert installed == [{'name': 'calabi', 'version': '2.12.0-r3'}]
    print('Native APK: trust, tamper rejection, JSON, offline upgrades, signed index and actual reinstall passed.')


if __name__ == '__main__':
    main()

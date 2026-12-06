#!/usr/bin/env python3
"""Package verified, prebuilt inputs in one locked SDK (run inside build.ps1)."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--series', required=True, choices=['23.05', '24.10', '25.12'])
    parser.add_argument('--sdk', type=Path, required=True)
    parser.add_argument('--inputs', type=Path, required=True,
                        help='calabi, calabi-rpc, calabi.zh-cn.lmo, LICENSE, NOTICE and SHA256SUMS')
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--fakeroot', required=True)
    args = parser.parse_args()
    source = Path(__file__).resolve().parent
    lock = json.loads((source / 'sdk-matrix.json').read_text())['supported_series'][args.series]['sdk']
    sdk = args.sdk.resolve()
    archive = sdk.parent / lock['archive'].rsplit('/', 1)[-1]
    feed_lock = sdk / 'feeds.conf.default' if args.series == '23.05' else sdk.parent / 'feeds.buildinfo'
    if digest(archive) != lock['sha256'] or digest(feed_lock) != lock['feeds_sha256']:
        raise SystemExit('SDK archive or feed lock mismatch')
    if args.series != '23.05' and not (sdk / 'feeds.conf.default').read_bytes().endswith(feed_lock.read_bytes()):
        raise SystemExit('SDK feeds disagree with release feeds')
    inputs = args.inputs.resolve()
    hashes = {}
    for line in (inputs / 'SHA256SUMS').read_text().splitlines():
        value, filename = line.split(maxsplit=1)
        filename = filename.lstrip('*')
        if Path(filename).name != filename or filename in hashes:
            raise SystemExit('Invalid input checksum filename')
        hashes[filename] = value
    required = {'calabi', 'calabi-rpc', 'calabi.zh-cn.lmo', 'LICENSE', 'NOTICE'}
    if set(hashes) != required or any(digest(inputs / name) != hashes[name] for name in required):
        raise SystemExit('Prebuilt input checksum mismatch')
    for package, names in [('calabi', ['calabi', 'LICENSE', 'NOTICE']),
                           ('luci-app-calabi', ['calabi-rpc', 'calabi.zh-cn.lmo'])]:
        target = sdk / 'package' / package
        if target.exists():
            raise SystemExit(f'Refusing to replace existing SDK recipe: {target}')
        shutil.copytree(source / package, target, ignore=shutil.ignore_patterns('local-input'))
        target.chmod(0o755)
        for path in target.rglob('*'):
            if path.is_dir():
                path.chmod(0o755)
            if path.is_file():
                data = path.read_bytes().replace(b'\r\n', b'\n')
                path.chmod(0o644)
                path.write_bytes(data)
        local = target / 'local-input'
        local.mkdir()
        for name in names:
            shutil.copyfile(inputs / name, local / name)
        (local / 'SHA256SUMS').write_text(''.join(f'{hashes[name]}  {name}\n' for name in names))
    (sdk / '.config').write_text('CONFIG_PACKAGE_calabi=m\nCONFIG_PACKAGE_luci-app-calabi=m\n')
    epoch = str(json.loads((source / 'core-source.json').read_text())['core']['source_date_epoch'])
    env = dict(os.environ, SOURCE_DATE_EPOCH=epoch, PKG_SOURCE_DATE_EPOCH=epoch)
    timestamps = [f'SOURCE_DATE_EPOCH={epoch}', f'PKG_SOURCE_DATE_EPOCH={epoch}']
    subprocess.run(['make', 'defconfig', *timestamps], cwd=sdk, env=env, check=True)
    uses_apk = 'CONFIG_USE_APK=y' in (sdk / '.config').read_text()
    if uses_apk != (args.series == '25.12'):
        raise SystemExit('SDK package format mismatch')
    for package in ['calabi', 'luci-app-calabi']:
        subprocess.run(['make', '-r', '-C', f'package/{package}', f'BUILD_SUBDIR=package/{package}',
                        'OPENWRT_BUILD=1', f'TOPDIR={sdk}', f'STAGING_DIR_HOST={sdk}/staging_dir/host',
                        f'FAKEROOT={args.fakeroot}', f'CALABI_OPENWRT_SERIES={args.series}',
                        'compile', 'V=s', *timestamps], cwd=sdk, env=env, check=True)
    args.output.mkdir(parents=True, exist_ok=True)
    extension = 'apk' if uses_apk else 'ipk'
    artifacts = sorted(p for p in (sdk / 'bin').rglob(f'*.{extension}')
                       if p.name.startswith(('calabi_', 'calabi-', 'luci-app-calabi_', 'luci-app-calabi-')))
    if len(artifacts) != 2:
        raise SystemExit(f'Expected exactly two packages, found {len(artifacts)}')
    for path in artifacts:
        shutil.copyfile(path, args.output / path.name)
    record = {'schema': 'calabi.openwrt.local-sdk-build/v1', 'series': args.series,
              'sdk_sha256': lock['sha256'], 'inputs': hashes,
              'packages': {p.name: digest(p) for p in artifacts},
              'native_apk_signing': 'not_signed_by_this_script' if uses_apk else 'not_applicable'}
    (args.output / 'build-inputs.json').write_text(json.dumps(record, indent=2) + '\n')


if __name__ == '__main__':
    main()

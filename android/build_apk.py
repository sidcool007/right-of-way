#!/usr/bin/env python3
"""Build a signed Android APK of the game WITHOUT the Android SDK.

Why: the official SDK host (dl.google.com) is not reachable in every environment. The individual tools are published on
Maven Central, so we assemble the toolchain from there (every download is SHA-1 verified against Central's checksum):
  aapt2 + framework resources  <- org.apktool:apktool-lib (bundles the prebuilt aapt2 and android-framework.jar)
  dex compiler                 <- com.jakewharton.android.repackaged:dalvik-dx
  APK signer/verifier          <- com.android.tools.build:apksig
  Android API classes (javac)  <- org.robolectric:android-all (compile classpath only; not shipped)
Needs: python3, JDK 17+ (javac, keytool), network access to repo1.maven.org on first run. Output: android/build/right-of-way-debug.apk

usage: python3 android/build_apk.py [--keystore FILE --alias NAME --storepass PASS]   (default: auto-generated DEBUG key)
"""
import argparse, hashlib, os, shutil, struct, subprocess, sys, urllib.request, zipfile

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, '.cache'); BUILD = os.path.join(HERE, 'build'); SRC = os.path.join(HERE, 'app', 'src', 'main')
MIN_SDK, TARGET_SDK = 24, 34
CENTRAL = 'https://repo1.maven.org/maven2/'
DEPS = {
    'apktool': 'org/apktool/apktool-lib/3.0.3/apktool-lib-3.0.3.jar',
    'dx': 'com/jakewharton/android/repackaged/dalvik-dx/16.0.1/dalvik-dx-16.0.1.jar',
    'apksig': 'com/android/tools/build/apksig/2.3.0/apksig-2.3.0.jar',
    'android': 'org/robolectric/android-all/14-robolectric-10818077/android-all-14-robolectric-10818077.jar',
}

def sh(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if r.returncode != 0:
        sys.exit(f'FAILED: {" ".join(cmd)}\n{r.stdout}\n{r.stderr}')
    return r.stdout

def http(url, dest=None, tries=6):
    import time
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'right-of-way-build/1.0 (+offline game build script)'})
            with urllib.request.urlopen(req, timeout=120) as r:
                if dest is None: return r.read()
                with open(dest, 'wb') as f: shutil.copyfileobj(r, f)
                return None
        except urllib.error.HTTPError as e:
            if e.code not in (429, 502, 503) or i == tries - 1: raise
            time.sleep(2 ** i)

def fetch(name, rel):
    os.makedirs(CACHE, exist_ok=True); dest = os.path.join(CACHE, os.path.basename(rel))
    want = http(CENTRAL + rel + '.sha1').decode().split()[0].lower()
    def sha1(p):
        h = hashlib.sha1()
        with open(p, 'rb') as f:
            for chunk in iter(lambda: f.read(1 << 20), b''): h.update(chunk)
        return h.hexdigest()
    if not (os.path.exists(dest) and sha1(dest) == want):
        print(f'  downloading {os.path.basename(rel)} ...', flush=True)
        http(CENTRAL + rel, dest + '.part'); os.replace(dest + '.part', dest)
        if sha1(dest) != want: sys.exit(f'checksum mismatch for {rel}')
    return dest

def write_aligned(src_apk, extra_files, out_apk):
    """Copy src_apk + extra files into out_apk, 4-byte aligning stored entries (needed for resources.arsc on Android 11+)."""
    with zipfile.ZipFile(src_apk) as zin, zipfile.ZipFile(out_apk, 'w') as zout:
        entries = [(i, zin.read(i.filename)) for i in zin.infolist()]
        for name, data in extra_files.items():
            zi = zipfile.ZipInfo(name, date_time=(2008, 1, 1, 0, 0, 0)); zi.compress_type = zipfile.ZIP_DEFLATED; entries.append((zi, data))
        for info, data in entries:
            zi = zipfile.ZipInfo(info.filename, date_time=(2008, 1, 1, 0, 0, 0)); zi.external_attr = info.external_attr
            stored = info.filename == 'resources.arsc' or info.compress_type == zipfile.ZIP_STORED
            zi.compress_type = zipfile.ZIP_STORED if stored else zipfile.ZIP_DEFLATED
            if stored:
                pos = zout.fp.tell(); hdr = 30 + len(zi.filename.encode()); pad = (-(pos + hdr)) % 4
                zi.extra = b'\x00' * pad
            zout.writestr(zi, data)

def audit(apk, aapt2, vcode, version):
    """Independent post-build checks; any failure aborts the build."""
    print('  audit:')
    def need(cond, msg):
        print(('    ok   ' if cond else '    FAIL ') + msg)
        if not cond: sys.exit(1)
    perms = [l.split("'")[1] for l in sh([aapt2, 'dump', 'permissions', apk]).splitlines() if l.startswith('uses-permission')]
    need(perms == ['android.permission.VIBRATE'], f'permissions are exactly [VIBRATE] (no INTERNET): {perms}')
    badging = sh([aapt2, 'dump', 'badging', apk])
    need(f"versionCode='{vcode}' versionName='{version}'" in badging, f'version {version} / code {vcode}')
    need("launchable-activity: name='app.rightofway.game.MainActivity'" in badging, 'launcher activity declared')
    need(f"minSdkVersion:'{MIN_SDK}'" in badging and f"targetSdkVersion:'{TARGET_SDK}'" in badging, f'minSdk {MIN_SDK}, targetSdk {TARGET_SDK}')
    with zipfile.ZipFile(apk) as z:
        need(z.testzip() is None, 'zip integrity')
        names = z.namelist()
        need('classes.dex' in names and 'resources.arsc' in names and 'AndroidManifest.xml' in names, 'manifest, resources, dex present')
        need(hashlib.sha256(z.read('assets/index.html')).hexdigest() == hashlib.sha256(open(os.path.join(ROOT, 'web', 'index.html'), 'rb').read()).hexdigest(), 'bundled game is byte-identical to the tested web/index.html')
        dex = z.read('classes.dex'); import zlib
        need(dex[:4] == b'dex\n' and zlib.adler32(dex[12:]) & 0xffffffff == struct.unpack('<I', dex[8:12])[0] and hashlib.sha1(dex[32:]).digest() == dex[12:32], 'dex header checksum and signature valid')
        need(b'MainActivity' in dex and b'RowNative' in dex, 'dex contains MainActivity and the RowNative bridge')
        bad = []
        with open(apk, 'rb') as f:
            for i in z.infolist():
                if i.compress_type == 0:
                    f.seek(i.header_offset); h = f.read(30); n, e = struct.unpack('<HH', h[26:30])
                    if (i.header_offset + 30 + n + e) % 4: bad.append(i.filename)
        need(not bad, 'all stored entries 4-byte aligned (resources.arsc is loadable on Android 11+)')

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--keystore'); ap.add_argument('--alias', default='row-debug'); ap.add_argument('--storepass', default='android')
    ap.add_argument('--version-name'); ap.add_argument('--version-code'); args = ap.parse_args()
    version = args.version_name or __import__('json').load(open(os.path.join(ROOT, 'package.json')))['version']
    major, minor, patch = (int(x) for x in version.split('.')[:3]); vcode = args.version_code or str(major * 10000 + minor * 100 + patch)  # 0.5.0 -> 500

    print('1/8 toolchain'); jars = {k: fetch(k, v) for k, v in DEPS.items()}
    tools = os.path.join(CACHE, 'tools'); os.makedirs(tools, exist_ok=True)
    aapt2 = os.path.join(tools, 'aapt2'); framework = os.path.join(tools, 'android-framework.jar')
    if not os.path.exists(aapt2):
        with zipfile.ZipFile(jars['apktool']) as z:
            open(aapt2, 'wb').write(z.read('prebuilt/linux/aapt2')); open(framework, 'wb').write(z.read('prebuilt/android-framework.jar'))
        os.chmod(aapt2, 0o755)

    shutil.rmtree(BUILD, ignore_errors=True)
    for d in ('assets', 'compiled', 'gen', 'classes', 'helper'): os.makedirs(os.path.join(BUILD, d))
    print('2/8 web assets (the exact files tested in the browser)')
    for f in ('index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'): shutil.copy(os.path.join(ROOT, 'web', f), os.path.join(BUILD, 'assets', f))
    print('3/8 resources'); sh([aapt2, 'compile', '--dir', os.path.join(SRC, 'res'), '-o', os.path.join(BUILD, 'compiled', 'res.zip')])
    base = os.path.join(BUILD, 'base.apk')
    sh([aapt2, 'link', '-o', base, '-I', framework, '--manifest', os.path.join(SRC, 'AndroidManifest.xml'), '-A', os.path.join(BUILD, 'assets'),
        '--java', os.path.join(BUILD, 'gen'), '--min-sdk-version', str(MIN_SDK), '--target-sdk-version', str(TARGET_SDK),
        '--version-code', vcode, '--version-name', version, '--auto-add-overlay', '-R', os.path.join(BUILD, 'compiled', 'res.zip')])
    print('4/8 java'); srcs = [os.path.join(dp, f) for dp, _, fs in os.walk(os.path.join(SRC, 'java')) for f in fs if f.endswith('.java')]
    srcs += [os.path.join(dp, f) for dp, _, fs in os.walk(os.path.join(BUILD, 'gen')) for f in fs if f.endswith('.java')]
    sh(['javac', '--release', '8', '-Xlint:-options', '-cp', jars['android'], '-d', os.path.join(BUILD, 'classes')] + srcs)
    print('5/8 dex'); dex_dir = os.path.join(BUILD, 'dex'); os.makedirs(dex_dir)
    sh(['java', '-cp', jars['dx'], 'com.android.dx.command.Main', '--dex', f'--min-sdk-version={MIN_SDK}', f'--output={dex_dir}/classes.dex', os.path.join(BUILD, 'classes')])
    print('6/8 package + align'); unsigned = os.path.join(BUILD, 'unsigned.apk')
    write_aligned(base, {'classes.dex': open(os.path.join(dex_dir, 'classes.dex'), 'rb').read()}, unsigned)
    print('7/8 sign'); helper = os.path.join(BUILD, 'helper')
    sh(['javac', '-cp', jars['apksig'], '-d', helper, os.path.join(HERE, 'tools', 'Sign.java')])
    ks, alias, pw = args.keystore, args.alias, args.storepass
    if not ks:
        ks = os.path.join(CACHE, 'debug.p12')
        if not os.path.exists(ks):
            sh(['keytool', '-genkeypair', '-keystore', ks, '-storetype', 'PKCS12', '-alias', alias, '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
                '-storepass', pw, '-keypass', pw, '-dname', 'CN=Right of Way Debug, O=Debug'])
        print('  (using the auto-generated DEBUG key: fine for sideloading, NOT for Play Store release)')
    out = os.path.join(BUILD, 'right-of-way-debug.apk' if not args.keystore else 'right-of-way-release.apk')
    cp = f'{helper}:{jars["apksig"]}'
    jvm = ['java'] + [f'--add-exports=java.base/sun.security.{m}=ALL-UNNAMED' for m in ('x509', 'pkcs', 'util')]  # apksig 2.3.0 uses JDK-internal classes
    print('  ' + sh(jvm + ['-cp', cp, 'Sign', 'sign', unsigned, out, ks, alias, pw, str(MIN_SDK)]).strip())
    print('8/8 verify'); print('  ' + sh(jvm + ['-cp', cp, 'Sign', 'verify', out, str(MIN_SDK)]).strip().replace('\n', '\n  '))
    audit(out, aapt2, vcode, version)
    print(f'\nOK {out} ({os.path.getsize(out)//1024} KiB)')

if __name__ == '__main__':
    main()

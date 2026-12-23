"""Offline-capable ARM64 build. All generated output stays below this script."""
from __future__ import annotations

import argparse
import getpass
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import shutil
import struct
import subprocess
import sys
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
WORK = HERE / ".work"
TEMP = WORK / "tmp"
BIN = WORK / "android-15"
PLATFORM = WORK / "android-35/android.jar"
OUT = HERE / "output"
ABI = "arm64-v8a"
BASE = "https://repo.maven.apache.org/maven2/com/chaquo/python/"
PYTHON = "3.12"
CONFIG = runpy.run_path(str(ROOT/"arc/__init__.py"))
VERSION = CONFIG["VERSION"]
PAGES = CONFIG["page_plugins"](lambda name: (ROOT/name).is_file())
VERSION_CODE = 7
APK = OUT / f"Arc-CAS-v{VERSION}-{ABI}.apk"
STORE = HERE.parent / "apk.keystore"
ALIAS = "cyandust"
CERTIFICATE_SHA256 = "2fb9795fbfd2568fe2c59fd25d75430d81ce964783a08b372a830093e993ebd6"

# Pinned Android 35 and Chaquopy 17.2.0 artifacts. The Gradle source jar
# supplies the same CA bundle used by the matching AndroidPlatform.
DOWNLOADS = {
    "tools.zip": ("https://dl.google.com/android/repository/build-tools_r35_windows.zip",
                  "5753c679a1b90bcf6fbc9945a2ce39dfb9e74f1df0831a1e1866ae5b594326f0"),
    "platform.zip": ("https://dl.google.com/android/repository/platform-35_r02.zip",
                     "0988cacad01b38a18a47bac14a0695f246bc76c1b06c0eeb8eb0dc825ab0c8e0"),
    "java.jar": (BASE+"runtime/chaquopy_java/17.2.0/chaquopy_java-17.2.0.jar",
                 "9cf6f66ba74f89e334f9da3ffade49cfd3f48ed06030557299087216d7054c35"),
    "gradle-src.jar": (BASE+"gradle/17.2.0/gradle-17.2.0-sources.jar",
                       "f6eab0e80f73d2d3a62a91b7b8c677e98eeabaea97900272027b89e2ffafa80f"),
    "target.zip": (BASE+"target/3.12.15-0/target-3.12.15-0-arm64-v8a.zip",
                   "bcc3cb4edcff25c8c3103cf45ea35b66ef0a728bb2b3e7731d3c045093ff6d39"),
    "stdlib.zip": (BASE+"target/3.12.15-0/target-3.12.15-0-stdlib-pyc.zip",
                   "3d2c518265718355b4ddbb7bb7a0fced519699c3184501185d2ed3150c3e9b06"),
    "bootstrap.imy": (BASE+"runtime/bootstrap/17.2.0/bootstrap-17.2.0-3.12.imy",
                      "da5aa1a1de142b86031c16a0c4cfac625aaa69d2175a09ae65a9234de5f7c79b"),
    "chaquopy.so": (BASE+"runtime/chaquopy/17.2.0/chaquopy-17.2.0-3.12-arm64-v8a.so",
                    "61c6d213f0ea3aaa932f8c72d7efdde262a9a249adbd56b7233b179aa53e0e62"),
    "libchaquopy_java.so": (BASE+"runtime/libchaquopy_java/17.2.0/libchaquopy_java-17.2.0-3.12-arm64-v8a.so",
                            "44f186f4a4daf1c65acabf0803703f41f7d2748799e8e94ba73217b7ba7b14a1"),
    "Chaquopy-LICENSE.txt": ("https://raw.githubusercontent.com/chaquo/chaquopy/17.2.0/LICENSE.txt",
                             "345a9fdfeed355d37b18569ef277ba56eb0ab7c0b17a08a90163ce8d33d2b862"),
    "Python-LICENSE.txt": ("https://raw.githubusercontent.com/python/cpython/v3.12.15/LICENSE",
                           "3b2f81fe21d181c499c59a256c8e1968455d6689d269aa85373bfb6af41da3bf")
}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def environment():
    TEMP.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(exist_ok=True)
    for field in ("TMPDIR", "TEMP", "TMP", "ANDROID_USER_HOME"):
        os.environ[field] = str(TEMP)
    os.environ["PYTHONDONTWRITEBYTECODE"] = "1"
    # Pass JVM options directly, including paths containing spaces.
    os.environ.pop("JAVA_TOOL_OPTIONS", None)
    if "JAVA_HOME" in os.environ:
        os.environ["PATH"] = str(Path(os.environ["JAVA_HOME"])/"bin")+os.pathsep+os.environ["PATH"]
    os.chdir(HERE)


def run(*args, capture=False, password=None):
    command = [str(a) for a in args]
    if command[0] in ("java", "javac", "keytool"):
        prefix = "" if command[0] == "java" else "-J"
        command[1:1] = [prefix+v for v in ("-XX:-UsePerfData", "-Dfile.encoding=UTF-8",
                                          "-Duser.home="+str(TEMP), "-Djava.io.tmpdir="+str(TEMP))]
    env = os.environ.copy()
    env.pop("ARC_SIGNING_PASSWORD", None)
    if password:
        env["ARC_SIGNING_PASSWORD"] = password
    p = subprocess.run(command, env=env, stdout=subprocess.PIPE if capture else None, check=True)
    return p.stdout


def prepare(offline):
    for name, (url, checksum) in DOWNLOADS.items():
        path = WORK/name
        if not path.exists() and not offline:
            print("Downloading", name, flush=True)
            run("curl.exe", "-fLsS", "--retry", "3", "-o", path, url)
        if not path.is_file() or digest(path) != checksum:
            raise SystemExit(f"Missing or invalid checksum: {path}")
    with ZipFile(WORK/"platform.zip") as source:
        source.extract("android-35/android.jar", WORK)
    with ZipFile(WORK/"tools.zip") as source:
        for name in ("aapt2.exe", "zipalign.exe", "libwinpthread-1.dll", "lib64/libwinpthread-1.dll",
                     "lib/d8.jar", "lib/apksigner.jar"):
            source.extract("android-15/"+name, WORK)


def pack_modules(path, modules):
    directories=set()
    with ZipFile(path, "w", ZIP_DEFLATED, compresslevel=7) as z:
        for name, content in sorted(modules.items()):
            parts=name.split("/")
            for n in range(1,len(parts)):
                folder="/".join(parts[:n])+"/"
                if folder not in directories:
                    z.writestr(folder,b"")
                    directories.add(folder)
            z.writestr(name,content)


def math_library():
    # Read the original locked application dependencies, without importing
    # desktop modules or generating .pyc in the shared project.
    base=ROOT/".venv/Lib/site-packages"
    if not (base/"sympy-1.14.0.dist-info").is_dir() or not (base/"mpmath-1.3.0.dist-info").is_dir():
        base=WORK/"pure"
        if not (base/"sympy-1.14.0.dist-info").is_dir() or not (base/"mpmath-1.3.0.dist-info").is_dir():
            raise SystemExit("Install requirements.txt into .work/pure. See BUILD_PROCESS.md.")
    modules={}
    for package in ("sympy","mpmath"):
        for file in (base/package).rglob("*"):
            rel=file.relative_to(base)
            if file.suffix in {".py",".lark",".xsl"} and not set(rel.parts)&{"tests","test-examples","benchmarks","__pycache__"}:
                modules[rel.as_posix()]=file.read_bytes()
    pack_modules(WORK/"requirements-common.imy",modules)
    return {"sympy-LICENSE":base/"sympy-1.14.0.dist-info/licenses/LICENSE",
            "sympy-AUTHORS":base/"sympy-1.14.0.dist-info/licenses/AUTHORS",
            "mpmath-LICENSE":base/"mpmath-1.3.0.dist-info/LICENSE"}


def python_assets(apk):
    licenses=math_library()
    licenses.update({"Arc-LICENSE":ROOT/"LICENSE", "Python-LICENSE":WORK/"Python-LICENSE.txt",
                     "Chaquopy-LICENSE":WORK/"Chaquopy-LICENSE.txt"})
    for name, path in licenses.items():
        apk.write(path,"assets/licenses/"+name)
    modules={"arc/"+file.name:file.read_bytes() for file in (ROOT/"arc").glob("*.py")}
    modules.update({file.name:file.read_bytes() for file in (HERE/"plugins/python").glob("*.py")})
    pack_modules(WORK/"app.imy",modules)
    assets={"app.imy":(WORK/"app.imy").read_bytes(),
            "requirements-common.imy":(WORK/"requirements-common.imy").read_bytes(),
            "bootstrap.imy":(WORK/"bootstrap.imy").read_bytes(),
            "stdlib-common.imy":(WORK/"stdlib.zip").read_bytes()}
    with ZipFile(WORK/"gradle-src.jar") as plugin:
        assets["cacert.pem"]=plugin.read("com/chaquo/python/cacert.pem")
    # Corresponds to MiscAssetsTask for Python 3.12 in PythonTasks.kt.
    required={"_bz2","_ctypes","_datetime","_lzma","_random","_sha2","_struct",
              "binascii","math","mmap","zlib"}
    bootstrap=f"bootstrap-native/{ABI}/"
    native={}
    with ZipFile(WORK/"target.zip") as target:
        for path in target.namelist():
            if not path.endswith(".so"):
                continue
            name=path.split("/")[-1]
            if path.startswith("jniLibs/"):
                apk.writestr(f"lib/{ABI}/{name}",target.read(path))
            elif name.split(".")[0] in required:
                assets[bootstrap+name]=target.read(path)
            elif not name.startswith(("_xx","xxlimited","xxsubtype")):
                native[name]=target.read(path)
    assets[bootstrap+"java/chaquopy.so"]=(WORK/"chaquopy.so").read_bytes()
    apk.write(WORK/"libchaquopy_java.so",f"lib/{ABI}/libchaquopy_java.so")
    pack_modules(WORK/"stdlib-native.imy",native)
    assets[f"stdlib-{ABI}.imy"]=(WORK/"stdlib-native.imy").read_bytes()
    index={"python_version":PYTHON, "extract_packages":[],
           "assets":{name:hashlib.sha1(content).hexdigest() for name,content in assets.items()}}
    assets["build.json"]=json.dumps(index,sort_keys=True).encode()
    for name,content in assets.items():
        apk.writestr("assets/chaquopy/"+name,content,
                     compress_type=ZIP_STORED if name.endswith(".imy") else ZIP_DEFLATED)


def compile_app():
    resource=WORK/"res/drawable-nodpi"
    resource.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(ROOT/"web/arc-192.png",resource/"icon.png")
    run(BIN/"aapt2.exe","compile","--dir",WORK/"res","-o",WORK/"resources.zip")
    run(BIN/"aapt2.exe","link","-I",PLATFORM,"--manifest","AndroidManifest.xml",
        "--version-name",VERSION,"--version-code",str(VERSION_CODE),"--min-sdk-version","24",
        "--target-sdk-version","35","-o",WORK/"unsigned.apk",WORK/"resources.zip")
    classes=WORK/"classes"
    classes.mkdir(exist_ok=True)
    sources=list((HERE/"native").glob("*.java"))
    run("javac","--release","8","-encoding","UTF-8","-g:none","-Xlint:-options","-cp",
        os.pathsep.join(map(str,[PLATFORM,WORK/"java.jar"])),"-d",classes,*sources)
    with ZipFile(WORK/"app.jar","w",ZIP_DEFLATED) as jar:
        for c in classes.rglob("*.class"):
            jar.write(c,c.relative_to(classes).as_posix())
    run("java","-cp",BIN/"lib/d8.jar","com.android.tools.r8.D8","--release","--min-api","24",
        "--lib",PLATFORM,"--output",WORK/"dex.zip",WORK/"app.jar",WORK/"java.jar")
    with ZipFile(WORK/"unsigned.apk","a",ZIP_DEFLATED,compresslevel=7) as apk:
        with ZipFile(WORK/"dex.zip") as dex:
            apk.writestr("classes.dex",dex.read("classes.dex"))
        for f in (ROOT/"web").rglob("*"):
            folder=f.relative_to(ROOT/"web").parts[0]
            if folder in CONFIG["PAGE_FILES"] and folder not in PAGES.split():
                continue
            if f.is_file() and f.suffix in {".js",".css",".svg",".webmanifest",".html"}:
                apk.write(f,"assets/web/"+f.relative_to(ROOT/"web").as_posix())
        for f in (HERE/"plugins/web").glob("*"):
            if f.is_file() and f.suffix in {".html",".js",".css"}:
                if f.name=="index.html":
                    apk.writestr("assets/android/index.html",f.read_bytes().replace(b"@PAGES@",PAGES.encode()))
                else:
                    apk.write(f,"assets/android/"+f.name)
        python_assets(apk)
    run(BIN/"zipalign.exe","-f","-P","16","4",WORK/"unsigned.apk",WORK/"aligned.apk")


def sign():
    password=os.environ.pop("ARC_SIGNING_PASSWORD",None) or getpass.getpass("Keystore password: ")
    run("java","-jar",BIN/"lib/apksigner.jar","sign","--ks",STORE,"--ks-key-alias",ALIAS,
        "--ks-pass","env:ARC_SIGNING_PASSWORD","--key-pass","env:ARC_SIGNING_PASSWORD",
        "--v1-signing-enabled","true","--v2-signing-enabled","true","--v3-signing-enabled","true",
        "--v4-signing-enabled","false","--out",APK,WORK/"aligned.apk",password=password)
    cert=run("keytool","-exportcert","-alias",ALIAS,"-keystore",STORE,
             "-storepass:env","ARC_SIGNING_PASSWORD",capture=True,password=password)
    verify(hashlib.sha256(cert).hexdigest())


def verify(fingerprint=None):
    run(BIN/"zipalign.exe","-c","-P","16","4",APK)
    report=run("java","-jar",BIN/"lib/apksigner.jar","verify","--verbose","--print-certs",APK,capture=True)
    info=run(BIN/"aapt2.exe","dump","badging",APK,capture=True).decode("utf8")
    assert "application-label:'弧光 CAS 计算'" in info and "native-code: 'arm64-v8a'" in info
    assert f"package: name='online.cyandust.cas' versionCode='{VERSION_CODE}' versionName='{VERSION}'" in info
    assert "uses-permission:" not in info
    if CERTIFICATE_SHA256.encode() not in report or (fingerprint and fingerprint != CERTIFICATE_SHA256):
        raise RuntimeError("Signing certificate mismatch")
    assert b"Verified using v2 scheme (APK Signature Scheme v2): true" in report
    assert b"Verified using v3 scheme (APK Signature Scheme v3): true" in report
    prints=[s for s in report.decode("utf8",errors="replace").splitlines() if "certificate SHA-256" in s or "Verified using" in s]
    prints.extend(s for s in info.splitlines() if s.startswith(("package:","application-label:","native-code:","minSdkVersion:","sdkVersion:","targetSdkVersion:")))
    with ZipFile(APK) as apk:
        assert apk.testzip() is None
        for path in apk.namelist():
            assert "keystore" not in path.lower()
            if path.endswith(".imy"):
                assert apk.getinfo(path).compress_type==ZIP_STORED
            if path.endswith(".so"):
                elf=apk.read(path)
                assert elf[:4]==b"\x7fELF" and struct.unpack_from("<H",elf,18)[0]==183
        assert apk.read("assets/web/main.js")==(ROOT/"web/main.js").read_bytes()
    checksum=digest(APK)
    (OUT/(APK.name+".sha256")).write_text(checksum+"  "+APK.name+"\n",encoding="ascii")
    prints.extend([f"APK size: {APK.stat().st_size} bytes","SHA-256: "+checksum])
    print("\n".join(prints))
    (OUT/"verification.txt").write_text("\n".join(prints)+"\n",encoding="utf8")


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--offline",action="store_true")
    parser.add_argument("--prepare",action="store_true")
    parser.add_argument("--unsigned",action="store_true")
    parser.add_argument("--sign-only",action="store_true")
    parser.add_argument("--verify",action="store_true")
    args=parser.parse_args()
    environment()
    prepare(args.offline)
    if args.verify:
        verify()
    elif not args.prepare:
        if not args.sign_only:
            compile_app()
        if not args.unsigned:
            sign()

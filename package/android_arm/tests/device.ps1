# Dot-source to keep tools, emulator and adb state inside this project.
$work = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../.work')).Path
$env:ANDROID_HOME = "$work\sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:ANDROID_USER_HOME = "$work\home\.android"
$env:ANDROID_EMULATOR_HOME = $env:ANDROID_USER_HOME
$env:ANDROID_AVD_HOME = "$env:ANDROID_USER_HOME\avd"
$env:ANDROID_SDK_HOME = "$work\home"
$env:USERPROFILE = "$work\home"
$env:HOME = $env:USERPROFILE
$env:APPDATA = "$env:USERPROFILE\AppData\Roaming"
$env:LOCALAPPDATA = "$env:USERPROFILE\AppData\Local"
$env:TMP = "$work\tmp"
$env:TEMP = $env:TMP
$env:TMPDIR = $env:TMP
$env:ANDROID_ADB_SERVER_PORT = '15037'
$env:ADB_SERVER_SOCKET = 'tcp:localhost:15037'
$env:ANDROID_EMULATOR_USE_SYSTEM_LIBS = '1'
$env:PATH = "$env:ANDROID_HOME\platform-tools;$env:PATH"
$devicePath = "$env:ANDROID_AVD_HOME\Arc35.avd"
$adb = "$env:ANDROID_HOME\platform-tools\adb.exe"
$serial = 'emulator-5616'
function Invoke-ArcDevice {
    & $adb -P 15037 -s $serial @args
    if ($LASTEXITCODE -ne 0) { throw "adb failed ($LASTEXITCODE)" }
}
function Start-ArcEmulator {
    foreach($d in @($devicePath,$env:APPDATA,$env:LOCALAPPDATA,$env:TEMP)) {
        New-Item -ItemType Directory -Force -Path $d | Out-Null
    }
    "avd.ini.encoding=UTF-8`npath=$devicePath`ntarget=android-35" | Set-Content "$env:ANDROID_AVD_HOME\Arc35.ini" -Encoding ASCII
    @"
AvdId=Arc35
avd.ini.displayname=Arc35
abi.type=x86_64
hw.cpu.arch=x86_64
hw.cpu.ncore=4
hw.ramSize=3072
hw.gpu.enabled=yes
hw.keyboard=no
hw.lcd.density=320
hw.lcd.height=1600
hw.lcd.width=720
hw.mainKeys=no
hw.audioInput=no
hw.camera.back=none
hw.camera.front=none
disk.dataPartition.size=4096M
image.sysdir.1=system-images\android-35\google_apis\x86_64\
tag.id=google_apis
tag.display=Google APIs
target=android-35
vm.heapSize=384
"@ | Set-Content "$devicePath\config.ini" -Encoding ASCII
    & $adb -P 15037 start-server
    $process=Start-Process -FilePath "$env:ANDROID_HOME\emulator\emulator.exe" -ArgumentList @('-avd','Arc35','-port','5616','-no-window','-no-boot-anim','-no-snapshot','-gpu','swiftshader_indirect','-no-audio','-no-metrics','-no-location-ui','-camera-back','none','-camera-front','none') -WindowStyle Hidden -RedirectStandardOutput "$work\emu.log" -RedirectStandardError "$work\emu.err" -PassThru
    Write-Output "Emulator pid $($process.Id)"
}

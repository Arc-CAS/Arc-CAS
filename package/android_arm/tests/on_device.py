"""Release smoke test for the dedicated Arc35 emulator. Never runs on a user device."""
import io
import os
from pathlib import Path
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

from PIL import Image, ImageChops, ImageStat

HOME=Path(__file__).resolve().parents[1]
WORK=HOME/".work"
ADB=WORK/"sdk/platform-tools/adb.exe"
EVIDENCE=WORK/"screens"
EVIDENCE.mkdir(exist_ok=True)
PKG="online.cyandust.cas"
sys.path.insert(0,str(HOME))
from build import APK, VERSION_CODE
ENV={**os.environ, "ANDROID_HOME":str(WORK/"sdk"), "ANDROID_USER_HOME":str(WORK/"home/.android"),
     "ANDROID_SDK_HOME":str(WORK/"home"), "ANDROID_ADB_SERVER_PORT":"15037",
     "ADB_SERVER_SOCKET":"tcp:localhost:15037","HOME":str(WORK/"home"),"USERPROFILE":str(WORK/"home"),
     "TEMP":str(WORK/"tmp"),"TMP":str(WORK/"tmp")}


def adb(*args, binary=False):
    result=subprocess.check_output([ADB,"-P","15037","-s","emulator-5616",*args],timeout=40,env=ENV)
    return result if binary else result.decode("utf8","replace").strip()


def shell(command):
    return adb("shell",command)


def tap(x,y,delay=.42):
    shell(f"input tap {x} {y}")
    time.sleep(delay)


def key(code,delay=.33):
    shell(f"input keyevent {code}")
    time.sleep(delay)


def snap(name):
    raw=adb("exec-out","screencap","-p",binary=True)
    (EVIDENCE/(name+".png")).write_bytes(raw)
    return Image.open(io.BytesIO(raw)).convert("RGB")


def labels():
    # Android 15 can stop the independent UiAutomation dump process during
    # teardown. Retry the dump itself, never repeat a calculator operation.
    for attempt in range(3):
        try:
            value=shell("uiautomator dump /data/local/tmp/arc.xml >/dev/null && cat /data/local/tmp/arc.xml")
            tree=ET.fromstring(value[value.index("<?xml"):])
            return [(e.get("text",""),e.get("bounds","")) for e in tree.iter("node") if e.get("text")]
        except (subprocess.CalledProcessError,ET.ParseError,ValueError):
            if attempt==2: raise
            time.sleep(.5)


def expect(text,retries=2):
    for _ in range(retries):
        rows=labels()
        for label,box in rows:
            if label.lstrip("●")==text:
                return [int(s) for s in re.findall(r"\d+",box)]
    raise AssertionError(f"Missing {text} in {rows[:18]}")


def tap_label(label,delay=.42):
    left, top, right, bottom=expect(label)
    tap((left+right)//2,(top+bottom)//2,delay)


def ime(visible):
    deadline=time.monotonic()+4
    while time.monotonic()<deadline:
        state=shell("dumpsys input_method")
        if f"mInputShown={str(visible).lower()}" in state:
            time.sleep(.52)
            if visible:
                # Check the active editor, not one of the historical entries.
                info=shell("dumpsys input_method").rsplit("mCurrentEditorInfo:",1)[-1]
                code=re.search(r"inputType=0x([0-9a-fA-F]+)",info)
                assert code and int(code[1],16)&0xfff==1,info[:500]
                assert "online.cyandust.cas" in info[:900],info[:900]
            return
        time.sleep(.18)
    raise AssertionError("Unexpected system keyboard state")


def restart():
    shell("am force-stop "+PKG)
    shell(f"am start -W -n {PKG}/.CalculatorActivity")
    time.sleep(1.8)


def expression(text):
    assert re.fullmatch(r"[a-zA-Z0-9^()+/*,=:\-]+",text)
    shell("input text '"+text+"'")
    time.sleep(.35)
    key(66,.6)


def template_touch():
    # These coordinates overlap an underlying shortcut or history button.
    # A second click would open another page or replace the inserted formula.
    tap(207,570)
    tap(207,338,.72)
    expect("CAS 计算")
    expect("被积函数")
    ime(False)
    snap("template-on-empty")
    tap(207,570)
    tap(211,248,.65)
    expect("被开方数")
    snap("template-nested")
    for x,y in [(357,1130),(633,799),(633,799),(91,946),(617,1430)]:
        tap(x,y,.26)
    expect("重新编辑 integrate(sqrt(9),x)",retries=12)
    expect("查看结果 3*x")
    tap(207,570)
    tap(207,338,.65)
    expect("被积函数")
    expect("CAS 计算")
    tap(619,1130)
    tap(207,570)
    shell("input swipe 111 246 404 247 430")
    time.sleep(.4)
    expect("数学模板")
    tap(211,249,.55)
    expect("被开方数")
    tap(619,1130)
    tap(200,650)
    tap(625,1426)
    expect("分子")
    tap(619,1130)
    print("PASS template taps over shortcuts/history, nested integral, preview swipe and panel EXE",flush=True)


def check_all_templates():
    # Start on the CAS page, with a nonempty tape behind the grid. Match
    # the editor's actual slot, not only the highlighted template label.
    slots = [
        "分子", "被开方数", "底数", "被积函数", "函数", "函数",
        "矩阵大小", "被积函数", "函数", "函数", "通项", "通项",
        "整数", "底数", "被开方数", "被开方数", "表达式", "底数",
        "表达式", "变量", "真数", "第一段", "矩阵大小", "方程一"
    ]
    for i,slot in enumerate(slots):
        tap(207,570,.24)
        tap(113+99*(i%6),248+81*(i//6),.42)
        expect(slot)
        if slot=="矩阵大小":
            tap(205,568,.26)  # Cancel dimension picker.
            tap(205,568,.26)  # Return from the grid.
        else:
            tap(619,1130,.24)
        assert "mInputShown=false" in shell("dumpsys input_method")
        if (i+1)%6==0:
            print("PASS direct touch",i+1,"/ 24",flush=True)


def result_modes():
    # The preceding test leaves a = 5 and Ans = 6. Make sure toggling
    # output modes doesn't re-run old requests or change their input.
    expression("sqrt(8)/2")
    expect("查看结果 sqrt(2)")
    tap(516,653)
    tap(484,171)
    assert any("1.41421356" in value for value,_ in labels())
    tap(95,654)
    expect("1.41421356237")
    snap("history-decimal")
    tap(301,657)
    expect("sqrt(2)")
    tap(91,650)
    key(66)
    expect("查看结果 sqrt(2)")
    print("PASS Android history list/detail, global toggle and exact reuse",flush=True)

    def intersection():
        tap(624,653)
        tap(360,1330)
        tap(105,1328,1.25)
    tap(416,750)
    tap_label("图形",.95)
    tap(93,650)
    # The previous two functions are sin(x) and cos(x). Select each tab.
    for x,source in [(113,"X+2"),(210,"sin(X)")]:
        tap(x,244)
        tap(616,1130)
        shell("input text '"+source+"'")
        time.sleep(.42)
    tap(93,650,.95)
    tap(520,650)
    tap(99,1327,.9)
    intersection()
    expect("-2.55419595284")
    expect("-0.554195952837")
    snap("intersection")
    tap(94,652)
    expect("坐标追踪")
    snap("marker")
    tap(95,654)
    for x,source in [(113,"x-2"),(210,"ln(x)")]:
        tap(x,244)
        tap(616,1130)
        shell("input text '"+source+"'")
        time.sleep(.42)
    tap(93,650,.95)
    intersection()
    expect("0.158594339563")
    tap(412,655)
    expect("3.14619322062")
    print("PASS Android numeric intersections and point navigation",flush=True)


def run():
    assert adb("emu","avd","name").splitlines()[0]=="Arc35"
    assert "720x1600" in shell("wm size") and "320" in shell("wm density")
    assert "arm64-v8a" in shell("getprop ro.product.cpu.abilist")
    assert (WORK/"home/.android/avd/Arc35.avd/config.ini").is_file()
    assert "--reset-test-emulator-data" in sys.argv
    # The fixture is intentionally isolated and carries no production data.
    assert "Success" in adb("install","-r",str(APK))
    assert "Success" in shell("pm clear "+PKG)
    assert "primaryCpuAbi=arm64-v8a" in shell("dumpsys package "+PKG)
    assert f"versionCode={VERSION_CODE} " in shell("dumpsys package "+PKG)
    restart()
    expect("弧光 CAS 计算")
    assert shell("pidof "+PKG+":cas").isdigit(), "Expected math service before the first key"
    snap("home")
    print("PASS fresh ARM64 install and Chinese label",flush=True)
    tap_label("CAS 计算")
    ime(False)
    template_touch()
    before=snap("joined")
    tap(185,496)
    ime(True)
    after=snap("overlay")
    assert ImageChops.difference(before,after).crop((30,570,685,970)).getbbox() is None
    assert ImageChops.difference(before,after).crop((30,1050,685,1500)).getbbox()
    # Normal English Gboard. Enter and delete x, then switch to numbers.
    tap(219,1346,.24)
    tap(662,1353,.24)
    tap(52,1446,.45)
    tap(109,1145,.24)
    tap(180,1145,.24)
    tap(660,1446)
    ime(False)
    expect("查看结果 23",retries=12)
    print("PASS Gboard overlay, digit/letter/delete, Done and unchanged panel",flush=True)
    expression("integrate(sin(x),x,0,pi)")
    expect("查看结果 2")
    expression("a:=5")
    expect("查看结果 5")
    expression("2/14")
    expect("查看结果 1/7")
    snap("math")
    print("PASS offline CAS, definite integral, variable and fraction",flush=True)
    tap(412,750)
    tap_label("设置")
    tap(624,654)
    expect("允许弹出系统自带键盘")
    tap(160,308)
    snap("disabled")
    tap(417,750)
    tap_label("CAS 计算")
    tap(180,497)
    ime(False)
    tap(415,753)
    tap_label("图形")
    tap(229,376)
    ime(False)
    expression_for_plot="input text 'sin(x)'"
    shell(expression_for_plot)
    time.sleep(.4)
    tap(201,656)
    shell("input text 'cos(x)'")
    time.sleep(.5)
    tap(94,654,.9)
    expect("Y2 = cos(x)")
    tap(202,653,.66)
    tap(635,803,.66)
    tap(574,740,.66)
    chart=snap("graph")
    tap(625,170)
    time.sleep(.45)
    expect("收起键盘")
    snap("app-graph")
    print("PASS opt-out, two curves, zoom and pan",flush=True)
    restart()
    viewport=expect("显示区")
    assert viewport[1]<=55 and viewport[2]-viewport[0]>=716,viewport
    tap_label("CAS 计算")
    expect("查看结果 1/7")
    tap_label("收起键盘")
    expanded=expect("显示区")
    assert expanded[3]>viewport[3]+100
    tap_label("打开键盘")
    tap_label("数学输入")
    ime(False)
    snap("restored")
    expression("Ans*7+a")
    expect("查看结果 6",retries=12)
    print("PASS force-stop, layout, history, IME preference, Ans and assignment restored",flush=True)
    tap_label("显示完整面板")
    tap(416,750)
    tap_label("图形",1.8)
    expect("Y1 = sin(x)")
    expect("Y2 = cos(x)")
    recovered=snap("graph-restored")
    delta=ImageStat.Stat(ImageChops.difference(chart,recovered).crop((58,250,660,531))).mean
    assert max(delta)<1.5,delta
    tap(95,652)
    tap(618,240)
    expect("绘图记录")
    snap("archive")
    print("PASS restored curves and viewport, pixel mean delta",delta,flush=True)
    tap(161,266,.88)
    expect("Y2 = cos(x)")
    tap(417,750)
    tap_label("设置")
    tap(625,650)
    tap(174,244)
    tap(420,750)
    tap_label("CAS 计算")
    tap(197,491)
    ime(True)
    key(4)
    ime(False)
    print("PASS archive reopen and keyboard re-enable",flush=True)
    check_all_templates()
    result_modes()


if __name__=="__main__":
    try:
        run()
    except Exception:
        snap("failure")
        raise

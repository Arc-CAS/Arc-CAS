"""Validate the shipped archive and run its Python sources in an isolated host interpreter."""
from pathlib import Path
from zipfile import ZipFile, ZIP_STORED
import hashlib
import io
import json
import math
import os
import struct
import subprocess
import sys

HERE=Path(__file__).resolve().parents[1]
ROOT=HERE.parents[1]
WORK=HERE/".work/check"
WORK.mkdir(exist_ok=True, parents=True)
sys.path.insert(0,str(HERE))
from build import APK, PAGES
os.environ["PYTHONDONTWRITEBYTECODE"]="1"
sys.dont_write_bytecode=True


def verify_arm(data):
    assert data[:4]==b"\x7fELF" and struct.unpack_from("<H",data,18)[0]==183
    offset=struct.unpack_from("<Q",data,32)[0]
    count=struct.unpack_from("<H",data,56)[0]
    for i in range(count):
        if struct.unpack_from("<I",data,offset+i*56)[0]==1:
            assert struct.unpack_from("<Q",data,offset+i*56+48)[0]>=16384


def check_archive():
    hashfile=APK.with_name(APK.name+".sha256")
    assert hashlib.sha256(APK.read_bytes()).hexdigest()==hashfile.read_text().split()[0]
    prefix="assets/chaquopy/"
    with ZipFile(APK) as apk:
        assert not apk.testzip()
        assert len(apk.namelist())==len(set(apk.namelist()))
        assert not any("keystore" in name.lower() or name.endswith((".p12",".jks")) for name in apk.namelist())
        for name in apk.namelist():
            if name.endswith(".so"):
                verify_arm(apk.read(name))
            if name.endswith(".imy"):
                assert apk.getinfo(name).compress_type==ZIP_STORED
            if name.startswith("assets/web/"):
                assert apk.read(name)==(ROOT/name.removeprefix("assets/")).read_bytes()
        for file in (HERE/"plugins/web").glob("*"):
            if file.is_file():
                assert apk.read("assets/android/"+file.name)==file.read_bytes().replace(b"@PAGES@",PAGES.encode())
        index=json.loads(apk.read(prefix+"build.json"))
        for name,sha in index["assets"].items():
            assert hashlib.sha1(apk.read(prefix+name)).hexdigest()==sha
        with ZipFile(io.BytesIO(apk.read(prefix+"stdlib-arm64-v8a.imy"))) as native:
            for name in native.namelist():
                if name.endswith(".so"):
                    verify_arm(native.read(name))
        for name in ["app.imy","requirements-common.imy"]:
            path=WORK/name
            path.write_bytes(apk.read(prefix+name))
            sys.path.insert(0,str(path))
        with ZipFile(WORK/"app.imy") as app:
            for path in (ROOT/"arc").glob("*.py"):
                assert app.read("arc/"+path.name)==path.read_bytes()
            for path in (HERE/"plugins/python").glob("*.py"):
                assert app.read(path.name)==path.read_bytes()
    print("PASS package checksum, assets, ARM64 ELF alignment, core and plugin byte comparison")


def verify_engine():
    import android_cas as engine
    import sympy
    assert sympy.__version__=="1.14.0" and "requirements-common.imy" in sympy.__file__
    def request(source="",op="calculate",**kw):
        text=json.dumps(dict(source=source,op=op,**kw))
        result=json.loads(engine.run(text,str(WORK)))
        assert result["ok"],(source,result)
        return result
    request(op="reset")
    for source,expected in [("a:=x^2","x^2"),("diff(a,x)","2*x"),("assume(x,positive)","x"),
                            ("diff(a,x)","2*x"),("a-x^2","0"),("clear(x)","x"),("diff(a,x)","2*x")]:
        engine.registry=None  # Reload the JSON objects, including their original assumptions.
        assert request(source)["exact"]["text"]==expected,source
    print("PASS assumption changes after Android JSON session reload")
    request(op="reset")
    assert request("9/2")["autoApprox"]
    assert request("phys(c)*c")["exact"]["text"]=="299792458*c"
    assert request("phys(h)")["exact"]["text"]=="6.62607015e-34"
    assert not request("phys(G)")["notes"]
    if "statistics" in PAGES.split():
        rows=[["sqrt(4)","2*X1+1","2"],["3","2*X2+1","3"],["4","2*X3+1","1"]]
        summary=request(op="table",rows=rows,frequency=True,task="pair")["metrics"]
        assert summary["X.mean"]["exact"]["text"]=="17/6"
        assert summary["Y.mean"]["exact"]["text"]=="20/3"
        assert summary["r"]["exact"]["text"]=="1"
        fit=request(op="table",rows=rows,task="linear")
        assert fit["metrics"]["b"]["exact"]["text"]=="2" and fit["chart"]["curve"]
        assert request("Ans*10^16")["exact"]["text"]=="667430"
        print("PASS packaged table formulas, frequencies, correlation and fitted curve")
    request("a:=5")
    request("f(x):=x^2+a")
    request("assume(t,positive)")
    request("1/3",op="memory",action="add")
    request("1/7")
    engine.registry=None
    restored=request(op="inspect")["state"]
    assert restored["memory"]=="1/3" and restored["variables"]["a"]=="5" and restored["assumptions"]["t"]=="positive"
    assert request("Ans*7+M*3+f(2)")["exact"]["text"]=="11"
    assert request("sqrt(t^2)")["exact"]["text"]=="t"
    assert request("integrate(sin(x),x,0,pi)")["exact"]["text"]=="2"
    assert request("ode(y'=y,y,x,3)")["exact"]["text"]=="y(x) = 3*exp(x)"
    engine.registry=None
    assert request("Ans")["exact"]["text"]=="y(x) = 3*exp(x)"
    curves=request(op="plot",sources=["sin(x)","f(x)"],min=-2,max=2,steps=40)["curves"]
    assert math.isclose(curves[0]["ys"][30],math.sin(1))
    assert curves[1]["ys"][20]==5
    assert request("x^2-1",op="investigate",kind="roots",min=-3,max=3)["exact"]["text"]=="{-1, 1}"
    for lhs,rhs,count in [("X+2","sin(X)",1),("ln(x)","x-2",2),("sin(x)","x/2",3)]:
        result=request(lhs,op="investigate",kind="intersection",other=rhs,min=-6,max=6)
        assert result["searched"] and len(result["points"])==count
        for p in result["points"]:
            x,y=p["x"],p["y"]
            right={"sin(X)":math.sin(x),"x-2":x-2,"x/2":x/2}[rhs]
            assert abs(y-right)<1e-11
            assert p["approxX"] and p["approxY"]
    exact=request("x^2",op="investigate",kind="intersection",other="2",min=0,max=2)["points"][0]
    assert exact["exactX"]["text"]=="sqrt(2)" and exact["approxX"]["text"].startswith("1.4142")
    point=request("1/3",op="coordinates",min=-2,max=2,steps=40,indices=[10])["points"][0]
    assert point["exactY"]["text"]=="1/3" and point["approxY"]["text"].startswith("0.3333")
    assert request("Ans")["exact"]["text"]=="y(x) = 3*exp(x)"
    request(op="reset")
    engine.registry=None
    assert not request(op="inspect")["state"]["hasAns"]
    print("PASS local JSON round-trip, exact Ans, M, functions, assumptions, ODE and plots")
    script="""
      import {Registry} from '../../web/core.js';
      import {catalog,entries,block} from '../../web/catalog.js';
      import {convert,fromText} from '../../web/math/convert.js';
      const rows=entries(new Registry().use(catalog)).flatMap(group=>group.items);
      console.log(JSON.stringify(rows.map(item=>[
        convert([block(item,item.samples.map(fromText))]),item.name==='conjugate'?'complex':'real'
      ])));
    """
    rows=json.loads(subprocess.check_output(["node","--input-type=module","-e",script],cwd=HERE))
    warnings=[]
    for source,domain in rows:
        result=request(source,options={"domain":domain})
        assert result["exact"]["text"]
        if result.get("warning"): warnings.append(source)
        engine.registry=None
        assert not request(op="inspect").get("warning"),source
    print("PASS",len(rows),"menu examples from archived Python code. Optional state warnings:",warnings)


if __name__=="__main__":
    check_archive()
    verify_engine()

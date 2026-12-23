"""Optional guard: compare paths, timestamps, sizes and hashes outside this build."""
import hashlib
import json
import os
from pathlib import Path
import sys

HERE=Path(__file__).resolve().parents[1]
ROOT=HERE.parents[1]
BASELINE=HERE/".work/baseline.json"


def snapshot():
    result={}
    for current,dirs,files in os.walk(ROOT):
        here=Path(current)
        dirs[:]=[d for d in dirs if here/d not in (ROOT/".git",HERE)]
        for f in files:
            path=here/f
            stat=path.stat()
            digest=hashlib.sha256(path.read_bytes()).hexdigest()
            result[path.relative_to(ROOT).as_posix()]=[stat.st_size,stat.st_mtime_ns,digest]
    return result


if __name__=="__main__":
    current=snapshot()
    if sys.argv[1:]==["--begin"]:
        BASELINE.parent.mkdir(exist_ok=True,parents=True)
        with BASELINE.open("x",encoding="utf-8") as output:
            json.dump(current,output)
        print("Recorded",len(current),"files.")
    else:
        original=json.loads(BASELINE.read_text(encoding="utf-8"))
        changes=[k for k in set(original)|set(current) if original.get(k)!=current.get(k)]
        if changes:
            raise SystemExit(f"Changed outside the package: {changes[:30]}")
        print(f"PASS {len(current)} outside files including apk.keystore unchanged. Excluded .git and package/android_arm.")

"""Optional desktop launch. Only the local UI is opened."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import webbrowser


def candidates():
    if sys.platform == "win32":
        for root in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"):
            if root in os.environ:
                for browser in ("Microsoft/Edge/Application/msedge.exe", "Google/Chrome/Application/chrome.exe"):
                    yield Path(os.environ[root]) / browser
    elif sys.platform == "darwin":
        for name in ("Google Chrome", "Microsoft Edge", "Chromium"):
            yield Path("/Applications")/(name+".app")/"Contents"/"MacOS"/name
    elif sys.platform.startswith("linux") and (os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY")):
        for name in ("chromium", "chromium-browser", "google-chrome", "microsoft-edge"):
            found = shutil.which(name)
            if found:
                yield Path(found)


def launch(url, tab=False):
    if not tab:
        for executable in candidates():
            if executable.is_file():
                try:
                    subprocess.Popen([str(executable), "--app="+url, "--window-size=490,930"],
                                     stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                     stderr=subprocess.DEVNULL)
                    return
                except OSError:
                    continue
    webbrowser.open(url, new=1)

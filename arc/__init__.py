"""弧光 CAS 计算 / Arc."""
VERSION = "0.0.7"
API = 1

# The local host and both static packagers share this switch.
ENABLE_STATISTICS = True
PAGE_FILES = {"statistics": ("index.js", "sheet.js", "results.js", "chart.js", "style.css")}


def page_plugins(exists):
    """Advertise only complete optional pages in the current distribution."""
    pages = {"statistics": (ENABLE_STATISTICS, "arc/stat_table.py")}
    return " ".join(name for name, (enabled, engine) in pages.items()
                    if enabled and exists(engine) and
                    all(exists(f"web/{name}/{file}") for file in PAGE_FILES[name]))

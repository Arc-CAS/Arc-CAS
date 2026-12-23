"""Cross-language checks for notation, packaging and developer documentation."""
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import unittest
from zipfile import ZipFile

from arc import VERSION, syntax
from arc.runtime import build_registry

ROOT = Path(__file__).resolve().parents[1]


class Contracts(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "constant table contract needs Node.js")
    def test_constant_ids(self):
        from arc.constants import VALUES
        source = """
          import {categories} from './web/constants.js';
          console.log(JSON.stringify(categories.flatMap(([,rows])=>rows.map(([id])=>id))));
        """
        ids = json.loads(subprocess.check_output(["node","--input-type=module","-e",source],cwd=ROOT))
        self.assertEqual(len(ids),46)
        self.assertEqual(set(ids),set(VALUES))
        self.assertEqual(ids[2],"c")

    @unittest.skipUnless(shutil.which("node"), "cross-language editor tests need Node.js")
    def test_keyboard_and_paste_agree(self):
        source = """
          import {Editor} from './web/math/editor.js';
          import {convert,fromText} from './web/math/convert.js';
          const factors=['2','-2','x','-x','(x+1)','e','π','(1/2)','sqrt(2)','sin(x)','x^2','2e-2'];
          const suffixes=['+1','-1','*2','/2','^2','(x+1)','x','e','π','!'];
          for(const a of factors) for(const b of factors) for(const op of ['/','^']) for(const end of suffixes) {
            const input=a+op+b+end;
            const editor=new Editor();
            for(const key of input) editor.type(key);
            console.log(JSON.stringify([input,editor.text(),convert(fromText(input))]));
          }
        """
        rows = subprocess.check_output(["node", "--input-type=module", "-e", source],
                                       encoding="utf-8", cwd=ROOT).splitlines()
        self.assertEqual(len(rows), 2880)
        for row in rows:
            label, typed, pasted = json.loads(row)
            self.assertEqual(syntax.parse(typed), syntax.parse(pasted), label)

    def test_docs_cover_functions_and_files(self):
        doc = (ROOT/"docs/TRUCTURE.md").read_text(encoding="utf-8")
        tree = doc.split("```text", 1)[1].split("```", 1)[0]
        for folder in ("arc", "web", "tests", "tools", "docs", "design"):
            for path in (ROOT/folder).rglob("*"):
                if path.is_file() and "__pycache__" not in path.parts:
                    self.assertIn(path.name, tree)
        ref = doc.split("### 运算名称和别名", 1)[1].split("## JavaScript", 1)[0]
        plugins = (ROOT/"docs/PLUGINS.md").read_text(encoding="utf-8")
        registry = build_registry()
        for name in registry.installed:
            self.assertIn(name, plugins)
        for group, key in registry.services:
            if group == "function":
                self.assertRegex(ref, rf"\b{re.escape(key)}\b")
        for file in ("README.md","docs/TRUCTURE.md","docs/DEVELOP.md","docs/PLUGINS.md"):
            path = ROOT/file
            content = path.read_text(encoding="utf-8")
            self.assertIn("v"+VERSION, content)
            for link in re.findall(r"\]\(([^)]+)\)", content):
                if "://" not in link:
                    self.assertTrue((path.parent/link.split("#")[0]).exists(), f"{file} -> {link}")
        for file in ("package.json", "package-lock.json"):
            self.assertEqual(json.loads((ROOT/file).read_text(encoding="utf-8"))["version"], VERSION)

    def test_bundle_checksums_when_available(self):
        for check in (ROOT/"dist").glob(f"Arc-v{VERSION}*.sha256"):
            checksum, filename = check.read_text(encoding="ascii").strip().split()
            path = check.with_name(filename)
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), checksum)
            with ZipFile(path) as bundle:
                self.assertIsNone(bundle.testzip())
                self.assertTrue(any(name.endswith("sympy-LICENSE") for name in bundle.namelist()))
                self.assertTrue(any(name.endswith("mpmath-LICENSE") for name in bundle.namelist()))
                self.assertFalse(any("__pycache__" in name for name in bundle.namelist()))

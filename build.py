#!/usr/bin/env python3
"""Build (and optionally install) the Qualitative Studio Zotero 7–11 plugin.

Usage:
  python3 build.py                         # validate + build zotero-qualitative-studio.xpi
  python3 build.py --install <PROFILE_DIR> # ...and copy it into <PROFILE_DIR>/extensions/<id>.xpi
"""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import zipfile
from xml.dom import minidom

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "addon")
OUT = os.path.join(ROOT, "zotero-qualitative-studio.xpi")
REPO = "Asstrole/zotero-qualitative-studio"
FIXED_DATE = (2026, 1, 1, 0, 0, 0)
TEXT_EXT = (".js", ".mjs", ".json", ".xhtml", ".svg", ".css", ".md", ".py", ".txt", ".ftl", "Makefile", ".gitignore")
FLOWER_CHAR = "\U0001F338"

COMPLIANCE_CHECKS = [
    ("inner" + "HTML", re.compile(r"\binner" + r"HTML\b")),
    ("outer" + "HTML", re.compile(r"\bouter" + r"HTML\b")),
    ("!" + "important", re.compile(r"!" + r"important")),
    ("bare fetch" + "(", re.compile(r"(?:^|[^.\w$])fe" + r"tch\s*\(", re.MULTILINE)),
    ("text-" + "decoration", re.compile(r"text-" + r"decoration", re.IGNORECASE)),
    ("regex lookbehind", re.compile(r"\(\?<[=!]")),
    ("legacy layer 2 name", re.compile("Taxonomy " + "PDF Triage", re.IGNORECASE)),
]

BUILTIN_PII_PATTERNS = [
    ("home path", re.compile(r"/ho" + r"me/[a-z0-9_.-]+", re.IGNORECASE)),
    ("user path", re.compile(r"/Us" + r"ers/[A-Za-z0-9_.-]+")),
    ("windows path", re.compile(r"[A-Z]:\\Us" + r"ers\\")),
    ("non-noreply email", re.compile(r"[A-Za-z0-9._%+-]+@(?!users\.noreply\.github\.com|b\.example|example\.(?:org|com))[A-Za-z0-9.-]+\.[a-z]{2,}", re.IGNORECASE)),
    ("api key", re.compile(r"(?:sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}|ghp_[A-Za-z0-9]{30,})")),
    ("legacy archive path", re.compile("_Archive_" + "OneNote_", re.IGNORECASE)),
    ("legacy layer 2 name", re.compile("Taxonomy " + "PDF Triage", re.IGNORECASE)),
]

REQUIRED_SHARED_CORES = ("content/qda-core.js", "content/transcript-core.js", "content/qdpx-core.js", "content/irb-shield-core.js")


def fail(msg):
    print(f"[build] ERROR: {msg}", file=sys.stderr)
    sys.exit(1)


def load_manifest():
    with open(os.path.join(SRC, "manifest.json"), encoding="utf-8") as f:
        m = json.load(f)
    z = m["applications"]["zotero"]
    for key in ("id", "update_url", "strict_min_version"):
        if not z.get(key):
            fail(f"manifest.json missing applications.zotero.{key}")
    return m


def validate():
    node = shutil.which("node")
    for rel_core in REQUIRED_SHARED_CORES:
        core_path = os.path.join(SRC, rel_core)
        if not os.path.isfile(core_path):
            fail(f"missing required shared core: addon/{rel_core}")

    compliance_hits = []
    for dirpath, _, files in os.walk(SRC):
        for fn in files:
            p = os.path.join(dirpath, fn)
            rel = os.path.relpath(p, ROOT)
            if fn.endswith(".js") and node and fn != "prefs.js":
                r = subprocess.run([node, "--check", p], capture_output=True, text=True)
                if r.returncode:
                    fail(f"syntax error in {rel}:\n{r.stderr}")
            if fn.endswith(".xhtml"):
                body = open(p, encoding="utf-8").read()
                if body.lstrip().startswith("<?xml"):
                    fail(f"{fn}: Zotero XHTML files must not start with an XML declaration")
                minidom.parseString(
                    '<div xmlns="http://www.w3.org/1999/xhtml" '
                    'xmlns:xul="http://www.mozilla.org/keymaster/gatekeeper/there.is.only.xul">'
                    + body + "</div>"
                )
            if fn == "prefs.js":
                for ln, line in enumerate(open(p, encoding="utf-8"), 1):
                    s = line.strip()
                    if s and not s.startswith("//") and not re.match(r'^pref\("[^"]+",\s*(".*"|true|false|-?\d+)\);$', s):
                        fail(f"prefs.js:{ln}: unexpected line: {s}")
            if fn.endswith((".js", ".css", ".xhtml", ".svg", ".ftl")):
                content = open(p, encoding="utf-8").read()
                if FLOWER_CHAR in content:
                    compliance_hits.append(f"{rel}: contains retired flower glyph")
                for label, rx in COMPLIANCE_CHECKS:
                    if rx.search(content):
                        compliance_hits.append(f"{rel}: forbidden pattern {label}")
    if compliance_hits:
        fail("static compliance gate failed:\n  " + "\n  ".join(compliance_hits[:20]))
    print("[build] validation & static compliance passed")


def pii_gate():
    default_ext = os.path.expanduser("~/.pii-patterns-public-repos")
    pat_file = os.environ.get("PII_PATTERNS_FILE") or (default_ext if os.path.isfile(default_ext) else os.path.join(ROOT, ".pii-patterns"))
    ext_pats = []
    if os.path.isfile(pat_file):
        ext_pats = [l.strip() for l in open(pat_file, encoding="utf-8") if l.strip() and not l.startswith("#")]
    ext_rx = re.compile("|".join(f"(?:{p})" for p in ext_pats), re.IGNORECASE) if ext_pats else None
    hits = []
    for dirpath, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in (".git", "__pycache__", "node_modules")]
        for fn in files:
            if fn == ".pii-patterns" or not fn.endswith(TEXT_EXT):
                continue
            p = os.path.join(dirpath, fn)
            rel = os.path.relpath(p, ROOT)
            for ln, line in enumerate(open(p, encoding="utf-8", errors="replace"), 1):
                if FLOWER_CHAR in line:
                    hits.append(f"{rel}:{ln} (retired flower glyph)")
                for label, rx in BUILTIN_PII_PATTERNS:
                    if rx.search(line):
                        hits.append(f"{rel}:{ln} ({label})")
                if ext_rx and ext_rx.search(line):
                    hits.append(f"{rel}:{ln} (external pattern)")
    if hits:
        fail("privacy / hygiene gate blocked the build:\n  " + "\n  ".join(hits[:20]))
    print("[build] zero-PII & hygiene gate passed")


def build_xpi():
    if os.path.exists(OUT):
        os.remove(OUT)
    entries = []
    for dirpath, dirs, files in os.walk(SRC):
        dirs.sort()
        for fn in sorted(files):
            if fn.endswith((".bak", "~")) or fn.startswith("."):
                continue
            full = os.path.join(dirpath, fn)
            entries.append((full, os.path.relpath(full, SRC).replace(os.sep, "/")))
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
        for full, arc in entries:
            info = zipfile.ZipInfo(arc, FIXED_DATE)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            with open(full, "rb") as f:
                z.writestr(info, f.read())
    print(f"[build] wrote {os.path.basename(OUT)} ({os.path.getsize(OUT)} bytes, {len(entries)} files)")


def write_update_json(m):
    z = m["applications"]["zotero"]
    sha = hashlib.sha512(open(OUT, "rb").read()).hexdigest()
    upd = {
        "addons": {
            z["id"]: {
                "updates": [
                    {
                        "version": m["version"],
                        "update_link": f"https://github.com/{REPO}/releases/download/v{m['version']}/zotero-qualitative-studio.xpi",
                        "update_hash": f"sha512:{sha}",
                        "applications": {
                            "zotero": {
                                "strict_min_version": z["strict_min_version"],
                                "strict_max_version": z.get("strict_max_version", "*"),
                            }
                        },
                    }
                ]
            }
        }
    }
    with open(os.path.join(ROOT, "update.json"), "w", encoding="utf-8") as f:
        json.dump(upd, f, indent=2)
        f.write("\n")
    print("[build] wrote update.json")


def install(profile, m):
    profile = os.path.abspath(os.path.expanduser(profile))
    if not os.path.isfile(os.path.join(profile, "prefs.js")):
        fail(f"{profile} does not look like a Zotero profile (no prefs.js)")
    ext = os.path.join(profile, "extensions")
    os.makedirs(ext, exist_ok=True)
    dst = os.path.join(ext, m["applications"]["zotero"]["id"] + ".xpi")
    shutil.copy2(OUT, dst)
    print(f"[build] installed -> {dst}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--install", nargs="?", const=os.environ.get("ZOTERO_PROFILE", ""), metavar="PROFILE_DIR")
    a = ap.parse_args()
    m = load_manifest()
    validate()
    pii_gate()
    build_xpi()
    write_update_json(m)
    if a.install is not None:
        if not a.install:
            fail("--install needs a profile directory (or set ZOTERO_PROFILE)")
        install(a.install, m)


if __name__ == "__main__":
    main()

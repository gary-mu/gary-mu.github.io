#!/usr/bin/env python3
"""Build REVIEW.md, the scroll-through file edition of the 2026 review.

Inlines style.css and app.js from src/, plus the SHARED data file
../review-2026/src/data.js, into dist/index.html, then copies it to
./index.html, which is what GitHub Pages serves. The page is open: no passphrase.
(--encrypt wraps it in the multi-passphrase gate from encrypt.js instead.)

Usage:
    python3 build.py                 # dist/index.html and the open ./index.html
    python3 build.py --dist-only     # dist only (--no-encrypt still works)
    python3 build.py --encrypt       # gated ./index.html; passphrases from review-2026/.passphrases (gitignored)
"""
import os, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC, DIST = HERE / "src", HERE / "dist"
DATA = HERE.parent / "review-2026" / "src" / "data.js"
PASSPHRASES = HERE.parent / "review-2026" / ".passphrases"  # gitignored; one passphrase per line
ENCRYPT_JS = HERE.parent / "review-2026" / "encrypt.js"
TITLE, BUTTON = "REVIEW.md", "Open"
INSTRUCTIONS = "Enter the passphrase Gary shared with you. Or enter your last name (lower case) if you're the intended audience."



IMG_DIR = HERE.parent / "review-2026" / "src" / "img"
def inline_images(html: str) -> str:
    """Replace src="img/<file>" with a base64 data URI so the single-file page stays self-contained."""
    import base64, re
    def repl(m):
        p = IMG_DIR / m.group(1)
        mime = "image/webp" if p.suffix == ".webp" else "image/png"
        return f'src="data:{mime};base64,' + base64.b64encode(p.read_bytes()).decode() + '"'
    return re.sub(r'src="img/([^"]+)"', repl, html)


def inline() -> Path:
    html = (SRC / "index.html").read_text()
    css = (SRC / "style.css").read_text()
    html = html.replace('<link rel="stylesheet" href="style.css" />', f"<style>\n{css}\n</style>")
    data = DATA.read_text().replace("</script", "<\\/script")
    app = (SRC / "app.js").read_text().replace("</script", "<\\/script")
    html = html.replace('<script src="data.js"></script>', f"<script>\n{data}\n</script>")
    html = html.replace('<script src="app.js"></script>', f"<script>\n{app}\n</script>")
    track = (DATA.parent / "track.js").read_text().replace("</script", "<\\/script")   # shared analytics
    html = html.replace('<script src="track.js"></script>', f"<script>\n{track}\n</script>")
    html = inline_images(html)
    DIST.mkdir(exist_ok=True)
    out = DIST / "index.html"
    out.write_text(html)
    print(f"inlined -> {out} ({out.stat().st_size // 1024} KB)")
    return out


def encrypt(plain: Path, passphrases: Path) -> None:
    """Multi-passphrase gate: see review-2026/encrypt.js."""
    cmd = ["node", str(ENCRYPT_JS), str(plain), str(HERE / "index.html"), str(passphrases),
           "--title", TITLE, "--button", BUTTON, "--instructions", INSTRUCTIONS, "--key-id", "unwrapped-2026"]
    subprocess.run(cmd, check=True, cwd=HERE)


if __name__ == "__main__":
    plain = inline()
    if "--dist-only" in sys.argv or "--no-encrypt" in sys.argv:
        pass                                          # preview build only
    elif "--encrypt" in sys.argv:                     # put the passphrase gate back
        if not PASSPHRASES.exists():
            sys.exit(f"No passphrases file at {PASSPHRASES} (one per line)")
        encrypt(plain, PASSPHRASES)
    else:                                             # default since Nov 26 2026: published open, no passphrase
        import shutil
        shutil.copyfile(plain, HERE / "index.html")
        print(f"published open -> {HERE / 'index.html'}")

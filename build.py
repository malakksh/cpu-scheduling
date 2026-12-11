"""Merge the modular source into one self-contained dist/index.html.
Usage: python3 build.py"""
import re, pathlib
root = pathlib.Path(__file__).parent
html = (root / "index.html").read_text(encoding="utf-8")
css = (root / "css/style.css").read_text(encoding="utf-8")
html = html.replace('<link rel="stylesheet" href="css/style.css">', "<style>\n" + css + "\n</style>")
def inline(m):
    src = m.group(1)
    code = (root / src).read_text(encoding="utf-8").replace("</script", "<\\/script")
    return f"<script>\n/* ===== {src} ===== */\n{code}\n</script>"
html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
(root / "dist").mkdir(exist_ok=True)
(root / "dist/index.html").write_text(html, encoding="utf-8")
print("dist/index.html", len(html), "bytes")

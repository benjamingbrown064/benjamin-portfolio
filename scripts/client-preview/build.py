"""Copies the client area and studio prototype into public/client-area/ and points its links at the site's own addresses.
Run: python3 -I scripts/client-preview/build.py <prototype folder> public/client-area   (docs/v14.md, "Client area preview")
Sample data only: nothing on these pages talks to a server. The real client area replaces them."""
import re, shutil, sys, pathlib
src, out = map(pathlib.Path, sys.argv[1:3])
PAGES = {"client": "/client", "client-progress": "/client/progress", "client-files": "/client/files", "client-invoices": "/client/invoices",
         "client-support": "/client/support", "studio": "/studio", "studio-client": "/studio/client", "studio-new": "/studio/new"}
LINKS = {**PAGES, "index": "/", "login": "/login", "about": "/about", "founders": "/founders", "privacy": "/privacy", "terms": "/terms", "contact": "/contact"}
def links(s): return re.sub(r'(["\'])([a-z0-9-]+)\.html(?=[#"\'])', lambda m: m[1] + LINKS[m[2]], s)
if out.exists(): shutil.rmtree(out)
used = set()
for name in PAGES:
    s = links((src / f"{name}.html").read_text())
    s = re.sub(r'<link rel="stylesheet" href="assets/css/booking\.css">\n?|<script src="assets/js/booking\.js" defer></script>\n?', '', s)
    s = s.replace('href="#book" data-bb-book', 'href="/contact"').replace('content="noindex"', 'content="noindex, nofollow"')
    s = s.replace("assets/", "/client-area/")
    used |= set(re.findall(r'/client-area/([\w./-]+)', s))
    out.mkdir(parents=True, exist_ok=True); (out / f"{name}.html").write_text(s)
for f in list(used):
    t = src / "assets" / f
    if f.endswith(".css"): used |= {str(pathlib.PurePosixPath(u[3:])) for u in re.findall(r'url\((\.\./[^)]+)\)', t.read_text())}
for f in sorted(used):
    t = src / "assets" / f; d = out / f; d.parent.mkdir(parents=True, exist_ok=True)
    if f.endswith(".js"): d.write_text(links(t.read_text()).replace("bb-theme", "bb:theme").replace("bb-cur", "bb:cur"))
    else: d.write_bytes(t.read_bytes())
print(len(PAGES), "pages,", len(used), "files")

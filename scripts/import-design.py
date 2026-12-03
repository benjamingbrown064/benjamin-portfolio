#!/usr/bin/env python3
"""Import the static design export into the Next.js site.

Usage:  python3 scripts/import-design.py "<path to 'Benjamin Brown Website v12' folder>"

Writes:
  site/pages/<name>.html   full HTML documents with clean links, absolute asset paths and {{tokens}}
  public/site/**           stylesheets, scripts, images, fonts and embedded films

The design is plain HTML/CSS/JS. Pages are served by route handlers (src/lib/site.ts) which fill in
the tokens. Re-run this script when a new design export arrives; edits that must survive a re-import
belong in PATCHES below or in public/site/v13/ (hand-written, never overwritten).
"""
import hashlib, os, re, shutil, subprocess, sys, urllib.parse, urllib.request, json

SRC = sys.argv[1]
# Files Ben sent after the main design export live in scripts/design-overrides/ (same paths as the design folder).
# They are laid over a temporary copy of the design, so the original export is never modified.
OVERRIDES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "design-overrides")
if os.path.isdir(OVERRIDES):
    import tempfile
    _merged = os.path.join(tempfile.mkdtemp(prefix="bb-design-"), "design")
    shutil.copytree(SRC, _merged)
    for _d, _dirs, _fs in os.walk(OVERRIDES):
        for _f in _fs:
            if _f == "README.md" and _d == OVERRIDES:
                continue
            _rel = os.path.relpath(os.path.join(_d, _f), OVERRIDES)
            os.makedirs(os.path.dirname(os.path.join(_merged, _rel)), exist_ok=True)
            shutil.copyfile(os.path.join(_d, _f), os.path.join(_merged, _rel))
    SRC = _merged
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGES_OUT = os.path.join(ROOT, "site", "pages")
PUB = os.path.join(ROOT, "public", "site")

# design file -> (output name, public URL)
PAGES = {
    "Ben Brown Portfolio v12.html": ("home", "/"),
    "index.html": (None, "/"),
    "work.html": ("work", "/work"),
    "services.html": ("method", "/method"),
    "journal.html": ("journal", "/journal"),
    "journal-article.html": ("journal-article", "/journal"),  # template only; articles are added one by one
    "contact.html": ("contact", "/contact"),
    "discovery.html": ("discovery", "/discovery"),
    "login.html": ("login", "/login"),  # client sign-in (19 Nov 2026): front end only, no backend yet
    "work/warrantyos-v3.html": ("work-warrantyos", "/work/warrantyos"),
    "work/warrantyos-v2.html": (None, "/work/warrantyos"),
    "work/taskbox-v2.html": ("work-taskbox", "/work/taskbox"),
    "work/govscape.html": ("work-govscape", "/work/govscape"),
    "work/wilbolaw.html": ("work-wilbolaw", "/work/wilbolaw"),  # 19 Nov 2026, from design-overrides
    # Case studies still being written: cards point at the work index until they exist.
    "work/case-study.html": (None, "/work"),
}
PAGE_BY_BASENAME = {}
for k, (_, url) in PAGES.items():
    PAGE_BY_BASENAME.setdefault(os.path.basename(k), url)

SKIP_FILES = {
    "Mobile Preview.html", "README.md", "index.html", "work/case-study.html", "work/warrantyos-v2.html",
    "work/warrantyos-v2.jsx",
    "v3/bb-agent.js",  # replaced by public/site/v13/toto.js
    "v5/voice.js",  # browser-speech layer for the old chat; voice returns with the assistant's own voice stage
}
SKIP_DIRS = ()
OPTIMISE_CSS = os.environ.get("OPTIMISE_CSS", "1") != "0"
ASSET_EXT = (".png", ".jpg", ".jpeg", ".svg", ".webp", ".gif", ".mp4", ".woff2", ".css", ".js", ".jsx", ".html", ".ico")
RENAMED = {}  # public-relative path -> new public-relative path (png -> jpg, jsx -> js)


def rel(p):
    return os.path.relpath(p, SRC).replace(os.sep, "/")


def is_external(u):
    return re.match(r"^(?:[a-z][a-z0-9+.-]*:|//|#)", u, re.I) is not None


def rewrite_url(u, base_dir):
    """Map a relative design URL to a site URL. base_dir is the design-relative dir of the referring file."""
    if not u or is_external(u) or u.startswith("/") or "{{" in u:
        return u
    path, sep, frag = u.partition("#")
    path, qsep, query = path.partition("?")
    path = urllib.parse.unquote(path)
    if not path:
        return u
    target = os.path.normpath(os.path.join(base_dir, path)).replace(os.sep, "/")
    if target in PAGES:
        url = PAGES[target][1]
        if target == "work/case-study.html":
            return url  # drop the fragment, the template is not published
        return url + (sep + frag if frag else "")
    if target.startswith(".."):
        return u
    target = RENAMED.get(target, target)
    return "/site/" + urllib.parse.quote(target) + (sep + frag if frag else "")


ATTR_RE = re.compile(r'(\s(?:href|src|poster|data-src|data-poster|content)=)(["\'])(.*?)\2', re.S)
CSSURL_RE = re.compile(r'url\((["\']?)([^)"\']+)\1\)')


def rewrite_html(html, base_dir):
    def attr(m):
        name, q, val = m.group(1), m.group(2), m.group(3)
        if name.strip().startswith("content") and not re.search(r"\.(png|jpg|svg|html)$", val):
            return m.group(0)
        return name + q + rewrite_url(val, base_dir) + q
    html = ATTR_RE.sub(attr, html)
    # url() inside style attributes and <style> blocks of the page
    html = CSSURL_RE.sub(lambda m: "url(" + m.group(1) + rewrite_url(m.group(2), base_dir) + m.group(1) + ")", html)
    return html


STR_RE = re.compile(r'(["\'])((?:\.\./|[A-Za-z0-9_%-]+/)*[A-Za-z0-9_%. -]+\.(?:html|png|jpg|jpeg|svg|mp4|webp))((?:[#?][^"\']*)?)\1')


def rewrite_script(code, base_dir):
    """Rewrite path-like string literals in a script. Page links are matched by file name because scripts
    are shared by pages at different depths."""
    def lit(m):
        q, path, tail = m.group(1), m.group(2), m.group(3)
        base = os.path.basename(urllib.parse.unquote(path))
        if path.endswith(".html") and base in PAGE_BY_BASENAME and "assets" not in path:
            return q + PAGE_BY_BASENAME[base] + tail + q
        if "/" not in path:
            return m.group(0)  # bare file names inside scripts are not paths we own
        return q + rewrite_url(path, base_dir) + tail + q
    return STR_RE.sub(lit, code)


def run(cmd, **kw):
    return subprocess.run(cmd, check=True, capture_output=True, text=True, **kw)


def has_alpha(path):
    try:
        out = run(["sips", "-g", "hasAlpha", path]).stdout
        return "hasAlpha: yes" in out
    except Exception:
        return True


def optimise_image(src, dst_rel):
    """Copy an image into public/site, shrinking large photographs. Returns the final public-relative path."""
    dst = os.path.join(PUB, dst_rel)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    ext = os.path.splitext(src)[1].lower()
    size = os.path.getsize(src)
    if ext in (".png", ".jpg", ".jpeg") and size > 350_000:
        to_jpeg = ext != ".png" or not has_alpha(src)
        if to_jpeg:
            out_rel = os.path.splitext(dst_rel)[0] + ".jpg"
            out = os.path.join(PUB, out_rel)
            run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "78", "-Z", "2200", src, "--out", out])
            if os.path.getsize(out) < size:
                return out_rel
            os.remove(out)
        else:
            run(["sips", "-Z", "2000", src, "--out", dst])
            if os.path.getsize(dst) < size:
                return dst_rel
    shutil.copyfile(src, dst)
    return dst_rel


def fetch(url, ua="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"):
    req = urllib.request.Request(url, headers={"User-Agent": ua})
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read()


def build_fonts():
    """Self-host the Google fonts the design links to (latin and latin-ext only)."""
    out_dir = os.path.join(PUB, "fonts")
    css_path = os.path.join(out_dir, "fonts.css")
    if os.path.exists(css_path):
        return
    os.makedirs(out_dir, exist_ok=True)
    css = fetch("https://fonts.googleapis.com/css2?family=Geist:wght@300..700&family=Geist+Mono:wght@400;500&family=Anton&family=Archivo:wght@750&display=swap").decode()
    blocks = re.findall(r"/\* ([a-z-]+) \*/\s*(@font-face\s*{.*?})", css, re.S)
    keep, n = [], 0
    for subset, block in blocks:
        if subset not in ("latin", "latin-ext"):
            continue
        fam = re.search(r"font-family:\s*'([^']+)'", block).group(1).replace(" ", "")
        wght = re.search(r"font-weight:\s*([0-9 ]+)", block).group(1).strip().replace(" ", "-")
        url = re.search(r"url\((https://[^)]+)\)", block).group(1)
        name = f"{fam}-{wght}-{subset}.woff2"
        with open(os.path.join(out_dir, name), "wb") as f:
            f.write(fetch(url))
        keep.append(block.replace(url, name))
        n += 1
    with open(css_path, "w") as f:
        f.write("/* Self-hosted copies of the Google fonts used by the design. Generated by scripts/import-design.py */\n" + "\n".join(keep) + "\n")
    print("fonts:", n, "files")


def build_vendor():
    out_dir = os.path.join(PUB, "vendor")
    os.makedirs(out_dir, exist_ok=True)
    for name, url in (("react.production.min.js", "https://unpkg.com/react@18.3.1/umd/react.production.min.js"),
                      ("react-dom.production.min.js", "https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js")):
        p = os.path.join(out_dir, name)
        if not os.path.exists(p):
            with open(p, "wb") as f:
                f.write(fetch(url))


def compile_jsx(src_path, dst_rel):
    """Precompile a Babel-in-the-browser JSX file to plain JS (classic React.createElement)."""
    out_rel = os.path.splitext(dst_rel)[0] + ".js"
    out = os.path.join(PUB, out_rel)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    code = apply_patches(dst_rel, open(src_path, encoding="utf-8").read())
    code = rewrite_script(code, os.path.dirname(rel(src_path)))
    r = subprocess.run(["npx", "--yes", "esbuild@0.25.10", "--loader=jsx", "--jsx=transform", "--target=es2019", "--charset=utf8"],
                       input=code, capture_output=True, text=True, cwd=ROOT)
    if r.returncode != 0:
        raise SystemExit("esbuild failed for " + src_path + "\n" + r.stderr)
    with open(out, "w", encoding="utf-8") as f:
        f.write(r.stdout)
    return out_rel


# Text edits applied on every import: (file, old, new, expected count or None for "at least one").
PATCHES = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "design-patches.json"), encoding="utf-8"))


def apply_patches(name, text):
    for p in PATCHES:
        if p["file"] != name:
            continue
        n = text.count(p["old"])
        if n == 0:
            raise SystemExit(f"patch did not match in {name}: {p['old'][:70]!r}")
        if "count" in p and n != p["count"]:
            raise SystemExit(f"patch matched {n} times, expected {p['count']} in {name}: {p['old'][:70]!r}")
        text = text.replace(p["old"], p["new"])
    return text


BLOCKS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "design-blocks")


def must_sub(pattern, repl, html, what, flags=re.S, optional=False):
    out, n = re.subn(pattern, lambda m: repl(m) if callable(repl) else repl, html, count=1, flags=flags)
    if n == 0 and not optional:
        raise SystemExit("structural edit did not match: " + what)
    return out


def wrap(name):
    return lambda m: "<!--block:%s-->%s<!--/block:%s-->" % (name, m.group(0), name)


SOON_TAG = '<span class="soon-tag">Case study coming soon</span>'
GO_RE = re.compile(r'<span class="go">.*?</span>', re.S)


def coming_soon_cards(html, src_rel):
    """Project cards whose case study is not written yet (WilboLaw, Ascra, Ghost Mode) carry a "Coming soon"
    label and are not links. In the design they are the cards that point at the unpublished case-study
    template, plus the Ghost Mode card. When a case study is published, give its card a real link in the
    design and it drops out of this automatically."""
    def unlink(m):
        inner = GO_RE.sub("", m.group(1), count=1)  # no arrow: there is nowhere to go yet
        inner = inner.replace('<div class="media img">', '<div class="media img">' + SOON_TAG, 1)
        return '<div class="card has-ov soon">' + inner + "</div>"
    html, n = re.subn(r'<a class="card has-ov" href="(?:work/)?case-study\.html[^"]*">(.*?)</a>', unlink, html, flags=re.S)
    if n != 1:  # Ascra (WilboLaw got its case study on 19 Nov 2026)
        raise SystemExit("expected 1 unpublished case-study card in %s, found %d" % (src_rel, n))
    ghost = '<div class="card gx-card"><div class="media solo">'
    if html.count(ghost) != 1:
        raise SystemExit("Ghost Mode card not found in " + src_rel)
    return html.replace(ghost, '<div class="card gx-card soon"><div class="media solo">' + SOON_TAG)


def home_method_panel(html):
    """Home page: the ten method rows open the area panel over the page (the same panel the method page
    uses) instead of leaving for /method. The row keeps its link as the fallback when scripts are off."""
    method = open(os.path.join(SRC, "services.html"), encoding="utf-8").read()
    data = re.search(r'<script type="application/json" id="sk-data">.*?</script>', method, re.S)
    if not data:
        raise SystemExit("method page area data (sk-data) not found")
    order = [a["id"] for a in json.loads(re.search(r">(.*)</script>", data.group(0), re.S).group(1))]
    seen = []
    def row(m):
        slug = m.group(1)
        if slug not in order:
            raise SystemExit("home method row points at an unknown area: " + slug)
        seen.append(slug)
        return '<a class="svc" href="services.html#%s" data-sk data-i="%d"' % (slug, order.index(slug))
    html = re.sub(r'<a class="svc" href="services\.html#([a-z-]+)"', row, html)
    if len(seen) != len(order):
        raise SystemExit("expected %d method rows on the home page, found %d" % (len(order), len(seen)))
    html = html.replace("</head>", '<link rel="stylesheet" href="v12/skills.css">\n<link rel="stylesheet" href="v12/route.css">\n</head>', 1)
    return html.replace("</body>", data.group(0) + '\n<script src="v12/skills.js"></script>\n</body>', 1)


def home_what_changes(html):
    """Home page: the "What changes" dialog (Agile, Agentic, Fast...) is rebuilt in public/site/v13/what-changes.js.
    The design's own dialog is removed, which also leaves its script with nothing to attach to."""
    html = must_sub(r'<dialog class="oc-dlg" id="oc-dlg".*?</dialog>\s*', "", html, "what-changes dialog")
    return html.replace("</body>", '<script src="/site/v13/what-changes.js" defer></script>\n</body>', 1)


def home_what_i_build(html):
    """Home page: "What I build" (Ben's training document, 26 Nov 2026), in Ben's own design (Benjamin (29).zip):
    seven builds, one on stage at a time, then "Your data". Markup in design-blocks/what-i-build.html (his
    section.html); his build.css and build.js are kept by hand in public/site/v13/."""
    block = open(os.path.join(BLOCKS, "what-i-build.html"), encoding="utf-8").read().strip()
    html = must_sub(r'(?=<section class="cx-sec cx-work" id="work")', lambda m: block + "\n", html, "home what I build")
    # Ben's design for it (Benjamin (29).zip, 26 Nov 2026): index + stage on desktop, accordion on phones.
    html = html.replace("</head>", '<link rel="stylesheet" href="/site/v13/build.css">\n</head>', 1)
    return html.replace("</body>", '<script src="/site/v13/build.js" defer></script>\n</body>', 1)


def method_portfolio(html):
    """Method page: "Low risk first. Then the big bets." (Ben's training document, 26 Nov 2026), after "Where to start"."""
    block = open(os.path.join(BLOCKS, "method-portfolio.html"), encoding="utf-8").read().strip()
    return must_sub(r'(?=</main>)', lambda m: block + "\n", html, "method plan section", flags=0)


# "The record" (Ben's visual, 26 Nov 2026): photo on the left, a dark panel on the right, three rows.
RECORD = [("5", "in market", "Live", "on"), ("1", "in beta", "Testing", "on"), ("20", "handed over", "Run without me", "hot")]


def home_record(html):
    """Home page: "The record" rows rebuilt from RECORD (26 dots each, the count lit). Layout in public/site/v13/site.css."""
    rows = []
    for n, label, tag, kind in RECORD:
        dots = "".join('<i%s style="--k:%d"></i>' % (' class="%s"' % kind if k < int(n) else "", k) for k in range(26))
        rows.append('<div class="led-row lr%s"><span class="n">%s</span><span class="lr-b"><span class="lr-t"><span class="t">%s</span>'
                    '<span class="lr-tag"><i></i>%s</span></span><span class="lr-tally" aria-hidden="true">%s</span></span></div>'
                    % (" hot" if kind == "hot" else "", n, label, tag, dots))
    return must_sub(r'(<section class="band ledger-band lr-band".*?<div class="led">).*?(</div>\s*<span class="small">)',
                    lambda m: m.group(1) + "".join(rows) + m.group(2), html, "home record rows")


def home_consolidate(html):
    """Home page, consolidated (Ben's homepage-update export, Benjamin (3).zip, 3 Dec 2026). "What I do" (harness) and
    the closing statement section are gone; "What I build" lives on as chips in the method's Build step
    (design-blocks/method-stack.html, clicks in v13/home-ask.js). The equation moves up under Latest and takes the
    "What I do" eyebrow plus the "aim" line. "The record" band becomes "On scoping": the NO statement on the stair
    photo, after Pricing. Styles: public/site/v13/home-consolidate.css."""
    html = must_sub(r'<section class="cx-sec hx2" id="harness".*?</section>\s*', "", html, "home what I do (harness)")
    eq = re.search(r'<section class="sec dark eqx" id="innovation".*?</section>\s*', html, re.S)
    if not eq:
        raise SystemExit("home equation section not found")
    html = html.replace(eq.group(0), "", 1)
    eqx = must_sub(r'<span class="eyebrow">The equation</span>', '<span class="eyebrow">What I do</span>', eq.group(0), "equation eyebrow")
    eqx = must_sub(r'(<p class="lede eqx-note rv">.*?</p>)', lambda m: m.group(1) + '\n<p class="lede eqx-note eqx-aim rv">The aim isn\u2019t fewer people. It\u2019s freer people, making the right decisions with the data in front of them.</p>', eqx, "equation aim line")
    html = must_sub(r'(?=<section class="cx-sec cx-work" id="work")', lambda m: eqx, html, "home equation before work")
    st = re.search(r'<section class="sec" data-screen-label="13 Statement">\s*(<div class="w say sx rv">.*?</div>)\s*</section>\s*', html, re.S)
    if not st:
        raise SystemExit("home statement section not found")
    html = html.replace(st.group(0), "", 1)
    say = st.group(1).replace('<div class="w say sx rv">', '<div class="say sx sx-side rv">', 1)
    band = re.search(r'<section class="band ledger-band lr-band".*?</section>\s*', html, re.S)
    if not band:
        raise SystemExit("home record band not found")
    html = html.replace(band.group(0), "", 1)
    scoping = band.group(0)
    scoping = scoping.replace('data-screen-label="06 The record"', 'data-screen-label="06 On scoping"', 1)
    scoping = must_sub(r'<div class="w"><div class="ledger rv">.*?</div></div>\s*(?=</section>)', lambda m: '<div class="w">' + say + '</div>\n', scoping, "on scoping panel")
    html = must_sub(r'(?=<section class="sec grey" id="testimonials")', lambda m: scoping, html, "on scoping after pricing")
    html = html.replace("</head>", '<link rel="stylesheet" href="/site/v13/home-consolidate.css">\n</head>', 1)
    return html.replace("</body>", '<script src="/site/v13/home-ask.js" defer></script>\n</body>', 1)


def home_method_stack(html):
    """Home page: "The method, assembled" (Ben, 18 Nov 2026). A scroll section above the Methods list: a 3D device
    (Blender renders) gains one layer per stage of the method. Markup in design-blocks/method-stack.html; its
    stylesheet, script and images are hand-kept in public/site/v13/method/."""
    block = open(os.path.join(BLOCKS, "method-stack.html"), encoding="utf-8").read().strip()
    html = must_sub(r'(?=<section class="sec grey" id="services")', lambda m: block, html, "home method stack")
    html = html.replace("</head>", '<link rel="stylesheet" href="/site/v13/method/stack.css">\n</head>', 1)
    return html.replace("</body>", '<script src="/site/v13/method/device.js" defer></script>\n<script src="/site/v13/method/fit.js" defer></script>\n</body>', 1)


# Home sections Ben has hidden (18 Nov 2026) but may bring back: still in the page, not shown.
# To bring one back, delete its id from this list, re-run the import and build.
HIDDEN_HOME_SECTIONS = ("why", "services")  # "What changes when one person owns…", Methods list


def home_hide_sections(html):
    for sid in HIDDEN_HOME_SECTIONS:
        html = must_sub(r'<section class="[^"]*" id="%s"' % sid, lambda m: m.group(0) + " hidden", html, "hide home section " + sid)
    return html


# Home banner (Ben, 19 Nov 2026): a single still photo replaced the flick slideshow. The slideshow (frames in
# public/site/v13/hero-flick/, script hero-flick.js) is kept: set HERO_FLICK = True to bring it back.
HERO_FLICK = False
HERO_STILL = "/site/v13/hero/ben-study-chair.webp"  # 25 Nov (Ben). Earlier: ben-loft-sofa, ben-room-sofa, ben-study-desk (19 Nov)
HERO_ALT = "Benjamin Brown sitting cross-legged in a white swivel chair with an iPad, in a study with dark wooden bookshelves, a desk and a tall window"


def home_hero_flick(html):
    """Home banner: the "flick" slideshow (Ben, 19 Nov 2026). One photo element in light and dark mode (the dark-mode
    portrait is dropped), starting on frame 1; public/site/v13/hero-flick.js runs the 15 frames once and stops on the moon."""
    html = must_sub(r'<img class="h-dk" src="/?(?:site/)?assets/ben-portrait\.jpg"[^>]*>\s*', "", html, "hero dark-mode portrait")
    html = must_sub(r'<img class="h-lt" src="[^"]*ben-sofa-bw-2\.jpg"',
                    '<img class="h-lt h-flick" src="%s" fetchpriority="high"' % ("/site/v13/hero-flick/01.webp" if HERO_FLICK else HERO_STILL), html, "hero sofa photo")
    if not HERO_FLICK:
        return must_sub(r'(<img class="h-lt h-flick"[^>]*?alt=")[^"]*(")', lambda m: m.group(1) + HERO_ALT + m.group(2), html, "hero alt")
    return html.replace("</body>", '<script src="/site/v13/hero-flick.js" defer></script>\n</body>', 1)


def home_side_project(html):
    """Home page banner: a pill in the bottom-right corner linking to the BomberBot side project."""
    pill = ('<a class="hero-game" href="https://www.bomberbot.app" target="_blank" rel="noopener">'
            '<span class="ic" aria-hidden="true"><svg viewBox="0 0 32 32"><circle cx="14.5" cy="18.5" r="8.5" fill="#1d1d1f"/>'
            '<path d="M19.6 11.6l2.1-2.1" stroke="#1d1d1f" stroke-width="3.2" stroke-linecap="round"/>'
            '<path d="M22.2 9.2c.9-1.6 2.3-2.1 3.6-1.5" fill="none" stroke="#1d1d1f" stroke-width="1.5" stroke-linecap="round"/>'
            '<circle cx="26.4" cy="7.6" r="1.7" fill="#ff6b1f"/><circle cx="11.6" cy="15.6" r="1.6" fill="#fff" opacity=".35"/></svg></span>'
            '<span class="tx"><span class="k2">Side project</span><b>Want to play a game?</b><span style="display:block;font-size:12.5px;font-weight:500;opacity:.75;margin-top:3px">A retro game I built for fun. Toto’s in it.</span></span>'
            '<span class="arr" aria-hidden="true">→</span><span class="sr-only"> (opens bomberbot.app in a new tab)</span></a>')
    return must_sub(r'(<div class="w hero-cap"><div>.*?</div>)(</div>)', lambda m: m.group(1) + pill + m.group(2), html, "home banner side-project pill")


def structural_edits(src_rel, html):
    """Edits that depend on page structure rather than exact text. Blocks wrapped in
    <!--block:name--> markers are kept, removed or replaced by src/lib/site.ts."""
    if '<footer class="foot dark ft"' in html:
        # Pages Ben sent after the main export (sign-in, WilboLaw) carry a newer footer design (".ft", needs
        # v12/footer.css). Give them the same footer as every other page; restyle all footers together if wanted.
        contact = apply_patches("contact.html", open(os.path.join(SRC, "contact.html"), encoding="utf-8").read())
        foot = re.search(r'<footer class="foot dark".*?</footer>', contact, re.S).group(0)
        if os.path.dirname(src_rel):
            # The footer is taken from a page at the top level, so its relative links need to climb out of this folder.
            foot = re.sub(r'((?:href|src)=")(?!https?:|/|#|mailto:|tel:|\.\./)', r'\1../', foot)
        html = must_sub(r'<footer class="foot dark ft".*?</footer>', lambda m: foot, html, "newer footer")
        html = re.sub(r'<link rel="stylesheet" href="(?:\.\./)?v12/footer\.css">\s*', "", html)
    # footer: social links come from the fact sheet, legal links are real pages
    html = re.sub(r'<div><h4>Elsewhere</h4>(?:<a href="#">[^<]*</a>)+</div>', "{{footer_social}}", html)
    html = html.replace('<nav><a href="#">Privacy</a><a href="#">Terms</a></nav>',
                        '<nav><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav>')
    if src_rel in ("Ben Brown Portfolio v12.html", "work.html"):
        html = coming_soon_cards(html, src_rel)
    if src_rel == "Ben Brown Portfolio v12.html":
        # The home page had no <main>. It wraps everything between the menu and the footer and takes no box of its
        # own (display:contents), so nothing moves; it is there for screen readers and the skip link.
        html = must_sub(r'<header class="hero dark" id="top"', '<main id="main" style="display:contents">\n<header class="hero dark" id="top"', html, "home main open", flags=0)
        html = must_sub(r'<footer class="foot dark"', '</main>\n<footer class="foot dark"', html, "home main close", flags=0)
        html = home_method_panel(html)
        html = home_what_changes(html)
        html = home_side_project(html)
        html = home_method_stack(html)
        # 3 Dec 2026: What I build and The record left the home page (home_consolidate). Their functions are kept.
        html = home_hide_sections(html)
        html = home_hero_flick(html)
        pricing = open(os.path.join(BLOCKS, "pricing.html"), encoding="utf-8").read().strip()
        html = must_sub(r'<section class="sec grey" id="pricing".*?</section>', pricing, html, "home pricing")
        # "Latest project" tile: the Taskbox "Talk it through" animation sits over the right of the photo.
        # It is decoration inside a link, so it is hidden from assistive technology and ignores the pointer.
        html = must_sub(r'(<a class="lt-c" href="work/taskbox-v2\.html" data-ov>\s*<img[^>]*>)',
                        lambda m: m.group(1).replace(' data-ov', '') + '<iframe class="lt-film" src="/site/v13/films/taskbox-talk-half/index.html" title="" aria-hidden="true" tabindex="-1" loading="lazy" allowtransparency="true"></iframe>',
                        html, "latest project tile")
        html = must_sub(r'<section class="sec" id="journal".*?</section>', wrap("home_journal"), html, "home journal")
        html = must_sub(r'<a class="lt-c bw" href="journal-article\.html">.*?</a>', wrap("home_latest_journal"), html, "home latest journal tile")
        # Ben's Latest panels design (Benjamin (30).zip, 26 Nov 2026) replaces the whole "Latest" section; the journal
        # panel is filled in by src/lib/site.ts (homeLatestJournal). Styles: public/site/v13/latest.css.
        latest = open(os.path.join(BLOCKS, "latest.html"), encoding="utf-8").read().strip()
        html = must_sub(r'<section class="lt".*?</section>', lambda m: latest, html, "home latest panels")
        html = html.replace("</head>", '<link rel="stylesheet" href="/site/v13/latest.css">\n</head>', 1)
        html = home_consolidate(html)
    if src_rel == "journal-article.html":
        # Long-form how-to articles (steps, tables, prompt blocks, diagrams): Ben's v12/article.css, 18 Nov 2026,
        # kept by hand in public/site/v13/article.css because it arrived with an article, not with a design export.
        html = html.replace("</head>", '<link rel="stylesheet" href="/site/v13/article.css">\n</head>', 1)
    if src_rel == "journal.html":
        # The Notes page grid (Ben's Journal Index design, 25 Nov 2026), kept by hand in public/site/v13/journal-index.css.
        html = html.replace("</head>", '<link rel="stylesheet" href="/site/v13/journal-index.css">\n</head>', 1)
        html = must_sub(r'<section class="jx-sec" data-screen-label="02 Latest entry">.*?</section>\s*<section class="jx-sec" id="entries".*?</section>',
                        wrap("journal_entries"), html, "journal entries")
    if src_rel == "services.html":
        html = method_portfolio(html)
    # Ben, 26 Nov 2026: 17 years of building, so the footer counts from 2009.
    html = html.replace("Benjamin Brown · Since 2010", "Benjamin Brown · Since 2009")
    return html


HEAD_FONT_RE = re.compile(r'<link[^>]+fonts\.(?:googleapis|gstatic)\.com[^>]*>\s*', re.I)


def process_page(src_rel, out_name):
    html = open(os.path.join(SRC, src_rel), encoding="utf-8").read()
    html = apply_patches(src_rel, html)
    html = structural_edits(src_rel, html)
    base_dir = os.path.dirname(src_rel)
    # fonts: one local stylesheet instead of Google
    html, n = HEAD_FONT_RE.subn("", html)
    html = html.replace("<head>", '<head>\n<link rel="stylesheet" href="/site/fonts/fonts.css">', 1)
    # case studies: local React, no Babel, compiled scripts
    html = re.sub(r'<script src="https://unpkg\.com/react@[^"]+"[^>]*></script>', '<script src="/site/vendor/react.production.min.js"></script>', html)
    html = re.sub(r'<script src="https://unpkg\.com/react-dom@[^"]+"[^>]*></script>', '<script src="/site/vendor/react-dom.production.min.js"></script>', html)
    html = re.sub(r'<script src="https://unpkg\.com/@babel/standalone[^"]+"[^>]*></script>\s*', "", html)
    html = re.sub(r'<script type="text/babel" src="([^"]+)\.jsx"', r'<script src="\1.js"', html)
    html = re.sub(r'<template id="__bundler_thumbnail">.*?</template>\s*', "", html, flags=re.S)
    html = rewrite_html(html, base_dir)
    # The two animations laid over home-page photos are player exports that hide their control bar and dark backdrop
    # with a flag set inside the file. On Ben's iPad that flag was not always set in time (20 Nov 2026), so the page
    # asks for the clean mode in the address as well, which the player checks itself. v13/site.js clears the backdrop.
    html = re.sub(r'(<iframe[^>]*\ssrc="/site/assets/web/(?:warrantyos-phone-sell-v4|taskbox-needs-you)\.html)"', r'\1?embed"', html)
    # Embedded animations are heavy; any frame the design did not mark either way loads when it is scrolled near.
    html = re.sub(r'<iframe(?![^>]*\bloading=)', '<iframe loading="lazy"', html)
    # tokens filled in by src/lib/site.ts
    html = html.replace("</head>", "{{head}}\n</head>", 1)
    html = html.replace("</body>", "{{body_end}}\n</body>", 1)
    with open(os.path.join(PAGES_OUT, out_name + ".html"), "w", encoding="utf-8") as f:
        f.write(html)


# Scripts in the design that wrote their own styles into the page. Their CSS is lifted into a
# stylesheet (so it sits in the normal cascade) and the injecting lines are removed.
INJECTED_CSS = {"v12/bb-flow.js": "gen/flow.css", "v12/coffee.js": "gen/coffee.css"}
INJECT_RE = re.compile(r"const CSS=`(.*?)`;\s*const st=document\.createElement\('style'\);st\.textContent=CSS;document\.head\.appendChild\(st\);", re.S)
BLUE_FOCUS_RE = re.compile(r"[^{}]*\{outline:2px solid #0071E3;outline-offset:2px\}\n?")
READABLE_DIRS = ("v5/", "v6/", "v7/", "v11/", "v12/", "work/")
TO_FORMAT = []


def extract_injected_css(code, css_rel):
    m = INJECT_RE.search(code)
    if not m:
        raise SystemExit("expected injected CSS was not found for " + css_rel)
    css = BLUE_FOCUS_RE.sub("", m.group(1))  # focus styling is handled once, in v13/site.css
    out = os.path.join(PUB, css_rel)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, "w", encoding="utf-8").write("/* Lifted from the script of the same name by scripts/import-design.py. */\n" + css.strip() + "\n")
    return code[:m.start()] + code[m.end():]


def format_scripts():
    """The design's scripts arrive as long compressed lines. Formatting changes nothing but makes them readable."""
    if not TO_FORMAT:
        return
    r = subprocess.run(["npx", "--yes", "prettier@3.6.2", "--write", "--print-width", "140", "--log-level", "warn"] + TO_FORMAT,
                       capture_output=True, text=True, cwd=ROOT)
    if r.returncode != 0:
        raise SystemExit("prettier failed\n" + r.stderr[-2000:])
    print("scripts formatted:", len(TO_FORMAT))


def optimise_css(text):
    """Minify the bundle. Rule merging ("restructuring") is deliberately off: with it on, the WarrantyOS
    case study rendered differently, because the layered design files rely on the order of their rules."""
    r = subprocess.run(["npx", "--yes", "csso-cli@4.0.2", "--no-restructure"], input=text, capture_output=True, text=True, cwd=ROOT)
    if r.returncode != 0 or not r.stdout.strip():
        raise SystemExit("csso failed\n" + r.stderr[-2000:])
    return r.stdout


LINK_RE = re.compile(r'<link rel="stylesheet" href="(/site/[^"]+?)(?:\?[^"]*)?">\s*')


def absolutise_css(css, css_public_rel):
    """Make url() and @import paths in a stylesheet absolute, so it can be moved into a bundle."""
    base = os.path.dirname(css_public_rel)
    def fix(m):
        q, u = m.group(1), m.group(2).strip()
        if is_external(u) or u.startswith("/") or u.startswith("data:"):
            return m.group(0)
        path, sep, tail = u.partition("#")
        t = os.path.normpath(os.path.join(base, urllib.parse.unquote(path))).replace(os.sep, "/")
        return "url(" + q + "/site/" + urllib.parse.quote(t) + (sep + tail if tail else "") + q + ")"
    return CSSURL_RE.sub(fix, css)


def bundle_css():
    """One stylesheet per page: the page's stylesheets joined in their original order (so the cascade is
    unchanged), followed by the hand-written v13 additions. Comments are dropped; nothing else is altered."""
    out_dir = os.path.join(PUB, "css")
    os.makedirs(out_dir, exist_ok=True)
    extra = ["gen/flow.css", "gen/coffee.css", "v13/site.css", "v13/toto.css"]
    before = after = 0
    for name in sorted(os.listdir(PAGES_OUT)):
        page = os.path.join(PAGES_OUT, name)
        html = open(page, encoding="utf-8").read()
        hrefs = [h[len("/site/"):] for h in LINK_RE.findall(html)]
        if not hrefs:
            continue
        parts = []
        order = hrefs + extra
        # The article stylesheet is the most specific layer for journal articles: it must come after v13/site.css,
        # whose older article rules (figcaption spacing etc.) would otherwise win.
        order = [h for h in order if h != "v13/article.css"] + [h for h in order if h == "v13/article.css"]
        for h in order:
            rel_path = urllib.parse.unquote(h)
            css = open(os.path.join(PUB, rel_path), encoding="utf-8").read()
            if css.lstrip().startswith("@charset"):
                css = css[css.index(";") + 1:]
            css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
            # A stylesheet that only pulls in files the page already links: the imports are redundant here.
            for imp in re.findall(r'@import\s+"([^"]+)";', css):
                target = os.path.normpath(os.path.join(os.path.dirname(rel_path), imp)).replace(os.sep, "/")
                if target not in [urllib.parse.unquote(x) for x in hrefs]:
                    raise SystemExit("%s imports %s, which the page does not link" % (rel_path, target))
            css = re.sub(r'@import\s+"[^"]+";\s*', "", css)
            parts.append("/* " + rel_path + " */\n" + absolutise_css(css, rel_path).strip())
        text = "\n".join(parts) + "\n"
        if "@import" in text:
            raise SystemExit("bundle for %s contains @import, which must come first in a stylesheet" % name)
        # The design's blue focus rings: invisible for mouse and touch, and drawn in the text colour while the
        # keyboard is in use (v13/site.css sets --focus-ring on html.kbd).
        text = text.replace("#0071E3", "var(--focus-ring,transparent)")
        before += len(text)
        if OPTIMISE_CSS:
            text = optimise_css(text)
        after += len(text)
        digest = hashlib.sha1(text.encode()).hexdigest()[:10]
        fn = "%s.%s.css" % (name[:-5], digest)
        open(os.path.join(out_dir, fn), "w", encoding="utf-8").write(text)
        first = True
        def repl(m):
            nonlocal first
            if first:
                first = False
                return '<link rel="stylesheet" href="/site/css/%s">\n' % fn
            return ""
        open(page, "w", encoding="utf-8").write(LINK_RE.sub(repl, html))
    print("css bundles: %d, %d KB -> %d KB" % (len(os.listdir(out_dir)), before // 1024, after // 1024))


# Case studies drawn by React in the browser. Their full markup is also written into the page, so search
# engines, AI crawlers and anything else that does not run scripts can read them.
PRERENDER = {"work-warrantyos": "wx-root", "work-govscape": "gx-root", "work-wilbolaw": "wx-root"}


def prerender_case_studies():
    """Open each React case study in headless Chrome (served from the files just written, no network),
    take the markup React produced and place it inside the page's root element. A one-line script after
    the root empties it again before the first paint, so visitors with scripts see exactly what they did
    before (React draws into an empty root; the root keeps a screen of height meanwhile so the footer does not jump), while readers without scripts get the whole case study."""
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        raise SystemExit("prerender needs Playwright for Python (pip install playwright). Set PRERENDER=0 to skip.")
    import mimetypes
    origin = "http://prerender.invalid"
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome")
        for name, root_id in PRERENDER.items():
            path = os.path.join(PAGES_OUT, name + ".html")
            html = open(path, encoding="utf-8").read()
            empty = re.search(r'<main([^>]*)id="%s"([^>]*)></main>' % root_id, html)
            if not empty:
                raise SystemExit("prerender: empty root #%s not found in %s" % (root_id, name))
            doc = re.sub(r"\{\{[a-z_.]+\}\}", "", html)

            def serve(route, request, doc=doc):
                url = urllib.parse.urlparse(route.request.url)
                if url.path == "/":
                    return route.fulfill(status=200, content_type="text/html; charset=utf-8", body=doc)
                if url.path.startswith("/site/"):
                    f = os.path.join(ROOT, "public", urllib.parse.unquote(url.path).lstrip("/"))
                    if os.path.isfile(f):
                        return route.fulfill(status=200, content_type=mimetypes.guess_type(f)[0] or "application/octet-stream", body=open(f, "rb").read())
                return route.fulfill(status=404, body="")

            page = browser.new_page(viewport={"width": 1440, "height": 900})
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.route("**/*", serve)
            page.goto(origin + "/", wait_until="load")
            page.wait_for_function("document.getElementById('%s').children.length > 0" % root_id, timeout=20000)
            page.wait_for_timeout(1200)
            inner = page.evaluate("document.getElementById('%s').innerHTML" % root_id)
            page.close()
            if errors:
                raise SystemExit("prerender: %s raised %s" % (name, errors[0][:200]))
            words = len(re.sub(r"<[^>]+>", " ", inner).split())
            if words < 300:
                raise SystemExit("prerender: %s produced only %d words" % (name, words))
            inner = inner.replace(origin, "")
            # Embedded films are not started from the static copy (it is emptied before paint); React loads them.
            inner = re.sub(r"(<iframe\b[^>]*?)\ssrc=", r"\1 data-src=", inner)
            # The static copy stays on screen until React has drawn the page (React replaces it in one step), so a
            # phone shows the case study at once instead of a blank screen while about 1 MB of script loads and runs.
            # Revealed blocks are shown as they were in the copy; React's own observers take over once it has drawn.
            filled = '<main%sid="%s"%s data-prerendered>' % (empty.group(1), root_id, empty.group(2)) + inner + "</main>"
            rest = html[empty.end():]
            # The React scripts no longer hold up the first paint: they run after the page has been read, in order.
            rest = re.sub(r'<script src="(/site/(?:vendor/react|_ds/|work/)[^"]+)"></script>', r'<script src="\1" defer></script>', rest)
            open(path, "w", encoding="utf-8").write(html[:empty.start()] + filled + rest)
            print("prerendered %s: %d words" % (name, words))
        browser.close()


# Phone-sized copies of the large photographs. A 2200px photo is right for a big desktop screen and far more than
# a phone needs; each one gets a 1300px copy and the pages offer both, so the browser takes the smaller on phones.
SMALL_W = 1300


def responsive_images():
    sizes = {}  # public path -> (full width, small path)
    assets = os.path.join(PUB, "assets")
    for d, _, fs in os.walk(assets):
        for f in fs:
            if not f.lower().endswith(".jpg") or f.endswith("-%d.jpg" % SMALL_W):
                continue
            full = os.path.join(d, f)
            try:
                w = int(re.search(r"pixelWidth: (\d+)", run(["sips", "-g", "pixelWidth", full]).stdout).group(1))
            except Exception:
                continue
            if w < 1700 or os.path.getsize(full) < 150_000:
                continue
            small = full[:-4] + "-%d.jpg" % SMALL_W
            run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "76", "--resampleWidth", str(SMALL_W), full, "--out", small])
            if os.path.getsize(small) < os.path.getsize(full) * 0.75:
                pub = "/site/" + os.path.relpath(full, PUB).replace(os.sep, "/")
                sizes[pub] = (w, pub[:-4] + "-%d.jpg" % SMALL_W)
            else:
                os.remove(small)

    def srcset(pub):
        w, small = sizes[pub]
        return "%s %dw, %s %dw" % (small, SMALL_W, pub, w)

    n = 0
    for name in os.listdir(PAGES_OUT):
        path = os.path.join(PAGES_OUT, name)
        html = open(path, encoding="utf-8").read()

        def tag(m):
            nonlocal n
            t = m.group(0)
            src = re.search(r'\ssrc="([^"]+)"', t)
            if "srcset=" in t or not src or src.group(1) not in sizes:
                return t
            n += 1
            return t.replace(src.group(0), '%s srcset="%s"' % (src.group(0), srcset(src.group(1))), 1)

        out = re.sub(r"<img\b[^>]*>", tag, html)
        if out != html:
            open(path, "w", encoding="utf-8").write(out)
    # The React case studies draw their own pictures, often from lists of data, so the pair is offered there by a
    # small wrapper around React.createElement placed at the top of each case-study script: any <img> whose src has
    # a phone-sized copy gets the matching srcSet.
    work = os.path.join(PUB, "work")
    for name in sorted(os.listdir(work)):
        path = os.path.join(work, name)
        if not name.endswith(".js"):
            continue
        code = open(path, encoding="utf-8").read()
        used = {k: srcset(k) for k in sizes if '"%s"' % k in code}
        if not used or "createRoot" not in code:
            continue
        n += len(used)
        shim = ("(function(){var M=%s,R=window.React;if(!R||R.__small)return;R.__small=1;var ce=R.createElement;"
                "R.createElement=function(t,p){if(t===\"img\"&&p&&M[p.src]&&!p.srcSet){p=Object.assign({},p,{srcSet:M[p.src]})}"
                "var a=[t,p];for(var i=2;i<arguments.length;i++)a.push(arguments[i]);return ce.apply(R,a)}})();\n" % json.dumps(used))
        open(path, "w", encoding="utf-8").write(shim + code)
    print("phone-sized photos: %d made, offered in %d places" % (len(sizes), n))


def main():
    if os.path.isdir(PAGES_OUT):
        shutil.rmtree(PAGES_OUT)
    os.makedirs(PAGES_OUT)
    keep = {"v13", "fonts", "vendor"}  # hand-written or downloaded once; everything else is regenerated
    if os.path.isdir(PUB):
        for name in os.listdir(PUB):
            if name not in keep:
                p = os.path.join(PUB, name)
                shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
    os.makedirs(PUB, exist_ok=True)
    build_fonts()
    build_vendor()

    files = []
    for d, dirs, fs in os.walk(SRC):
        for f in fs:
            r = rel(os.path.join(d, f))
            if f == ".DS_Store" or r in SKIP_FILES or (SKIP_DIRS and r.startswith(SKIP_DIRS)) or r.startswith("__MACOSX"):
                continue
            files.append(r)

    # 1. images first, so renames are known before anything that refers to them is rewritten
    for r in files:
        if r.lower().endswith((".png", ".jpg", ".jpeg")):
            final = optimise_image(os.path.join(SRC, r), r)
            if final != r:
                RENAMED[r] = final
    # 2. everything else
    for r in files:
        low = r.lower()
        src = os.path.join(SRC, r)
        if low.endswith((".png", ".jpg", ".jpeg")):
            continue
        if r in PAGES:
            if PAGES[r][0]:
                process_page(r, PAGES[r][0])
            continue
        dst = os.path.join(PUB, r)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        if low.endswith(".jsx"):
            compile_jsx(src, r)
        elif low.endswith(".js"):
            code = apply_patches(r, open(src, encoding="utf-8").read())
            if not r.startswith("_ds/") and not r.startswith("assets/"):
                code = rewrite_script(code, os.path.dirname(r))
            if r in INJECTED_CSS:
                code = extract_injected_css(code, INJECTED_CSS[r])
            open(dst, "w", encoding="utf-8").write(code)
            if r.startswith(READABLE_DIRS):
                TO_FORMAT.append(dst)
        elif low.endswith(".css"):
            css = apply_patches(r, open(src, encoding="utf-8").read())
            css = re.sub(r"@import url\([^)]*fonts\.googleapis\.com[^)]*\);?\s*", "", css)
            # renamed images referenced from stylesheets
            def cssurl(m, base=os.path.dirname(r)):
                u = m.group(2)
                if is_external(u) or u.startswith("/") or u.startswith("data:"):
                    return m.group(0)
                t = os.path.normpath(os.path.join(base, urllib.parse.unquote(u.split("#")[0].split("?")[0]))).replace(os.sep, "/")
                return "url(" + m.group(1) + rewrite_url(u, base) + m.group(1) + ")" if t in RENAMED else m.group(0)
            css = CSSURL_RE.sub(cssurl, css)
            open(dst, "w", encoding="utf-8").write(css)
        elif low.endswith(".html"):
            # embedded films and sub-pages loaded in iframes: self-contained, copied as they are (text fixes
            # from design-patches.json still apply, e.g. a frame's background)
            if any(p["file"] == r for p in PATCHES):
                open(dst, "w", encoding="utf-8").write(apply_patches(r, open(src, encoding="utf-8").read()))
            else:
                shutil.copyfile(src, dst)
        else:
            shutil.copyfile(src, dst)

    format_scripts()
    responsive_images()
    bundle_css()
    if os.environ.get("PRERENDER", "1") != "0":
        prerender_case_studies()
    total = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(PUB) for f in fs)
    print("pages:", sorted(os.listdir(PAGES_OUT)))
    print("renamed images:", len(RENAMED))
    print("public/site size: %.1f MB" % (total / 1e6))


if __name__ == "__main__":
    main()

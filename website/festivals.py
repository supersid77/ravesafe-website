"""Festival access directory: renders {{ festivals }} from data/festivals.json.

Each festival gets a card with its info year, summary, official links and dates.
No scores or rankings. Missing information is never shown as "unavailable".
"""
import json, re, html
from pathlib import Path

DATA = Path(__file__).parent / "data" / "festivals.json"
SHORTCODE = re.compile(r"\{\{\s*festivals\s*\}\}")
GROUPS = {
    "2027": ("2027 info found", "fest__badge--2027"),
    "2026": ("2026 info only", "fest__badge--2026"),
    "earlier": ("Earlier info", "fest__badge--earlier"),
}
REPORT = "mailto:miss.k@ravesafecommunity.com?subject="


def load():
    data = json.loads(DATA.read_text())["festivals"]
    seen = set()
    for f in data:
        for k in ("name", "slug", "group", "status", "summary", "checked", "updated", "links"):
            if k not in f:
                raise SystemExit(f"Festival '{f.get('name', '?')}' is missing '{k}' in data/festivals.json")
        if f["group"] not in GROUPS:
            raise SystemExit(f"Festival '{f['name']}' has an unknown group '{f['group']}'")
        if f["slug"] in seen:
            raise SystemExit(f"Two festivals share the slug '{f['slug']}'")
        seen.add(f["slug"])
    return sorted(data, key=lambda f: f["name"].lower())


def card(f):
    e = html.escape
    label, cls = GROUPS[f["group"]]
    status = f["status"].rstrip(".") + "."
    if f.get("update"):
        status += " " + f["update"].rstrip(".") + "."
    if f["links"]:
        links = "".join(
            f'<a class="btn btn--ghost" href="{e(u)}" rel="noopener">Official access info'
            f'{"" if i == 0 else f" ({i + 1})"}<span class="visually-hidden">, {e(f["name"])}</span></a>'
            for i, u in enumerate(f["links"]))
    else:
        links = '<p class="note">Official link to follow. Search the festival\'s own website for its access page.</p>'
    search = " ".join([f["name"], f["summary"], f["status"], label]).lower()
    subject = e(f"Outdated festival access info: {f['name']}").replace(" ", "%20")
    return f"""<article class="fest" id="fest-{e(f['slug'])}" data-fest data-group="{e(f['group'])}" data-search="{e(search)}" aria-labelledby="fest-{e(f['slug'])}-name">
  <div class="fest__top">
    <h3 id="fest-{e(f['slug'])}-name">{e(f['name'])}</h3>
    <p class="fest__badge {cls}">{label}</p>
  </div>
  <p class="fest__status">{e(status)}</p>
  <p>{e(f['summary'])}</p>
  <dl class="fest__dates">
    <div><dt>Last checked</dt><dd>{e(f['checked'].capitalize() if f['checked'] == 'pending' else f['checked'])}</dd></div>
    <div><dt>Last updated</dt><dd>{e(f['updated'])}</dd></div>
  </dl>
  <div class="fest__links">{links}</div>
  <p class="fest__report"><a href="{REPORT}{subject}">Report outdated info for {e(f['name'])}</a></p>
</article>"""


def renderer():
    data = load()
    options = "".join(f'<option value="{html.escape(f["slug"])}">{html.escape(f["name"])}</option>' for f in data)
    counts = {g: sum(1 for f in data if f["group"] == g) for g in GROUPS}
    controls = f"""<form class="fest-find" role="search" aria-label="Find a festival" data-fest-find hidden>
  <div class="field">
    <label for="fest-q">Search festivals or facilities</label>
    <input id="fest-q" type="search" autocomplete="off" placeholder="Try a name, or Changing Places, sensory, camping">
  </div>
  <div class="field">
    <label for="fest-pick">Or pick a festival</label>
    <select id="fest-pick"><option value="">All festivals, A to Z</option>{options}</select>
  </div>
  <div class="field">
    <label for="fest-year">Info year</label>
    <select id="fest-year">
      <option value="">Any</option>
      <option value="2027">2027 info found ({counts['2027']})</option>
      <option value="2026">2026 info only ({counts['2026']})</option>
      <option value="earlier">Earlier info ({counts['earlier']})</option>
    </select>
  </div>
  <button class="btn btn--ghost" type="reset">Clear</button>
</form>
<p class="fest-count" id="fest-count" aria-live="polite">Showing all {len(data)} festivals</p>
<p class="note" id="fest-none" hidden>No festivals match that. Try a different word, or clear the search. A festival not being listed doesn't mean it has no access provision.</p>"""
    cards = "\n".join(card(f) for f in data)
    block = f'{controls}\n<div class="fest-list">\n{cards}\n</div>'
    return (lambda m: block), len(data)

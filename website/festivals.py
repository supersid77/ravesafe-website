"""Festival accessibility directory: renders {{ festivals }} from data/festivals.json.

Each festival gets a card with its info year, summary, official links and dates.
No scores or rankings. Missing information is never shown as "unavailable".
"""
import json, re, html, datetime
from pathlib import Path

DATA = Path(__file__).parent / "data" / "festivals.json"
SHORTCODE = re.compile(r"\{\{\s*festivals\s*\}\}")
LISTINGS = re.compile(r"\{\{\s*festival_listings\s*\}\}")
GROUPS = {
    "2027": ("2027 info found", "fest__badge--2027"),
    "2026": ("2026 info only", "fest__badge--2026"),
    "earlier": ("Earlier info", "fest__badge--earlier"),
}
REPORT = "mailto:miss.k@ravesafecommunity.com?subject="
DATE_LABELS = {
    "official": "Confirmed by the organiser",
    "listed": "From festival listings, not yet confirmed by the organiser",
    "partial": "Some dates only",
    "tbc": "Not confirmed yet",
    "conflicting": "Sources disagree, check with the festival",
    "cancelled": "Reported cancelled",
}
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]


def months_of(f):
    """Month numbers a festival runs in, for the month filter. Empty if dates aren't known."""
    if not f.get("start"):
        return []
    a, b = int(f["start"][5:7]), int(f["end"][5:7])
    return list(range(a, b + 1))


def ticket_button(f, cls="btn btn--lime", quiet=False):
    """Get tickets button. Affiliate links carry an Ad tag and rel=sponsored. Nothing for cancelled festivals."""
    if f.get("date_status") == "cancelled":
        return ""
    e = html.escape
    if not f.get("tickets"):
        return "" if quiet else '<p class="note">Ticket link to follow.</p>'
    ad = f.get("affiliate") is True
    rel = "sponsored noopener" if ad else "noopener"
    tag = '<span class="tix__ad">Ad</span>' if ad else ""
    return (f'<a class="{cls} tix" href="{e(f["tickets"])}" target="_blank" rel="{rel}">Get tickets{tag}'
            f'<span class="visually-hidden">, {e(f["name"])}{", affiliate link" if ad else ""} (opens in a new tab)</span></a>')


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
            f'<a class="btn {"btn--lime" if i == 0 else "btn--ghost"}" href="{e(u)}" rel="noopener">Official access info'
            f'{"" if i == 0 else f" ({i + 1})"}<span class="visually-hidden">, {e(f["name"])}</span></a>'
            for i, u in enumerate(f["links"]))
    else:
        links = '<p class="note">Official link to follow. Search the festival\'s own website for its access page.</p>'
    cancelled = f.get("date_status") == "cancelled"
    when = ""
    if f.get("dates"):
        src = (f' <a href="{e(f["date_source"])}" rel="noopener">Source<span class="visually-hidden">, {e(f["name"])}</span></a>'
               if f.get("date_source") else "")
        note = f'<p class="fest__note">{e(f["date_note"])}</p>' if f.get("date_note") else ""
        when = (f'<div class="fest__when{" fest__when--cancelled" if cancelled else ""}"><p><strong>2027 dates: {e(f["dates"])}</strong></p>'
                f'<p class="fest__datestatus">{e(DATE_LABELS[f["date_status"]])}.{src}</p>{note}</div>')
    search = " ".join([f["name"], f["summary"], f["status"], label, f.get("dates", ""), f.get("date_note", "")]).lower()
    if cancelled:
        label, cls = "Cancelled for 2027", "fest__badge--cancelled"
    subject = e(f"Outdated festival accessibility info: {f['name']}").replace(" ", "%20")
    return f"""<article class="fest" id="fest-{e(f['slug'])}" data-fest data-group="{e(f['group'])}" data-months="{"cancelled" if cancelled else " ".join(str(m) for m in months_of(f))}" data-start="{e(f.get('start') or '9999')}" data-search="{e(search)}" aria-labelledby="fest-{e(f['slug'])}-name">
  <div class="fest__top">
    <h3 id="fest-{e(f['slug'])}-name">{e(f['name'])}</h3>
    <p class="fest__badge {cls}">{label}</p>
  </div>
  {when}
  <p class="fest__status">{e(status)}</p>
  <p>{e(f['summary'])}</p>
  <dl class="fest__dates">
    <div><dt>Last checked</dt><dd>{e(f['checked'].capitalize() if f['checked'] == 'pending' else f['checked'])}</dd></div>
    <div><dt>Last updated</dt><dd>{e(f['updated'])}</dd></div>
  </dl>
  <div class="fest__links">{links}{ticket_button(f, "btn btn--ghost" if f["links"] else "btn btn--lime", quiet=True)}</div>
  <p class="fest__report"><a href="{REPORT}{subject}">Report outdated info for {e(f['name'])}</a></p>
</article>"""


def renderer():
    """Access directory: festivals grouped into collapsible months by start date, then dates to be
    announced, then cancelled. Search, pick, info year and month filters open the matching months."""
    data = load()
    options = "".join(f'<option value="{html.escape(f["slug"])}">{html.escape(f["name"])}</option>' for f in data)
    counts = {g: sum(1 for f in data if f["group"] == g) for g in GROUPS}
    cancelled = [f for f in data if f.get("date_status") == "cancelled"]
    dated = sorted((f for f in data if f.get("start") and f not in cancelled), key=lambda f: (f["start"], f["name"].lower()))
    tbc = [f for f in data if not f.get("start") and f not in cancelled]
    groups = []
    for f in dated:
        m = f["start"][:7]
        if not groups or groups[-1][0] != m:
            groups.append((m, f'{MONTHS[int(m[5:]) - 1]} {m[:4]}', []))
        groups[-1][2].append(f)
    if tbc:
        groups.append(("tbc", "Dates to be announced", tbc))
    if cancelled:
        groups.append(("cancelled", "Cancelled", cancelled))
    month_opts = "".join(
        f'<label class="mpick__opt"><input type="checkbox" name="fest-month" value="{k}"> <span>{l}</span></label>'
        for k, l, _ in groups)
    controls = f"""<form class="fest-find" role="search" aria-label="Find a festival" data-fest-find hidden>
  <div class="field">
    <label for="fest-q">Search festivals or facilities</label>
    <input id="fest-q" type="search" autocomplete="off" placeholder="Try Changing Places, sensory, camping">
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
  <div class="field">
    <span class="field__label" id="fest-month-label">Months</span>
    <details class="mpick" data-mpick>
      <summary aria-labelledby="fest-month-label fest-month-sum"><span id="fest-month-sum">Any month</span></summary>
      <fieldset class="mpick__list">
        <legend class="visually-hidden">Pick one or more months</legend>
        {month_opts}
      </fieldset>
    </details>
  </div>
  <button class="btn btn--ctl" type="reset">Clear</button>
</form>
<div class="tix-bar"><p class="fest-count" id="fest-count" aria-live="polite">{len(data)} festivals. Open a month to see them.</p>
<button class="btn btn--ctl tix-toggle" type="button" data-fest-all hidden>Open all months</button></div>
<p class="note" id="fest-none" hidden>No festivals match that. Try a different word, or clear the search. A festival not being listed doesn't mean it has no access provision.</p>"""
    out = [controls, '<div class="tix-months">']
    for key, label, fs in groups:
        n = len(fs)
        out.append(f'<details class="tix-month" id="fest-m-{key}" data-fest-month>'
                   f'<summary><span class="tix-month__title">{label}</span>'
                   f'<span class="tix-month__count" data-fest-mcount>{n} festival{"" if n == 1 else "s"}</span></summary>'
                   f'<div class="fest-list">')
        out.extend(card(f) for f in fs)
        out.append("</div></details>")
    out.append("</div>")
    block = "\n".join(out)
    return (lambda m: block), len(data)


# ---------- Festivals page (/festivals/): date order, small cards, Get tickets ----------
SHORT_DATE = {"official": "Confirmed by the organiser", "listed": "Not yet confirmed by the organiser",
              "partial": "Some dates only", "conflicting": "Sources disagree, check with the festival"}


def length(f):
    """'3 days' for a normal weekend. Blank for one-off series spread over weeks."""
    if not f.get("start") or f.get("date_status") == "partial":
        return ""
    a = datetime.date.fromisoformat(f["start"]); b = datetime.date.fromisoformat(f["end"])
    n = (b - a).days + 1
    if n > 6:
        return ""
    return "1 day" if n == 1 else f"{n} days"


def small_card(f):
    e = html.escape
    bits = [f'<strong>{e(f["dates"])}</strong>' if f.get("start") else '<strong>Dates to be announced</strong>']
    if length(f):
        bits.append(e(length(f)))
    where = f'<p class="tix-card__where">{e(f["where"])}</p>' if f.get("where") else ""
    status = f'<p class="tix-card__status">{e(SHORT_DATE[f["date_status"]])}</p>' if f.get("date_status") in SHORT_DATE else ""
    search = " ".join([f["name"], f.get("where", ""), f.get("dates", "")]).lower()
    return f"""<article class="tix-card" id="tix-{e(f['slug'])}" data-tix data-search="{e(search)}" aria-labelledby="tix-{e(f['slug'])}-name">
  <h4 id="tix-{e(f['slug'])}-name">{e(f['name'])}</h4>
  {where}
  <p class="tix-card__when">{" · ".join(bits)}</p>
  {status}
  <div class="tix-card__actions">{ticket_button(f)}<a class="btn {"btn--ghost" if f.get("tickets") else "btn--lime"}" href="/festival-accessibility/#fest-{e(f['slug'])}">Access info<span class="visually-hidden">, {e(f['name'])}</span></a></div>
</article>"""


def listings_renderer(today=None):
    """Upcoming festivals by month, soonest first. Finished and cancelled ones drop off, no-date ones go last."""
    today = today or datetime.date.today()
    data = load()
    dated = sorted((f for f in data if f.get("start") and f.get("date_status") != "cancelled"
                    and datetime.date.fromisoformat(f["end"]) >= today),
                   key=lambda f: (f["start"], f["name"].lower()))
    tbc = [f for f in data if not f.get("start") and f.get("date_status") != "cancelled"]
    groups = []
    for f in dated:
        m = f["start"][:7]
        if not groups or groups[-1][0] != m:
            groups.append((m, f'{MONTHS[int(m[5:]) - 1]} {m[:4]}', []))
        groups[-1][2].append(f)
    if tbc:
        groups.append(("tbc", "Dates to be announced", tbc))
    out = []
    for key, label, fs in groups:
        n = len(fs)
        out.append(f'<details class="tix-month" id="tix-m-{key}" data-tix-month>'
                   f'<summary><span class="tix-month__title">{label}</span>'
                   f'<span class="tix-month__count" data-tix-count>{n} festival{"" if n == 1 else "s"}</span></summary>'
                   f'<div class="tix-list">')
        out.extend(small_card(f) for f in fs)
        out.append("</div></details>")
    everyone = sorted(dated + tbc, key=lambda f: f["name"].lower())
    opts = "".join(f'<option value="{html.escape(f["slug"])}">{html.escape(f["name"])}</option>' for f in everyone)
    month_opts = "".join(
        f'<label class="mpick__opt"><input type="checkbox" name="tix-month" value="{k}"> <span>{l}</span></label>'
        for k, l, _ in groups)
    controls = f"""<form class="fest-find" role="search" aria-label="Find a festival" data-tix-find hidden>
  <div class="field">
    <label for="tix-q">Search festivals or places</label>
    <input id="tix-q" type="search" autocomplete="off" placeholder="Name or place, like Leeds">
  </div>
  <div class="field">
    <label for="tix-pick">Or pick a festival</label>
    <select id="tix-pick"><option value="">All festivals, A to Z</option>{opts}</select>
  </div>
  <div class="field">
    <span class="field__label" id="tix-month-label">Months</span>
    <details class="mpick" data-mpick>
      <summary aria-labelledby="tix-month-label tix-month-sum"><span id="tix-month-sum">Any month</span></summary>
      <fieldset class="mpick__list">
        <legend class="visually-hidden">Pick one or more months</legend>
        {month_opts}
      </fieldset>
    </details>
  </div>
  <button class="btn btn--ctl" type="reset">Clear</button>
</form>
<div class="tix-bar"><p class="fest-count" id="tix-total" aria-live="polite">{len(dated) + len(tbc)} festivals. Open a month to see them.</p>
<button class="btn btn--ctl tix-toggle" type="button" data-tix-all hidden>Open all months</button></div>
<p class="note" id="tix-none" hidden>No festivals match that. Try a different word, or clear the search.</p>"""
    out.insert(0, controls + '\n<div class="tix-months">')
    out.append("</div>")
    block = "\n".join(out)
    return (lambda m: block), len(dated) + len(tbc)

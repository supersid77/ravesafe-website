# RaveSafe Community website

The new ravesafecommunity.com, rebuilt off WordPress.

## What's where
- `src/pages/` one file per page. Edit the words here.
- `src/layout.html` the header, menu and footer shared by every page.
- `src/styles.css` the one style file. Colours and fonts are at the top.
- `data/images.json` every photo's name and alt text.
- `images-original/` drop full-size photos here, named to match images.json.
- `host/` security headers and redirects for the web host.
- `dist/` the finished site the build makes. Don't edit this by hand.

## Build it
Needs Python 3 and Pillow (`pip install pillow`).

    python build.py

The finished site lands in `dist/`. Photos are shrunk to WebP automatically. Any photo without an original yet shows a labelled placeholder, and the build lists what's still missing.

## Adding a photo
1. Add a line to `data/images.json` with a plain name and alt text.
2. Save the full-size original in `images-original/` with that name.
3. Use it on a page with `{{ photo "the-name" "card" }}` (sizes: hero, wide, card, small).
4. If a crop cuts off the important bit, add `"position": "center 20%"` to that photo in images.json. Lower numbers show more of the top.

## Test site

When the site builds on the netlify.app address (or on your own computer), it tells search engines not to list it. Once the real domain is live, that switches off by itself.

## Heads Up

Everything lives in two files in `data/`. The logic is in `headsup.py`.

**Adding a reviewed entry (`data/headsup.json`)**

1. Copy `_template` into the `entries` list and fill it in. Keep `"status": "draft"` while you work on it. Drafts never show on the site.
2. Once a named person has approved it, set `"status": "approved"` and fill in `approved_by` and `approved_at`.
3. Commit to GitHub. Netlify rebuilds and it goes live in a couple of minutes. The newest three also show on the homepage.
4. To take one down, set `"status": "retired"` and add a `retired_reason`. It moves to the archive with its history.

The build stops, and nothing changes on the live site, if an approved or retired entry is missing anything mandatory (source link, testing organisation, location, why we've classified it, approver and so on). The message says what's missing.

Categories are `alert`, `heads-up` and `one-to-watch`. Monitor items are internal and never go in this file.

**Automatic headlines (`data/source-feeds.json`)**

Each source has `"enabled": false` until the SOP wording is approved and that service has agreed. Set it to `"preview"` to show it on the netlify.app test site only (for showing a service the page before they agree), or `true` to show its latest headlines everywhere under "Latest from testing services", labelled as not yet reviewed. Only the headline, date, name and link are shown. If a feed is down, the site still builds and says so. Only headlines from the last 30 days show, and the list hides itself if it hasn't updated for 4 days.

The site rebuilds every 3 days to fetch new headlines (`.github/workflows/headsup-rebuild.yml`, using the `NETLIFY_BUILD_HOOK` secret in GitHub). Each Netlify deploy uses 15 of the free plan's 300 monthly credits, so don't make it more frequent without upgrading.

## Free resource PDFs
Put the PDFs in `downloads/` using the clean names the build lists (for example `parents-guide-ketamine.pdf`). Old WordPress PDF links redirect to the new names automatically.

## Forms (Contact, Volunteer, Community Stories)
Since 20 December 2026 the forms post to our own handler, not Web3Forms. See "Forms and spam protection" below. Each message is emailed to miss.k@, which forwards it to Sid and Jimmy. After sending, people land on /thank-you/.

## Logo and icons
- Header logo: `images-original/ravesafe-unicorn.png` (the unicorn) next to the RAVESAFE / COMMUNITY text in `src/layout.html`.
- Browser and phone icons: `src/icons/` (favicons 16 to 512px, favicon.ico, apple-touch-icon, pwa-icon-192/512, pwa-maskable-512). The build copies them to the site root and writes `site.webmanifest`.
- Clean master artwork: `brand-original/` (lime and white, stray marks removed, lime matched to #B8F532).

## Forms and spam protection (added 20 December 2026)

Contact, Volunteer and Community Stories post to our own handler, `/api/submit` (a Netlify Function in `netlify/functions/submit.mjs`), which emails each message to miss.k@ as plain text through Zoho. Nothing goes through Web3Forms any more.

Every submission is checked on the server, in this order:
1. A hidden honeypot field (`website`) that people never see.
2. A signed time token from `/api/form-token`, fetched when the page loads. It must come back at least 4 seconds and at most 6 hours later, for the same form, and works once only.
3. Every field validated and cleaned: only known fields, lengths, email and link formats, choices from the list, line breaks stripped from one-line fields.
4. Spam scoring (`netlify/lib/forms.mjs`): HTML, script and BBCode are dropped. Links and spam phrases add points. 3 to 4 points still sends, with "[Check: possible spam]" in the subject. 5 or more is dropped.
5. Rate limits: Netlify's own limit of 5 sends per visitor per 3 minutes, plus 10 per visitor per day, and exact repeats within 24 hours aren't sent twice.

Bots get a normal "sent" reply when they're dropped, so they learn nothing. People only see messages for things they can fix.
Rate limits and repeats are tracked in Netlify Blobs (store `form-guard`) using one-way hashes only, deleted within 48 hours.

Needs two environment variables in Netlify (Site configuration > Environment variables): `FORM_SECRET` (a long random string) and `SMTP_PASSWORD` (a Zoho app password for miss.k@, called "Netlify forms" in Zoho). Both added by Sid on 20 December 2026, for Production and Deploy Previews. Optional: `SMTP_USER`, `SMTP_HOST`, `SMTP_PORT`, `FORM_TO`.
Tests: run the checks locally with plain Node against `netlify/lib/submit-core.mjs` (see the test cases listed in the pull request that added this).

## Short links and visitor counting (added 29 December 2026)

Visits are counted by GoatCounter (ravesafecommunity.goatcounter.com), live site only. No cookies, nothing personal.

Short links for social media live in `host/_redirects`. Each one sends people to a page with a GoatCounter tag added, so the dashboard shows where they came from (Campaigns and referrers):

| Short link | Goes to | Used for |
|---|---|---|
| /ig | homepage, instagram / bio | Instagram bio |
| /igs | homepage, instagram / story | Instagram story link stickers |
| /fb | homepage, facebook / bio | Facebook |
| /tiktok | homepage, tiktok / bio | TikTok bio |
| /hu | Heads Up, social / heads-up | Sharing Heads Up alerts on any platform |

To add one, copy a pair of lines (with and without the trailing slash) and change the name and tags. Tags are lower case with hyphens. Keep them as 302 so the destination can be changed later.

## Blog articles

The blog lives at /blog/. Each article is one page in src/pages, named blog-<slug>.html, with front matter giving its title, description and path (/blog/<slug>/).

To add an article:
1. Copy an existing blog page and rename it.
2. Keep the article inside `<article class="post">` so it picks up the blog styles.
3. Put photos in images-original and add their alt text to data/images.json, then use the `{{ photo "name" "size" }}` shortcode.
4. Tag links to our own pages with `?utm_source=blog&utm_campaign=<slug>`.
6. Front matter for search and sharing:
   - `title`: what shows in Google. Under 60 characters, with the words people actually search for near the start.
   - `description`: the Google snippet. Under 155 characters.
   - `headline`: the article's full headline for Google's article details.
   - `image`: the photo name used when the link is shared on social media.
   - `date`: publish date as YYYY-MM-DD. Add `updated: YYYY-MM-DD` if you change it later.
7. Keep the subheading inside the `<h1>` as `<span class="bp-kick">`, and use plain, searchable wording in the `<h2>` headings.
5. Add a card for it at the top of the list in src/pages/blog.html. The build adds the "All articles" link at the top and the "Back to all articles" button at the bottom automatically.

### Blog home page

The blog home (`/blog/`) builds itself from the articles. You never edit its list by hand. Each article's front matter decides where it appears:

- The newest article goes at the top as the featured card. Articles are ordered by `date`, then by the optional `time` (24-hour, like `time: 18:15`), so when several go up on the same day the latest one is featured. Give every new article a `time`.
- Any article with a "Beyond The Beat · Episode NN" label goes in the Beyond The Beat row, newest first.
- Every other article goes in the "More articles" list. After six, older ones sit behind "Show older articles".

The card uses the article's `headline`, `description`, `image` and the "N min read" from its byline. For a series episode, the part of the headline before the colon becomes the tile title.

### Beyond The Beat series page

`/blog/beyond-the-beat/` lists every Beyond The Beat episode, newest first, and builds itself the same way as the blog home. On each episode, the build turns "Beyond The Beat" in the label into a link to this page and adds an "All Beyond The Beat episodes" button next to "Back to all articles".


// The checks a form submission goes through, in order. Kept separate from the
// Netlify function file so it can be tested locally with a fake store and mailer.
//
// Silent drops: when something looks like a bot (honeypot filled, no valid token,
// too fast, replayed token, obvious spam, exact repeat), the sender still gets
// "ok", so bots learn nothing. Real people only ever see friendly messages for
// things they can fix: a missing field, an expired page, or sending too often.

import { FORMS, checkToken, validate, spamCheck, buildEmail, hashKey, fingerprint } from "./forms.mjs";

export const DAILY_LIMIT = 10;            // accepted submissions per IP per day, all forms together
export const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;
const KEEP_MS = 48 * 60 * 60 * 1000;      // nothing in the store is kept longer than this
const MAX_BYTES = 64 * 1024;

const ALLOWED_ORIGINS = [
  /^https:\/\/ravesafecommunity\.com$/,
  /^https:\/\/www\.ravesafecommunity\.com$/,
  /^https:\/\/(?:deploy-preview-\d+--|[a-z0-9-]+--)?ravesafecommunity\.netlify\.app$/,
  /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/,
];

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
});
const silentOk = () => json(200, { ok: true });

const NO_JS_PAGE = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Message not sent | RaveSafe Community</title></head>
<body style="font-family:system-ui,sans-serif;max-width:36rem;margin:3rem auto;padding:0 1rem;line-height:1.5">
<h1>Your message wasn't sent</h1>
<p>Our forms need JavaScript turned on, to keep spam out. Please turn it on and try again, or email us at <a href="mailto:miss.k@ravesafecommunity.com">miss.k@ravesafecommunity.com</a>.</p>
<p><a href="https://ravesafecommunity.com/">Back to RaveSafe Community</a></p></body></html>`;

function wantsHtml(req) {
  const accept = req.headers.get("accept") || "";
  return accept.includes("text/html") && !accept.includes("application/json");
}

async function safeGet(store, key) {
  try { return await store.get(key, { type: "json" }); } catch { return null; }
}
async function safeSet(store, key, value) {
  try { await store.setJSON(key, value); } catch (e) { console.log("form-guard store write failed", e?.message); }
}

async function tidy(store, now) {
  try {
    const { blobs } = await store.list();
    for (const b of blobs) {
      const v = await safeGet(store, b.key);
      if (!v || typeof v.t !== "number" || now - v.t > KEEP_MS) await store.delete(b.key);
    }
  } catch (e) { console.log("form-guard tidy failed", e?.message); }
}

// deps: { secret, store (or null), sendMail(async {subject, text, replyTo}), now(), ip, log }
export async function handleSubmit(req, deps) {
  const now = deps.now ? deps.now() : Date.now();
  const log = deps.log || ((...a) => console.log(...a));

  if (req.method !== "POST") return json(405, { ok: false, message: "Use the form on the website." });
  if (!deps.secret) { log("form: FORM_SECRET is not set"); return json(503, { ok: false, message: "Our form is having a moment. Please email miss.k@ravesafecommunity.com instead." }); }

  const origin = req.headers.get("origin");
  if (origin && !ALLOWED_ORIGINS.some((re) => re.test(origin))) return json(403, { ok: false, message: "Not allowed." });

  const length = Number(req.headers.get("content-length") || 0);
  if (length > MAX_BYTES) return json(413, { ok: false, message: "That's too long to send. Please shorten it, or email us." });

  let data;
  try { data = await req.formData(); } catch { return json(400, { ok: false, message: "Something went wrong sending that. Please try again." }); }

  // Gather fields, keeping repeats so validation can refuse them.
  const input = {};
  let total = 0;
  for (const [k, v] of data.entries()) {
    if (typeof v !== "string") continue;        // no files are accepted
    total += v.length;
    if (k in input) input[k] = [].concat(input[k], v); else input[k] = v;
  }
  if (total > MAX_BYTES) return json(413, { ok: false, message: "That's too long to send. Please shorten it, or email us." });

  const formId = typeof input.form === "string" ? input.form : "";
  if (!FORMS[formId]) return silentOk();

  // 1. Honeypot: a hidden field people never see or fill in.
  if (typeof input.website === "string" && input.website.trim() !== "") { log(`form ${formId}: dropped, honeypot`); return silentOk(); }

  // 2. Time token.
  const tok = checkToken(deps.secret, formId, input.token, now);
  if (!tok.ok) {
    if (tok.reason === "expired") return json(400, { ok: false, code: "expired", message: "This page was open a long time. Please press send again." });
    if ((tok.reason === "missing" || tok.reason === "malformed") && wantsHtml(req)) {
      return new Response(NO_JS_PAGE, { status: 400, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
    }
    log(`form ${formId}: dropped, token ${tok.reason}`);
    return silentOk();
  }

  const store = deps.store || null;
  if (store && Math.random() < 0.04) await tidy(store, now);

  // 3. Each token works once.
  if (store) {
    const used = await safeGet(store, `n/${tok.nonce}`);
    if (used) { log(`form ${formId}: dropped, token reused`); return silentOk(); }
    await safeSet(store, `n/${tok.nonce}`, { t: now });
  }

  // 4. Check every field on the server, whatever the browser checked.
  const { values, errors } = validate(formId, input);
  if (errors.length) return json(400, { ok: false, code: "invalid", message: errors.join(" ") });

  // 5. Spam scoring.
  const spam = spamCheck(formId, values);
  if (spam.level === "drop") { log(`form ${formId}: dropped, spam (${spam.reasons.join("; ")})`); return silentOk(); }

  // 6. Daily limit per visitor (by a one-way hash of the IP address).
  const today = new Date(now).toISOString().slice(0, 10);
  const ipKey = deps.ip ? `ip/${hashKey(deps.secret, deps.ip)}` : null;
  let ipRec = null;
  if (store && ipKey) {
    ipRec = await safeGet(store, ipKey);
    if (!ipRec || ipRec.day !== today) ipRec = { day: today, count: 0, t: now };
    if (ipRec.count >= DAILY_LIMIT) {
      log(`form ${formId}: refused, daily limit`);
      return json(429, { ok: false, code: "limit", message: "You've sent a lot of messages today. Please try again tomorrow, or email miss.k@ravesafecommunity.com." });
    }
  }

  // 7. Exact repeats within a day are not sent twice (double clicks, resubmits, spam floods).
  const mainText = (values[FORMS[formId].main] || "").toLowerCase().replace(/\s+/g, " ").trim();
  const dupKey = mainText ? `d/${fingerprint(`${formId}|${mainText}`)}` : null;
  if (store && dupKey) {
    const seen = await safeGet(store, dupKey);
    if (seen && now - seen.t < DUPLICATE_WINDOW_MS) { log(`form ${formId}: not resent, duplicate`); return silentOk(); }
  }

  // 8. Send it to Miss K as plain text.
  const receivedAt = new Date(now).toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "long", timeStyle: "short" });
  const email = buildEmail(formId, values, { flagged: spam.level === "flag", reasons: spam.reasons, receivedAt });
  try {
    await deps.sendMail({ subject: email.subject, text: email.text, replyTo: values.email || null });
  } catch (e) {
    log(`form ${formId}: email failed`, e?.code || e?.message);
    return json(502, { ok: false, code: "send", message: "Sorry, that didn't send. Please try again, or email miss.k@ravesafecommunity.com." });
  }

  if (store && dupKey) await safeSet(store, dupKey, { t: now });
  if (store && ipKey) await safeSet(store, ipKey, { day: today, count: ipRec.count + 1, t: now });
  log(`form ${formId}: sent${spam.level === "flag" ? " (flagged)" : ""}`);
  return json(200, { ok: true });
}

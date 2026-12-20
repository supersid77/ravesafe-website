// Shared rules for RaveSafe's public forms: what each form may send,
// how text is cleaned, how spam is scored and how the time token works.
// Used by netlify/functions/form-token.mjs and netlify/functions/submit.mjs.
// Kept free of Netlify-only imports so it can be tested locally with plain Node.

import { createHmac, createHash, randomBytes, timingSafeEqual } from "node:crypto";

// ---------- Time token ----------
// A page asks for a token when it loads. A submission must bring it back
// signed, for the same form, at least MIN_AGE and at most MAX_AGE later.
// Bots that post straight to the endpoint, or fill a form in an instant, fail.
export const MIN_AGE_MS = 4 * 1000;
export const MAX_AGE_MS = 6 * 60 * 60 * 1000;

const b64url = (buf) => Buffer.from(buf).toString("base64url");

export function signToken(secret, form, now = Date.now()) {
  const nonce = b64url(randomBytes(12));
  const body = `v1.${form}.${now}.${nonce}`;
  const sig = b64url(createHmac("sha256", secret).update(body).digest());
  return `${now}.${nonce}.${sig}`;
}

// Returns { ok, reason, nonce, age }
export function checkToken(secret, form, token, now = Date.now()) {
  if (typeof token !== "string" || token.length > 200) return { ok: false, reason: "missing" };
  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, reason: "malformed" };
  const [issuedStr, nonce, sig] = parts;
  const issued = Number(issuedStr);
  if (!Number.isFinite(issued) || !/^[A-Za-z0-9_-]{16}$/.test(nonce)) return { ok: false, reason: "malformed" };
  const expected = createHmac("sha256", secret).update(`v1.${form}.${issued}.${nonce}`).digest();
  let given;
  try { given = Buffer.from(sig, "base64url"); } catch { return { ok: false, reason: "malformed" }; }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: "badsig" };
  const age = now - issued;
  if (age < MIN_AGE_MS) return { ok: false, reason: "tooFast", nonce, age };
  if (age > MAX_AGE_MS) return { ok: false, reason: "expired", nonce, age };
  return { ok: true, nonce, age };
}

// One-way hash for rate limiting, so raw IP addresses are never stored.
export function hashKey(secret, value) {
  return createHmac("sha256", secret).update(String(value)).digest("hex").slice(0, 32);
}
export function fingerprint(text) {
  return createHash("sha256").update(text).digest("hex").slice(0, 32);
}

// ---------- Forms ----------
// Only the fields listed here are read. Anything else a bot adds is ignored.
// kind: line (one line), text (several lines), email, url, choice, yes (a ticked box)
const STORY_TYPES = [
  "Someone stepped in", "A funny moment", "A welfare hero", "Security done right",
  "Event atmosphere", "Why we rave", "A festival or team shoutout",
  "Nominate someone for recognition", "Something else",
];

export const FORMS = {
  contact: {
    title: "contact form",
    subject: (v) => `New message from the RaveSafe contact form: ${v.topic}`,
    main: "message",
    fields: {
      name: { label: "Name", kind: "line", required: true, max: 80 },
      email: { label: "Email", kind: "email", required: true },
      topic: { label: "Topic", kind: "choice", required: true,
        options: ["General question", "Partnerships", "Volunteering", "Press and media", "Safety resources"] },
      message: { label: "Message", kind: "text", required: true, min: 5, max: 5000 },
      "privacy-consent": { label: "Privacy consent", kind: "yes", required: true },
    },
  },
  volunteer: {
    title: "volunteer form",
    subject: () => "New volunteer sign-up from the RaveSafe website",
    main: "message",
    fields: {
      "first-name": { label: "First name", kind: "line", required: true, max: 60 },
      "last-name": { label: "Last name", kind: "line", required: true, max: 60 },
      email: { label: "Email", kind: "email", required: true },
      area: { label: "Area", kind: "line", max: 80 },
      "interest-clean-up-crew": { label: "Interested in: clean-up crew", kind: "yes" },
      "interest-event-and-community": { label: "Interested in: event and community", kind: "yes" },
      "interest-content-and-education": { label: "Interested in: content and education", kind: "yes" },
      "interest-first-aid-readiness": { label: "Interested in: first aid readiness", kind: "yes" },
      "interest-partnerships-and-outreach": { label: "Interested in: partnerships and outreach", kind: "yes" },
      "interest-not-sure-yet": { label: "Interested in: not sure yet", kind: "yes" },
      message: { label: "Anything else", kind: "text", max: 3000 },
      "age-16-plus": { label: "16 or over", kind: "yes", required: true },
      "privacy-consent": { label: "Privacy consent", kind: "yes", required: true },
    },
  },
  story: {
    title: "community story form",
    subject: (v) => `New community story from the RaveSafe website: ${v["story-type"]}`,
    main: "story",
    fields: {
      "story-type": { label: "Kind of story", kind: "choice", required: true, options: STORY_TYPES },
      story: { label: "Story", kind: "text", required: true, min: 10, max: 8000 },
      anonymous: { label: "Keep name off it", kind: "choice", required: true, options: ["Yes", "No"] },
      "first-name": { label: "First name", kind: "line", max: 60 },
      event: { label: "Festival, event or team", kind: "line", max: 120 },
      "photo-link": { label: "Photo link", kind: "url", max: 500 },
      email: { label: "Email for a reply", kind: "email" },
      permission: { label: "Permission to share", kind: "yes", required: true },
      "age-16-plus": { label: "16 or over", kind: "yes", required: true },
      "privacy-consent": { label: "Privacy consent", kind: "yes", required: true },
    },
  },
};

// ---------- Cleaning ----------
// Strip control characters (keeping new lines and tabs in long text),
// normalise line endings and Unicode, and trim. Single-line fields lose
// every line break, which also stops email header injection.
export function cleanText(value, multiline) {
  if (typeof value !== "string") return "";
  let s = value.normalize("NFC").replace(/\r\n?/g, "\n");
  s = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u2028\u2029\u202A-\u202E\u2066-\u2069\uFEFF]/g, "");
  if (!multiline) s = s.replace(/[\n\t]+/g, " ").replace(/ {2,}/g, " ");
  else s = s.replace(/\n{4,}/g, "\n\n\n");
  return s.trim();
}

const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
export const isEmail = (s) => s.length <= 254 && EMAIL_RE.test(s) && !/\.\./.test(s);

export function isHttpsUrl(s) {
  if (s.length > 500) return false;
  try {
    const u = new URL(s);
    return (u.protocol === "https:" || u.protocol === "http:") && !!u.hostname && !u.username && !u.password;
  } catch { return false; }
}

// Returns { values, errors } where errors is a list of plain messages for the person.
export function validate(formId, input) {
  const form = FORMS[formId];
  const values = {};
  const errors = [];
  for (const [name, f] of Object.entries(form.fields)) {
    const raw = input[name];
    if (Array.isArray(raw)) { errors.push(`${f.label} was sent more than once.`); continue; }
    const multiline = f.kind === "text";
    let v = cleanText(raw ?? "", multiline);
    if (!v) {
      if (f.required) errors.push(f.kind === "yes" ? `Please tick "${f.label}".` : `Please fill in ${f.label.toLowerCase()}.`);
      continue;
    }
    switch (f.kind) {
      case "line":
      case "text":
        if (f.min && v.length < f.min) errors.push(`${f.label} is a bit short.`);
        if (f.max && v.length > f.max) errors.push(`${f.label} is too long (${f.max} characters at most).`);
        break;
      case "email":
        if (!isEmail(v)) errors.push("Please check the email address.");
        break;
      case "url":
        if (!isHttpsUrl(v)) errors.push(`Please check the ${f.label.toLowerCase()}. It should start with https://`);
        break;
      case "choice":
        if (!f.options.includes(v)) errors.push(`Please pick an option for ${f.label.toLowerCase()}.`);
        break;
      case "yes":
        if (v !== "Yes") errors.push(`Please tick "${f.label}".`);
        break;
    }
    values[name] = v;
  }
  return { values, errors };
}

// ---------- Spam scoring ----------
// hard: always spam, the message is dropped without telling the sender.
// score 0 to 2: normal. 3 to 4: sent with "[Check: possible spam]" in the subject.
// 5 or more: dropped. Genuine messages almost never score above 1.
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;
const BARE_DOMAIN_RE = /\b[a-z0-9-]{2,63}\.(?:com|net|org|info|biz|xyz|top|online|site|shop|ru|cn|io|co)(?:\/[^\s]*)?\b/gi;
const HTML_TAG_RE = /<\s*\/?\s*(?:a|abbr|b|base|body|br|button|center|div|em|embed|font|form|frame|h[1-6]|head|html|i|iframe|img|input|link|marquee|meta|object|p|script|span|strong|style|svg|table|td|tr|u|video)\b[^>]*>|<!--/i;
const SCRIPT_RE = /(?:javascript\s*:|vbscript\s*:|data\s*:\s*text\/html|\bon[a-z]{3,20}\s*=|<\s*script|&lt;\s*script|<\s*iframe|<\s*svg|<\s*img)/i;
const BBCODE_RE = /\[(?:url|link|img)\b/i;
const SPAM_PHRASES = [
  /\bseo\b/i, /back ?links?\b/i, /\bguest post/i, /\blink[- ]building\b/i, /\bdomain authority\b/i,
  /first page of google/i, /\brank(?:ing)? (?:higher|on google|your (?:site|website))/i,
  /\b(?:increase|boost|drive) (?:your )?(?:website )?traffic\b/i, /\bweb ?design services?\b/i,
  /\bcasino\b/i, /\bbetting\b/i, /\bcrypto(?:currency)?\b/i, /\bbitcoin\b/i, /\bforex\b/i,
  /\bviagra\b/i, /\bcialis\b/i, /\bpayday loan/i, /\bessay writing\b/i,
  /\bdear (?:sir|madam|webmaster|site owner)/i, /\bwhatsapp me\b/i, /\btelegram me\b/i,
  /\bunsubscribe\b/i, /\bclick here\b/i, /\bbuy now\b/i,
];

export function spamCheck(formId, values) {
  const form = FORMS[formId];
  const reasons = [];
  let score = 0;
  let hard = false;
  const freeText = [];
  for (const [name, f] of Object.entries(form.fields)) {
    const v = values[name];
    if (!v || f.kind === "yes" || f.kind === "choice") continue;
    if (f.kind === "url") continue;
    if (f.kind === "email") continue;
    if (HTML_TAG_RE.test(v) || SCRIPT_RE.test(v)) { hard = true; reasons.push(`html or script in ${name}`); }
    if (BBCODE_RE.test(v)) { hard = true; reasons.push(`bbcode in ${name}`); }
    const links = (v.match(URL_RE) || []).length;
    if (f.kind === "line") {
      if (links || (v.match(BARE_DOMAIN_RE) || []).length) { score += 3; reasons.push(`link in ${name}`); }
      if (/\d{4,}/.test(v) && /name/.test(name)) { score += 1; reasons.push(`numbers in ${name}`); }
    } else {
      freeText.push(v);
      if (links >= 4) { hard = true; reasons.push(`${links} links in ${name}`); }
      else if (links >= 2) { score += links; reasons.push(`${links} links in ${name}`); }
      else if (links === 1) { score += 1; reasons.push(`1 link in ${name}`); }
    }
  }
  const text = freeText.join("\n");
  let phraseHits = 0;
  for (const re of SPAM_PHRASES) if (re.test(text)) phraseHits++;
  if (phraseHits) { score += Math.min(phraseHits * 2, 6); reasons.push(`${phraseHits} spam phrase(s)`); }
  if (text && !/[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF]/.test(text)) { score += 2; reasons.push("no letters"); }
  if (/(.)\1{14,}/.test(text)) { score += 2; reasons.push("repeated characters"); }
  const level = hard || score >= 5 ? "drop" : score >= 3 ? "flag" : "ok";
  return { level, score, hard, reasons };
}

// ---------- Email ----------
// Plain text only, so nothing in a submission can run or render in an inbox.
export function buildEmail(formId, values, { flagged, reasons, receivedAt }) {
  const form = FORMS[formId];
  const lines = [];
  for (const [name, f] of Object.entries(form.fields)) {
    const v = values[name];
    if (!v) continue;
    if (f.kind === "text") lines.push(`${f.label}:\n${v}\n`);
    else lines.push(`${f.label}: ${v}`);
  }
  const subject = (flagged ? "[Check: possible spam] " : "") + form.subject(values);
  const footer = [
    "",
    "----",
    `Sent from the RaveSafe ${form.title} on ${receivedAt}.`,
    flagged ? `Spam checks flagged this one (${reasons.join(", ")}). It may still be genuine.` : "Passed the website's spam checks.",
    "Take care with any links in messages you weren't expecting.",
  ];
  return { subject: cleanText(subject, false).slice(0, 200), text: lines.join("\n") + "\n" + footer.join("\n") };
}

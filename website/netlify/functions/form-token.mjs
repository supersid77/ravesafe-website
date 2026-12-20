// GET /api/form-token?form=contact : gives the page a signed time token.
// The form must send it back, at least a few seconds later, for the message to go through.

import { FORMS, signToken } from "../lib/forms.mjs";

export default async (req) => {
  const form = new URL(req.url).searchParams.get("form") || "";
  const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  if (!FORMS[form]) return new Response(JSON.stringify({ ok: false }), { status: 400, headers });
  if (!process.env.FORM_SECRET) return new Response(JSON.stringify({ ok: false }), { status: 503, headers });
  return new Response(JSON.stringify({ ok: true, token: signToken(process.env.FORM_SECRET, form) }), { status: 200, headers });
};

export const config = {
  path: "/api/form-token",
  method: ["GET"],
  rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ["ip", "domain"] },
};

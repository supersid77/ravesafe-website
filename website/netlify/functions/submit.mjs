// POST /api/submit: checks a form submission and emails it to Miss K.
// Needs two Netlify environment variables, added by Sid:
//   FORM_SECRET    a long random string (signs tokens, scrambles IP addresses)
//   SMTP_PASSWORD  a Zoho app password for miss.k@ravesafecommunity.com
// Optional: SMTP_USER (default miss.k@ravesafecommunity.com), SMTP_HOST, SMTP_PORT, FORM_TO.

import { getStore } from "@netlify/blobs";
import nodemailer from "nodemailer";
import { handleSubmit } from "../lib/submit-core.mjs";

let transport;
function mailer() {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtppro.zoho.uk",
      port: Number(process.env.SMTP_PORT || 465),
      secure: true,
      auth: { user: process.env.SMTP_USER || "miss.k@ravesafecommunity.com", pass: process.env.SMTP_PASSWORD },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
  }
  return transport;
}

export default async (req, context) => {
  const user = process.env.SMTP_USER || "miss.k@ravesafecommunity.com";
  let store = null;
  try { store = getStore({ name: "form-guard", consistency: "strong" }); } catch (e) { console.log("form-guard store unavailable", e?.message); }
  return handleSubmit(req, {
    secret: process.env.FORM_SECRET,
    store,
    ip: context.ip,
    sendMail: async ({ subject, text, replyTo }) => {
      if (!process.env.SMTP_PASSWORD) throw new Error("SMTP_PASSWORD is not set");
      await mailer().sendMail({
        from: { name: "RaveSafe website", address: user },
        to: process.env.FORM_TO || "miss.k@ravesafecommunity.com",
        ...(replyTo ? { replyTo: { name: "", address: replyTo } } : {}),
        subject,
        text,
      });
    },
  });
};

export const config = {
  path: "/api/submit",
  method: ["POST"],
  // Netlify's own limit, per visitor: at most 5 sends in 3 minutes. Extra tries get a 429.
  rateLimit: { windowLimit: 5, windowSize: 180, aggregateBy: ["ip", "domain"] },
};

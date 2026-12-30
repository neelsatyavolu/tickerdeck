/**
 * One transactional email layout, shared by every message the app sends.
 * Mail clients ignore stylesheets and web fonts, so everything is inline, laid out
 * with tables, and uses solid colors (the site's translucent tokens flattened onto --bg).
 */

export type EmailCopy = {
  /** Product name, shown as the wordmark. */
  app: string;
  subject: string;
  heading: string;
  /** One or two plain sentences. */
  body: string;
  /** Label of the single button. */
  button: string;
  url: string;
  /** Sentence above the link written out in full. */
  linkHint: string;
  /** Small print: expiry and what to do if the reader did not ask for this. */
  footer: string;
  /** BCP 47 language tag of the copy. */
  lang?: string;
};

export type RenderedEmail = { subject: string; html: string; text: string };

const BG = "#0E0E0D";
const FG = "#F2F0EA";
const FG_2 = "#A9A8A3";
const FG_3 = "#8B8A85";
const PLANE = "#1A1A18";
const ACCENT = "#4C8DFF";

const SANS = "'Geist',ui-sans-serif,system-ui,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

function renderText(copy: EmailCopy): string {
  return [
    copy.app.toUpperCase(),
    copy.heading,
    copy.body,
    `${copy.button}: ${copy.url}`,
    copy.footer,
  ].join("\n\n");
}

function renderHtml(copy: EmailCopy): string {
  const app = escapeHtml(copy.app);
  const url = escapeHtml(copy.url);
  return `<!doctype html>
<html lang="${escapeHtml(copy.lang ?? "en")}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${escapeHtml(copy.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${BG};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${BG};">${escapeHtml(copy.body)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BG}" style="background:${BG};">
<tr><td align="center" style="padding:48px 24px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;text-align:left;font-family:${SANS};">
<tr><td style="padding-bottom:24px;font-size:17px;line-height:24px;font-weight:600;letter-spacing:-0.02em;color:${FG};">${app}</td></tr>
<tr><td bgcolor="${PLANE}" style="background:${PLANE};border-radius:16px;padding:28px;">
<div style="font-size:26px;line-height:32px;font-weight:600;letter-spacing:-0.02em;color:${FG};">${escapeHtml(copy.heading)}</div>
<div style="padding-top:12px;font-size:16px;line-height:26px;color:${FG};">${escapeHtml(copy.body)}</div>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:24px;"><tr><td bgcolor="${FG}" style="background:${FG};border-radius:8px;"><a href="${url}" style="display:inline-block;padding:11px 16px;font-family:${SANS};font-size:15px;line-height:18px;font-weight:500;color:${BG};text-decoration:none;">${escapeHtml(copy.button)}</a></td></tr></table>
<div style="padding-top:24px;font-size:14px;line-height:20px;color:${FG_2};">${escapeHtml(copy.linkHint)}</div>
<div style="padding-top:4px;font-size:14px;line-height:20px;word-break:break-all;"><a href="${url}" style="color:${ACCENT};text-decoration:underline;">${url}</a></div>
</td></tr>
<tr><td style="padding-top:20px;font-size:13px;line-height:20px;color:${FG_3};">${escapeHtml(copy.footer)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

export function renderEmail(copy: EmailCopy): RenderedEmail {
  return { subject: copy.subject, html: renderHtml(copy), text: renderText(copy) };
}

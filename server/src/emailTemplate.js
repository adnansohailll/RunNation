const escapeHtml = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

const FONT = "Archivo,'Segoe UI',Helvetica,Arial,sans-serif";

// Both versions of a RunNation email from one description, returned as
// { text, html } for nodemailer. Everything passed in is plain text and is
// escaped here; names and clubs are typed by users, so they must never reach
// the HTML as they are. `paragraphs` come from the p`…` tag below.
//
// Tables and inline styles throughout: email apps ignore most other CSS.
export function renderEmail({ heading, name, paragraphs, button, footnote }) {
  const greeting = `Hi${name ? ` ${name}` : ''},`;

  const text = [
    greeting,
    ...paragraphs.map((p) => p.text),
    button && `${button.label}: ${button.url}`,
    footnote,
  ].filter(Boolean).join('\n\n');

  const para = (html) =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#15122E;">${html}</p>`;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background:#F6F5F2;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F5F2;">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;font-family:${FONT};">
    <tr><td style="padding:0 4px 18px;font-size:20px;font-weight:900;font-style:italic;letter-spacing:-0.5px;">
      <span style="color:#FF5A1F;">RUN</span><span style="color:#201863;">NATION</span>
    </td></tr>
    <tr><td style="height:5px;line-height:5px;font-size:0;border-radius:16px 16px 0 0;background:#FF5A1F;background-image:linear-gradient(90deg,#FFB020,#FF5A1F 30%,#FF3D8B 65%,#7C5CFF);">&nbsp;</td></tr>
    <tr><td style="padding:32px 28px 16px;background:#FFFFFF;border-radius:0 0 16px 16px;">
      <h1 style="margin:0 0 20px;font-size:26px;line-height:1.2;font-weight:800;letter-spacing:-0.5px;color:#15122E;">${escapeHtml(heading)}</h1>
      ${para(escapeHtml(greeting))}
      ${paragraphs.map((p) => para(p.html)).join('\n      ')}
      ${button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr><td style="border-radius:999px;background:#FF5A1F;">
        <a href="${escapeHtml(button.url)}" style="display:inline-block;padding:14px 28px;font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:999px;">${escapeHtml(button.label)}</a>
      </td></tr></table>` : ''}
      ${footnote ? `<p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#6A6784;">${escapeHtml(footnote)}</p>` : ''}
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;

  return { text, html };
}

// A paragraph for renderEmail, as a tagged template: every ${value} is
// escaped and shown in bold in the HTML, and left as it is in the text.
export const p = (strings, ...values) => ({
  text: strings.reduce((out, s, i) => out + s + (i < values.length ? values[i] : ''), ''),
  html: strings.reduce(
    (out, s, i) => out + escapeHtml(s) + (i < values.length ? `<strong>${escapeHtml(values[i])}</strong>` : ''),
    ''
  ),
});

// A paragraph of plain text for renderEmail, shown as it is (not bold) and
// keeping its line breaks. For longer text a person typed, like a message.
export const plain = (value) => ({
  text: String(value ?? ''),
  html: escapeHtml(value).replace(/\r?\n/g, '<br>'),
});

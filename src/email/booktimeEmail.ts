export const escapeEmailHTML = (value: string) => value
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;')

export function booktimeEmailFrame({
  language = 'uk', title, brand = 'BookTime', accent = '#215b77', logoURL, content,
}: {
  language?: 'uk' | 'en'
  title: string
  brand?: string
  accent?: string
  logoURL?: string
  content: string
}) {
  const escape = escapeEmailHTML
  return `<!doctype html><html lang="${language}"><body style="margin:0;background:#f1f4f8;color:#182436;font-family:Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background:#fff;border:1px solid #dce4ee;border-top:7px solid ${accent};border-radius:12px">
<tr><td style="padding:28px">
${logoURL ? `<img src="${escape(logoURL)}" alt="${escape(brand)}" width="80" style="display:block;max-width:80px;height:auto;margin-bottom:12px">` : ''}
<p style="font-size:16px;font-weight:bold;margin:0 0 20px">${escape(brand)}</p>
<h1 style="margin:0 0 20px;font-size:29px;line-height:1.2">${escape(title)}</h1>
${content}
</td></tr></table>
<p style="font-size:12px;color:#526174;margin:16px 0 0">BookTime</p>
</td></tr></table></body></html>`
}

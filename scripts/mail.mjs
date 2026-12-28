// What every Tenner email is drawn with: the accounts service's (worker/src) and the weekly health email (health.mjs).
// Day's colours are written on each part, as many mail apps read nothing else; the ones that follow Night use the styles at the top.
export const mailLine = 'padding:10px 0;border-bottom:1px solid #e5e5ea;font-size:15px;line-height:1.4';
export const mailHead = (t) => `<h2 style="font-size:17px;line-height:1.3;font-weight:600;margin:28px 0 6px">${t}</h2>`;
export const mailButton = (link, words) => `<p style="margin:28px 0"><a href="${link}" style="display:inline-block;padding:12px 22px;border-radius:8px;background:#0071e3;color:#fff;text-decoration:none;font-size:16px;line-height:1.3;font-weight:500">${words}</a></p>`;
// everything given to it is HTML already: whatever came from outside has been escaped
export const mailPage = (title, lede, body, foot = '') => `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${title}</title>
    <style>:root{color-scheme:light dark}@media(prefers-color-scheme:dark){.m,.m .i{background:#000!important;color:#f5f5f7!important}.m .d{color:#a1a1a6!important}.m .i *{border-color:#38383a!important}.m .w{color:#ff9f0a!important}}</style></head>
    <body class="m" style="margin:0;background:#fff"><div class="i" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#1d1d1f">
    <img src="https://tenner.stream/apple-touch-icon.png?v=2" width="56" height="56" alt="Tenner" style="display:block;border-radius:22.5%">
    <h1 style="font-size:24px;line-height:1.2;font-weight:700;margin:24px 0 8px">${title}</h1>
    <p class="d" style="font-size:16px;line-height:1.5;color:#3a3a3c;margin:0">${lede}</p>
    ${body}
    <p class="d" style="font-size:13px;line-height:1.5;color:#66666b;margin:32px 0 0">${foot ? `${foot}<br>` : ''}Tenner · <a href="https://tenner.stream" class="d" style="color:#66666b">tenner.stream</a></p></div></body></html>`;

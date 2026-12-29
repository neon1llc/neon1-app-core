// email/fact-mail.ts - The one layout for every email a neon1 product sends. Top to bottom: the brand line, a
// headline that says the whole news in one line, an optional sentence, one figure worth seeing (an amount, a date, how
// far along, what changed, or a short list), what someone wrote, the few facts the rest has not said, one primary
// action, and one or two lines of small print. The plain text carries the same parts in the same order, so a mail app
// without HTML reads it as clearly. Inline styles carry the light look, since mail clients strip many style sheets; a
// small style block adds dark mode and a stacked row on a narrow phone where the client keeps it, and where it doesn't,
// the inline look is already readable.

/** Text made safe inside HTML */
export const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

// The picture of the mark, for Outlook on Windows, which can't draw the HTML one (markHtml)
export const MARK = "https://neon1.tech/shared/mail/neon1-mark-v6-mid.png";

// Mail colors: brand green, panel paper, ink, muted text and rule lines
const BRAND = "#035704", PAPER = "#F2F4F2", INK = "#12241A", MUTED = "#56665c", LINE = "rgba(18,36,26,.14)";
// LINE over PAPER, as a solid color for the empty segments of a progress bar
const TRACK = "#D3D7D4";
// Warn text is darker than the amber of a dot: it has to hold 4.5:1 on white and on PAPER
const WARN = "#92400E";
const MONO = "'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
const SANS = "Figtree,-apple-system,'Segoe UI',Roboto,sans-serif";

/** One row of the fact table; `mono` sets the value in the code face, `small` quiets it, `href` makes it a link */
export interface Fact { k: string; v: string; mono?: boolean; small?: boolean; href?: string }

/** One change: the thing, what it was, what it is now. A row with only `text` is a change that has no before and after */
export interface ChangeRow { k?: string; from?: string; to?: string; text?: string }
/** One row of a list: an optional small tag, then the words, then an optional quiet note under them; `struck` crosses out what was removed */
export interface ListRow { tag?: string; v: string; href?: string; mono?: boolean; struck?: boolean; note?: string }

/** The one thing worth seeing in a mail, at most one */
type Big = { value: string; note?: string; tone?: "warn" };
export type Figure =
  | ({ kind: "amount" } & Big)
  | ({ kind: "date" } & Big)
  | { kind: "progress"; done: number; of: number; note: string }
  | { kind: "changes"; rows: ChangeRow[] }
  | { kind: "list"; rows: ListRow[] };

/** A line of small print: plain words, or words with links in them */
export type SmallLine = string | (string | { label: string; url: string })[];

/** What someone wrote: a label (empty for none) and the words */
export type Block = [label: string, text: string];

/** One piece of mail: everything that varies */
export interface FactMail {
  kicker: string; // after "neon1 ·" at the top: the product or the kind of mail, such as "bright" or "free account alert"
  title: string; // the one-line statement of what happened
  sub?: string; // muted words after the title, such as the organization
  preheader: string; // the inbox preview line
  intro?: string[]; // one or two plain sentences under the title, only when they add something
  textIntro?: string[]; // plain text only: sentences a mail app's code reader looks for, which the HTML says in its code box
  code?: string; // a sign-in code, shown large; may be Cognito's {####} placeholder
  codeNote?: string; // quiet words under the code box
  figure?: Figure;
  blocks?: Block[]; // what someone wrote, before the facts; an empty label shows none
  facts: Fact[];
  ask?: { lead: string; text: string }; // one bold question and its answer, such as "Wasn't you?" and what to do
  action?: { label: string; url: string }; // the one primary action
  extraHtml?: string; // after the blocks (screenshots, notes)
  extraText?: string[]; // the same, for the plain text
  why: SmallLine; // why this email arrived, such as "You're a member of Kim Dental on 1NEON."
  settingsUrl?: string; // where notifications are chosen: "Notification settings" joins the reason's line
  before?: SmallLine[]; // small lines ahead of the reason
  more?: SmallLine[]; // small lines after it, such as what a reply does
  textHead?: string; // first line of the plain text; defaults to the title
}

/** A link that opens a reply to someone, with the subject already "Re: ..." */
export const replyTo = (email: string, subject: string) => `mailto:${email}?subject=${encodeURIComponent(`Re: ${subject}`)}`;

/** One line of text for a subject or preview: no newlines, cut at a word */
export const gist = (s: string, n = 60) => { const t = s.replace(/\s+/g, " ").trim(); return t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, "")}…`; };

/** A short, scannable subject: what happened, then who or where. Details stay in the body */
export const subjectOf = (what: string, who: string, n = 80) => gist(`${what}: ${who}`, n);

// The space under each part: a line of one thing, a label and its text, a paragraph, and a block. Every part sets the space
// under itself and none above, because mail apps disagree on whether two margins that meet add up
const UNDER = { line: 4, label: 8, para: 16, block: 20 };
const under = (n: number) => `margin:0 0 ${n}px`;
// Each class has its light look inline; the style block below changes it for dark mode and narrow screens
// A long name with no spaces must wrap inside the card, not widen it
const WRAP = "word-break:break-word;overflow-wrap:anywhere";
// dir="auto" on what someone wrote and bdi on the sub let right-to-left text read correctly; the title is left to right, so
// a right-to-left name inside an English sentence reads in order; facts stay left to right
const label = (color = MUTED) => `font:600 12px/1.4 ${SANS};letter-spacing:.04em;text-transform:uppercase;color:${color}`;
// A key such as FLOW-1 never breaks at its hyphen: escaped text with each key in a no-wrap span (HTML only)
const KEY = /\b[A-Z][A-Z0-9]*-\d+\b/g;
const rich = (s: string) => esc(s).replace(KEY, (k) => `<span style="white-space:nowrap">${k}</span>`);
// A key such as FLOW-1 is a code, so it keeps the code face
const isKey = (s: string) => /^[A-Z][A-Z0-9]*-\d+$/.test(s);

/** One row of the fact table */
export function cell(f: Fact) {
  const face = f.mono ? `13px ${MONO}` : f.small ? `12px ${MONO}` : `15px ${SANS}`;
  const cls = f.small ? "muted" : "ink";
  const color = f.small ? MUTED : INK;
  const value = f.href ? `<a class="lk" href="${esc(f.href)}" style="color:${BRAND};text-decoration:underline">${esc(f.v)}</a>` : esc(f.v);
  const key = isKey(f.k) ? `<span style="font:600 12px ${MONO};letter-spacing:.04em">${esc(f.k)}</span>` : esc(f.k);
  return `<tr><td class="k muted rule" style="padding:8px 16px 8px 0;border-bottom:1px solid ${LINE};${label()};vertical-align:top;white-space:nowrap">${key}</td><td class="v ${cls} rule" style="padding:8px 0;border-bottom:1px solid ${LINE};font:${face};color:${color};vertical-align:top;${WRAP}">${value}</td></tr>`;
}

/** What someone wrote, quoted in 16px, under its label when it has one */
export const block = (k: string, v: string) =>
  `${k ? `<p class="muted" style="${under(UNDER.label)};${label()}">${esc(k)}</p>\n` : ""}<div class="quote ink" dir="auto" style="${under(UNDER.block)};padding:12px 16px;background:${PAPER};border-left:3px solid ${BRAND};border-radius:4px;font:16px/1.55 ${SANS};color:${INK};white-space:pre-wrap;${WRAP}">${esc(v)}</div>`;

// --- The figure: the one thing worth seeing -------------------------------------------------------------------------

// A shaded rounded box that holds one figure
const panel = (inner: string) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="panel" style="${under(UNDER.block)};background:${PAPER};border-radius:10px"><tr><td style="padding:16px;border-radius:10px">${inner}</td></tr></table>`;

/** A figure's note, muted, or in the warn color for something overdue or failed */
const note = (text: string, tone?: "warn", gap = UNDER.line) =>
  text ? `<div class="${tone ? "warn" : "muted"}" style="margin-top:${gap}px;font:${tone ? 600 : 400} 15px/1.4 ${SANS};color:${tone ? WARN : MUTED};text-wrap:pretty;${WRAP}">${esc(text)}</div>` : "";

// An amount or a date, large, with its note
const amount = (f: Extract<Figure, { kind: "amount" | "date" }>) =>
  panel(`<div class="ink" style="font:700 ${f.kind === "amount" ? 34 : 26}px/1.15 ${SANS};letter-spacing:-.01em;font-variant-numeric:tabular-nums;color:${INK};${WRAP}">${esc(f.value)}</div>${note(f.note ?? "", f.tone)}`);

/** `of` equal segments in a row, `done` of them filled; the note says the count, so it reads without color */
const progress = (f: Extract<Figure, { kind: "progress" }>) => {
  const of = Math.max(1, Math.round(f.of)), done = Math.min(of, Math.max(0, Math.round(f.done)));
  const seg = (i: number) => `<td class="${i < done ? "segon" : "segoff"}" height="8" style="height:8px;font-size:1px;line-height:8px;background:${i < done ? BRAND : TRACK};border-radius:4px">&nbsp;</td>`;
  const gap = `<td width="4" style="width:4px;font-size:1px;line-height:8px">&nbsp;</td>`;
  const row = Array.from({ length: of }, (_, i) => seg(i)).join(gap);
  return panel(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed"><tr>${row}</tr></table>${note(f.note, undefined, UNDER.label)}`);
};

// Health reads as a color and as its words; an unknown value gets no dot
const HEALTH_DOT: Record<string, [string, string]> = { "on track": ["dotok", BRAND], "at risk": ["dotrisk", "#B45309"], "off track": ["dotoff", "#B42318"] };
const dot = (v: string) => {
  const d = HEALTH_DOT[v.trim().toLowerCase()];
  return d ? `<span class="${d[0]}" style="display:inline-block;width:8px;height:8px;border-radius:4px;background:${d[1]};margin-right:8px;vertical-align:middle;font-size:0;line-height:0"></span>` : "";
};

// A figure's table with a rule above it and space below
const RULED = `border-top:1px solid ${LINE};${under(UNDER.block)}`;
// A ruled figure that runs straight into the facts shares its last rule with their first
const JOINED = `border-top:1px solid ${LINE};margin:0`;

/** One row each: the key, the old value struck through and muted, an arrow, the new value */
const changes = (f: Extract<Figure, { kind: "changes" }>, join = false) => {
  const rows = f.rows.map((r) => {
    const health = /^health$/i.test(r.k ?? "");
    const val = health ? dot : () => "";
    if (r.to === undefined || r.from === undefined) return `<tr><td colspan="2" class="ink rule" style="padding:11px 0;border-bottom:1px solid ${LINE};font:16px/1.45 ${SANS};color:${INK};${WRAP}">${esc(r.text ?? r.to ?? "")}</td></tr>`;
    return `<tr><td class="k muted rule" style="padding:11px 16px 11px 0;border-bottom:1px solid ${LINE};${label()};vertical-align:top;white-space:nowrap">${esc(r.k ?? "")}</td>`
      + `<td class="v rule" style="padding:10px 0;border-bottom:1px solid ${LINE};font:16px/1.45 ${SANS};vertical-align:top;${WRAP}"><span class="muted" style="color:${MUTED};text-decoration:line-through">${val(r.from)}${esc(r.from)}</span> <span class="muted" style="color:${MUTED}">&rarr;</span> <span class="ink" style="color:${INK};font-weight:600">${val(r.to)}${esc(r.to)}</span></td></tr>`;
  }).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="rule" style="${join ? JOINED : RULED}">${rows}</table>`;
};

/** Ruled rows: an optional small pill, then the words */
const list = (f: Extract<Figure, { kind: "list" }>, join = false) => {
  const tags = f.rows.some((r) => r.tag);
  const rows = f.rows.map((r) => {
    const words = `${r.href ? `<a class="lk" href="${esc(r.href)}" style="color:${BRAND};text-decoration:underline">${esc(r.v)}</a>` : esc(r.v)}`;
    const tag = r.tag ? `<span class="pill muted" style="display:inline-block;border:1px solid ${LINE};border-radius:999px;padding:1px 9px;font:${r.mono ? `600 12px ${MONO}` : `600 12px ${SANS}`};color:${MUTED};white-space:nowrap">${esc(r.tag)}</span>` : "";
    const under = r.note ? `<div class="muted" style="margin-top:${UNDER.line}px;font:15px/1.45 ${SANS};color:${MUTED};text-wrap:pretty;${WRAP}">${esc(r.note)}</div>` : "";
    return `<tr>${tags ? `<td class="tg rule" width="1" style="width:1%;padding:11px 14px 11px 0;border-bottom:1px solid ${LINE};vertical-align:top;white-space:nowrap">${tag}</td>` : ""}<td class="${r.struck ? "muted" : "ink"} rule" style="padding:10px 0;border-bottom:1px solid ${LINE};font:16px/1.45 ${SANS};color:${r.struck ? MUTED : INK};vertical-align:top;${r.struck ? "text-decoration:line-through;" : ""}${WRAP}">${words}${under}</td></tr>`;
  }).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="rule" style="${join ? JOINED : RULED}">${rows}</table>`;
};

// The figure in its own shape; a figure that joins the facts shares a rule with them
const figureHtml = (f: Figure, join = false) => (f.kind === "amount" || f.kind === "date" ? amount(f) : f.kind === "progress" ? progress(f) : f.kind === "changes" ? changes(f, join) : list(f, join));

/** The figure as plain lines */
const figureText = (f: Figure): string[] => {
  if (f.kind === "amount" || f.kind === "date") return [`${f.value}${f.note ? `, ${f.note[0]!.toLowerCase()}${f.note.slice(1)}` : ""}`];
  if (f.kind === "progress") return [f.note];
  if (f.kind === "changes") return f.rows.map((r) => (r.to === undefined || r.from === undefined ? r.text ?? r.to ?? "" : `${r.k}: ${r.from} → ${r.to}`));
  return f.rows.map((r) => `${r.tag ? `${r.tag}: ` : ""}${r.v}${r.struck ? " (removed)" : ""}${r.note ? `. ${r.note}` : ""}${r.href ? ` ${r.href}` : ""}`);
};

// Dark mode and the narrow-phone rows. The logo is HTML boxes so it recolors with the text: a mail app that force-inverts colors
// (Gmail's apps) flips its green and white like the text and card, and one that honors dark mode takes the .mk rules. Dark colors keep AA contrast: light text on #16241c, bright green links and a
// bright green button with dark text
const STYLES = `
:root{color-scheme:light dark;supported-color-schemes:light dark}
@media (prefers-color-scheme:dark){
.page{background:#0e1712 !important}
.card{background:#16241c !important;border-color:rgba(255,255,255,.18) !important}
.ink{color:#e9f0ea !important}
.muted{color:#aebdb2 !important}
.brand,.lk{color:#6fe36f !important}
.rule{border-color:rgba(255,255,255,.18) !important}
.quote,.panel{background:#1d2f25 !important}
.quote{border-left-color:#6fe36f !important}
.btn{background:#6fe36f !important;color:#08210a !important}
.code{background:#0e1712 !important;color:#6fe36f !important;border-color:rgba(111,227,111,.5) !important}
.warn{color:#fbbf24 !important}
.pill{border-color:rgba(255,255,255,.3) !important}
.segon{background:#6fe36f !important}
.segoff{background:#3a4e43 !important}
.dotok{background:#6fe36f !important}
.dotrisk{background:#fbbf24 !important}
.dotoff{background:#f87171 !important}
.mk{background:#6fe36f !important}
.mke{background:#428345 !important}
.mkh{background:#16241c !important}
}
/* Outlook's dark mode repaints the card a pale gray-green; the quiet text has to stay readable on it */
[data-ogsc] .muted{color:#d5e0d8 !important}
[data-ogsc] .brand,[data-ogsc] .lk{color:#8df78d !important}
@media (max-width:480px){
.pad{padding:20px 16px 16px !important}
.k{display:block !important;padding:10px 0 0 !important;border-bottom:0 !important}
.v{display:block !important;padding:2px 0 10px !important}
.btn{display:block !important;text-align:center !important}
}`;


// The neon1 mark drawn as nested filled boxes: each arc is a green box with a rounded top-right corner, holding a box in
// the card's white inset by the stroke, which holds the next arc inset by the gap. Filled boxes, not borders: mail apps
// snap borders to whole pixels (Chrome draws any border under 2px at 1px) and join a top and right border with a
// diagonal seam. Sized like the site's logo beside 13px text. Renderers draw a box's straight edges sharp on whole
// device pixels but blend its curved corners, so a plain stem shows where its soft curve meets its hard straight. Each
// stroke is a 1px green core between two 1/3px half-tone rings, so the straights carry the same one-pixel blend as the
// curves: on a 3x phone, 3 device pixels of green and a half-tone pixel each side, which reads as 4. Every edge sits at
// the same offset from a whole pixel, so all eight stems draw alike, and every box ends on one line, so they end level.
// HTML, not an image, so a mail app that recolors for dark mode recolors the logo with the text and the card (Gmail's
// apps lighten text a shade more than shapes, which no box can follow). Outlook for Windows ignores border-radius, so
// it gets the image
const MARK_EDGE = "#81ab81"; // halfway from BRAND to the card's white
function markHtml() {
  const t = (n: number) => +n.toFixed(3), core = 1, soft = 1 / 3, gap = 3 - core - 2 * soft, h = 28, reach = 0.15;
  // Outer edge of each arc, in px from the left of its half, widest first; each sits one 3px pitch inside the last
  const edges = [13, 10, 7, 4];
  const box = (cls: string, color: string, outer: number, height: number, pad: number, inner: string, dir = "ltr", left = 0) =>
    `<div class="${cls}" style="width:${t(outer - pad)}px;height:${t(height - pad)}px;padding:${t(pad)}px ${t(pad)}px 0 ${left}px;background:${color};border-top-right-radius:${t(outer)}px;direction:${dir};font-size:0;line-height:0">${inner}</div>`;
  const arcs = edges.reduceRight((inner, W, i) => {
    const H = h + reach - 3 * i;
    // The white runs half a pixel past the left and a pixel past the bottom of the green under it: where the two share
    // an edge, a mail app that places the mark between pixels lets the green show through as a faint dot. Its parent
    // is right-to-left so it can overflow on the left, since mail apps drop negative margins
    const hole = box("mkh", "#ffffff", W - 2 * soft - core, H - 2 * soft - core + 1, inner ? gap : 0, inner, "ltr", 0.5);
    const ringIn = box("mke", MARK_EDGE, W - soft - core, H - soft - core, soft, hole, "rtl");
    const green = box("mk", BRAND, W - soft, H - soft, core, ringIn);
    return box("mke", MARK_EDGE, W, H, soft, green);
  }, "");
  // Round ends like the site's logo: half discs the stroke's width, each a half-tone rim around a green core, drawn
  // after the arcs so they sit on top. Each half is a right-to-left table, so its end-cap column shows on the left
  // but comes after the arcs. The left caps reach half a pixel over the arcs' ends, and the stems run a little into
  // the caps below them, so no two pieces merely touch: a shared edge shows as a hairline. Only table cells, padding,
  // widths and heights place them, since mail apps drop negative margins and zero heights
  const r = soft + core / 2, over = 0.5;
  const leftCap = `<div class="mke" style="width:${t(r + over - soft)}px;height:${t(core)}px;padding:${t(soft)}px 0 ${t(soft)}px ${t(soft)}px;background:${MARK_EDGE};border-radius:${t(r)}px 0 0 ${t(r)}px;font-size:0;line-height:0"><div class="mk" style="width:${t(core / 2 + over)}px;height:${t(core)}px;background:${BRAND};border-radius:${t(core / 2)}px 0 0 ${t(core / 2)}px;font-size:0;line-height:0"></div></div>`;
  const stemCap = (left: number) => `<div class="mke" style="display:inline-block;vertical-align:top;margin-left:${t(left)}px;width:${t(core)}px;height:${t(core / 2)}px;padding:0 ${t(soft)}px ${t(soft)}px;background:${MARK_EDGE};border-radius:0 0 ${t(r)}px ${t(r)}px;font-size:0;line-height:0"><div class="mk" style="width:${t(core)}px;height:${t(core / 2)}px;background:${BRAND};border-radius:0 0 ${t(core / 2)}px ${t(core / 2)}px;font-size:0;line-height:0"></div></div>`;
  const leftCaps = edges.map((_, i) => (i ? `<div style="height:${t(3 - 2 * r)}px;font-size:0;line-height:0"></div>` : "") + leftCap).join("");
  const stemCaps = [...edges].reverse().map((W, i) => stemCap(i ? 3 - 2 * r : W - 2 * r)).join("");
  const td = (style: string, inner = "") => `<td valign="top" style="padding:0;direction:ltr;${style}">${inner}</td>`;
  const half = `<table role="presentation" cellpadding="0" cellspacing="0" style="direction:rtl"><tr>${td("width:13px", `<div style="height:${h}px">${arcs}</div>`)}${td(`width:${t(r)}px`, `<div style="width:${t(r)}px">${leftCaps}</div>`)}</tr>`
    + `<tr>${td("font-size:0;line-height:0", stemCaps)}${td("")}</tr></table>`;
  // The right half's caps sit in the gap between the halves, as on the site
  return `<!--[if !mso]><!--><table role="presentation" cellpadding="0" cellspacing="0"><tr>${td("", half)}${td(`width:${t(1 - r)}px`)}${td("", half)}</tr></table><!--<![endif]-->`
    + `<!--[if mso]><img src="${MARK}" width="26" height="26" alt="" style="display:block;width:26px;height:26px;border:0"><![endif]-->`;
}

// The wordmark as the site sets it: JetBrains Mono, "neon" at 1.3x and weight 450 so its letters match the "1" in height
// and stroke, and the "1" at 700, then the kind of email in the same green
const wordmark = (kicker: string) =>
  `<span style="font-size:13px;letter-spacing:.06em"><span style="font-size:1.3em;font-weight:450">neon</span><span style="font-weight:700">1</span></span><span style="font-size:12px;font-weight:600;letter-spacing:.06em"> · ${esc(kicker)}</span>`;

/** The card around everything: the brand line, the title, then what the caller puts inside, then the small print */
export function shell(m: Pick<FactMail, "kicker" | "title" | "sub" | "preheader" | "intro">, inner: string, footer: string) {
  const intro = (m.intro ?? []).map((p) => `<p class="ink" style="${under(UNDER.para)};font:16px/1.55 ${SANS};color:${INK};${WRAP}">${esc(p)}</p>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(m.title)}${m.sub ? ` · ${esc(m.sub)}` : ""}</title><style>${STYLES}</style></head>
<body class="page" style="margin:0;background:${PAPER};font:15px/1.55 ${SANS};color:${INK}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${esc(m.preheader)}${"&#847;&zwnj;&nbsp;".repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="page" style="background:${PAPER}"><tr><td align="center" style="padding:20px 10px 24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="card" style="max-width:600px;background:#fff;border:1px solid ${LINE};border-radius:12px"><tr><td class="pad" style="padding:24px 24px 20px;text-align:left">
<table role="presentation" cellpadding="0" cellspacing="0" style="${under(UNDER.para)}"><tr><td style="vertical-align:middle">${markHtml()}</td><td class="brand" style="vertical-align:middle;padding-left:8px;font-family:${MONO};color:${BRAND}">${wordmark(m.kicker)}</td></tr></table>
<h1 class="ink" dir="ltr" style="${under(UNDER.para)};font:700 22px/1.3 ${SANS};color:${INK};text-wrap:balance;${WRAP}">${rich(m.title)}${m.sub ? ` <span class="muted" style="display:block;font:400 15px/1.4 ${SANS};color:${MUTED};margin-top:${UNDER.line}px;${WRAP}"><bdi>${rich(m.sub)}</bdi></span>` : ""}</h1>
${intro}${inner}
${footer}
</td></tr></table></td></tr></table></body></html>`;
}

/** A line of small print as HTML */
const smallHtml = (l: SmallLine) =>
  typeof l === "string" ? rich(l) : l.map((p) => (typeof p === "string" ? rich(p) : `<a class="lk" href="${esc(p.url)}" style="color:${BRAND};text-decoration:underline;white-space:nowrap">${esc(p.label)}</a>`)).join("");
/** The same line as plain text, with each link's address after its words */
const smallText = (l: SmallLine) => (typeof l === "string" ? l : l.map((p) => (typeof p === "string" ? p : `${p.label} (${p.url})`)).join(""));

/** The footer's small print, each line its own paragraph so a screen reader reads them apart */
export const small = (lines: SmallLine[]) =>
  `<div class="muted rule" style="margin:0;padding-top:12px;border-top:1px solid ${LINE};font:12px/1.65 ${SANS};color:${MUTED}">${lines.map((l) => `<p style="${under(UNDER.line)};${WRAP}">${smallHtml(l)}</p>`).join("")}</div>`;

/** The one primary action, left-aligned under the table, tall enough to tap */
const button = (a: { label: string; url: string }) =>
  `<p style="${under(UNDER.block)}"><a class="btn" href="${esc(a.url)}" style="display:inline-block;line-height:20px;background:${BRAND};color:#fff;text-decoration:none;padding:14px 22px 11px;min-height:20px;border-radius:8px;font:600 15px ${SANS};letter-spacing:.01em;${WRAP}">${esc(a.label)}</a></p>`;

/** A sign-in code: one unbroken text node that selects whole on a tap or double click */
const codeBox = (code: string, quiet?: string) =>
  `<p style="${under(quiet ? UNDER.label : UNDER.block)}"><span class="code" style="display:inline-block;font:700 30px ${MONO};letter-spacing:.2em;color:${BRAND};background:#fff;border:1px solid rgba(3,87,4,.4);border-radius:10px;padding:14px 14px 14px 20px;-webkit-user-select:all;user-select:all">${code}</span></p>${quiet ? `<p class="muted" style="${under(UNDER.block)};font:14px/1.5 ${SANS};color:${MUTED}">${esc(quiet)}</p>` : ""}`;

/** The HTML and plain text of one fact mail */
export function factMail(m: FactMail) {
  const joined = Boolean(m.facts.length && (m.figure?.kind === "list" || m.figure?.kind === "changes") && !m.blocks?.length && !m.extraHtml);
  const table = m.facts.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="rule" style="${joined ? under(UNDER.block) : RULED}">${m.facts.map(cell).join("")}</table>`
    : "";
  const ask = m.ask ? `<p class="ink" style="${under(UNDER.block)};font:15px/1.55 ${SANS};color:${INK}"><b>${esc(m.ask.lead)}</b> ${esc(m.ask.text)}</p>` : "";
  // The reason and the settings link share one line
  const why: SmallLine = m.settingsUrl ? [...(typeof m.why === "string" ? [m.why] : m.why), " ", { label: "Notification settings", url: m.settingsUrl }] : m.why;
  const lines: SmallLine[] = [...(m.before ?? []), why, ...(m.more ?? [])];
  const html = shell(m, `${m.code ? codeBox(m.code, m.codeNote) : ""}${m.figure ? figureHtml(m.figure, joined) : ""}${(m.blocks ?? []).map(([k, v]) => block(k, v)).join("\n")}${m.extraHtml ?? ""}${table}${ask}${m.action ? button(m.action) : ""}`, small(lines));
  const pad = Math.max(0, ...m.facts.map((f) => f.k.length)) + 2;
  const rule = "-".repeat(60);
  const text = [
    m.textHead ?? m.title,
    ...(m.sub ? [m.sub] : []),
    rule,
    ...(m.textIntro ?? m.intro ?? []).flatMap((p) => [p, ""]),
    ...(m.codeNote && m.code ? [m.codeNote, ""] : []),
    ...(m.figure ? [...figureText(m.figure), ""] : []),
    ...(m.blocks ?? []).flatMap(([k, v]) => [...(k ? [k.toUpperCase()] : []), v, ""]),
    ...(m.extraText ?? []),
    ...m.facts.map((f) => `${f.k.padEnd(pad)}${f.v}`),
    ...(m.facts.length ? [""] : []),
    ...(m.ask ? [`${m.ask.lead} ${m.ask.text}`, ""] : []),
    ...(m.action ? [`${m.action.label}: ${m.action.url}`, ""] : []),
    rule,
    ...lines.map(smallText),
  ].join("\n").replace(/\n{3,}/g, "\n\n");
  return { html, text };
}

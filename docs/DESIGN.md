# Design

How neon1.tech is designed, and the base that 1NEON and every other neon1 surface inherits: the site, the Knowledge Center and blog, 1NEON, Neo, the admin, and the emails. This is the one design source. The values live in `src/app/public/shared/neon1.css`; this page says why they are what they are and how to use them, and the pages below carry the rest.

| Page | Holds |
|---|---|
| This page | Lineage, tokens (type, spacing, color, radius, motion), looks, links |
| [components](design/components.md) | The parts that exist, by surface, and their known gaps |
| [patterns](design/patterns.md) | Placement, navigation, forms, states, mobile, themes, motion |
| [copy](design/copy.md) | The words on screen |
| [documents](design/documents.md) | Knowledge Center pages and PDFs, blog posts, 1NEON proposal, invoice, and Word file |
| [review](design/review.md) | The checklist before reporting a change |
| [testing](design/testing.md) | The browser, device, look, and interaction matrix |

1NEON's `docs/DESIGN.md` lists only what the portal adds.

## Lineage

The site is the parent. `shared/neon1.css` defines the base: fonts, brand colors, the type scale, the spacing scale, helper text, the arrow, folds, and motion. 1NEON loads that file and adds only what is the portal's own (its page title size, its text-field size, its menu rows, its cards), built on the same steps. A component below that does the same again and overrides a step only where it must, with a comment saying why. A new surface starts by inheriting, not by writing sizes.

## Type scale

Every text size is a step. Steps are rem, so a person's own text-size setting scales every page. Pixels are at the default 16px root.

| Step | Size | Use |
|---|---|---|
| `--fs-xs` | 12 | the floor of the frame's text |
| `--fs-sm` | 13 | labels, hints, small print |
| `--fs-ui` | 14 | notes, table rows, field labels |
| `--fs-md` | 15 | body, buttons, fields, the bar and the footer |
| `--fs-base` | 16 | reading text |
| `--fs-lg` | 18 | item titles, lead lines |
| `--fs-xl` | 20 | group titles |
| `--fs-2xl` | 24 | headings |
| `--fs-3xl` | 32 | display |

Components don't name steps: they name a role (below), and the kind of page decides the step. The landing's headline sizes are fluid `clamp()` values and are the only sizes outside the scale. `tools/size-check.mjs` fails on a number or a step in a product's `font-size`.

## Spacing scale

`--sp-0` 2, `--sp-1` 4, `--sp-2` 8, `--sp-3` 12, `--sp-4` 16, `--sp-5` 24, `--sp-6` 32, `--sp-7` 48, on a 4px grid. The Knowledge Center, blog, feedback and report-a-bug pages, the chat window, and the not-found page use them. The landing's own spacing is still written in pixels, because its scroll-snapped views were tuned by eye; moving it onto the scale is open work.

## Size, margins, and text roles

One set of rules for every product: neon1.tech, 1NEON, admin, bright, and the pages before sign-in. The tokens are in `neon1.css`; a product writes none of its own.

**Side margins.** A desktop window keeps `--side` empty at the left and right: 1.5 inches at least, 2.5 at most (`clamp(1.5in, 13vw, 2.5in)`). The bar, the page, and the footer share one column inside it, `max-width: var(--wrap)` with `--gut` as its own padding, so their edges line up. No size setting changes the margins: text grows inside the column. Only a background, a picture behind the page, and what is fixed to a corner (Neo's launcher, a section rail) may stand in them. A portal's rail, or bright's subject index, stands in the left margin while the page's column stays in the middle of the window: pad a full-width bar or page with `--col-in`, less the rail's width at its start. Phones and touch screens keep `--gut` alone.

**One root size.** `tools/desktop-scale.mjs` turns written px into rem at build time and sets the only root font size: 15px to a 1440px window, 16.7 at 1728, 17.8 at 1920, 18.75 at 2560. A product made for reading (bright) passes `base: 18`, which makes its rem an eighth larger on every screen. Never set another, and never grow a size with the window as well: before December 28, 2026 the site did both, and a third step on top, which made its text about twice the written size on a large screen.

**The frame is a step larger than the page.** `--view-k` is 1.125 for bars, menus, rails, launchers, and the footer on a desktop, and 1 inside the page.

**Text roles.** Text of the same kind has the same size wherever it stands:

| Role | Token | Landing, forms, frame | Reading | App | For |
|---|---|---|---|---|---|
| Page title | the surface's own | fluid | fluid | 22 to 30 | one per page; the landing's section titles too |
| Heading 1, 2 | `--t-h1`, `--t-h2` | 32, 24 | 32, 24 | 32, 24 | a large number, a dialog's or a panel's heading |
| Group title | `--t-group` | 20 | 20 | 18 | the title over a set of items, a document's section |
| Item title | `--t-item` | 18 | 18 | 16 | a card, a row, a lead line |
| Body | `--t-body` | 15 | 16 | 15 | running text and the text under a title |
| Control | `--t-ctl` | 15 | 15 | 15 | buttons, tabs, the bar, menu rows, the footer's links |
| Field | `--t-input` | 15 | 15 | 15 | what is typed or picked; 16px at least on a touch screen |
| Note | `--t-note` | 14 | 14 | 14 | a field's label, table rows, an index, secondary text |
| Label | `--t-label` | 13 | 13 | 13 | hints, dates, counts, badges, small print |

The kind of page is named once, on its `main`: `data-type="reading"` for the Knowledge Center, the blog, policies, case studies, and bright (on its larger root), `data-type="app"` for 1NEON and admin, nothing for the landing and forms. It changes only the sizes in its column, and components never ask which page they are on. A component names a role, never a step (`--fs-*`). Sizes are the written ones: a 1336px window draws 15 as 14, and the frame, an eighth larger, as 16. The reading size is the anchor Pradeep approved on December 28, 2026 (15px drawn in his window).

**Window widths.** A layout changes only at a width on this list, in every product:

| Up to | From | What starts or ends there |
|---|---|---|
| 360 | 361 | the smallest phones |
| 400 | 401 | most phones held upright |
| 520 | 521 | the largest phones |
| 640 | 641 | the phone layout ends |
| 760 | 761 | a small tablet held upright |
| 900 | 901 | a tablet |
| 1023 | 1024 | the desktop's size and side margins begin |
| 1200 | 1201 | a laptop |
| 1440 | 1441 | a wide window |

Write `max-width` with the first number and `min-width` with the second, so no window gets both layouts or neither. A part that depends on its own room, not the window's, uses a container query with any width it needs. `tools/widths-check.mjs` holds the list, and each repo's baseline of older widths only shrinks.

**A document is one width.** On a reading page the summary, the facts, the buttons, and the paragraphs share `--read` (38rem, about 80 characters). Tables, code, and figures may use the rest of the column.

**Columns.** Two columns of a page, and the footer's four, are `--col-gap` apart, so contact in the footer starts where the page's right column does. On a phone the footer's lists stand in two columns under the name.

A title is always larger than the text under it, at every pair of size settings. That holds by itself when both sit in one scope, so a button that is really a card's title or a row of text is marked `[data-content]`.

**Icons and drawings** take the size of the scope they sit in: `calc(18px * var(--k, 1))`. A lucide icon does this by itself. Never multiply by `--ctl-user`, `--content-user`, or `--view-k` by hand. A small mark, dot, badge, or bar with a size in px does the same, or it falls out of step with the words beside it.

**Checks.** `tools/size-check.mjs` fails on a font size, a step named in place of a role, a root size, or a page column written by hand, and on a second scaling; each repo's baseline only shrinks. `tools/scale-audit.mjs` measures rendered pages: the margins, title order, and what each size setting moves.

Prior art: IBM Carbon (a productive 14px body for apps and an expressive 16px body for reading, one set of roles), GitHub Primer (16px for what people read, 14px for the interface, 12px captions), Radix Themes (one scaling factor on the root), Material 3 (type roles rather than sizes), GOV.UK Frontend (one width container for header, page, and footer), and Apple's readable content guide (text grows inside fixed margins).

## Sizes off the scale on purpose

Every size comes from the two scales except these. The UI audit knows the same list.

- Fluid page-level type and rhythm (`clamp()`): page headings, the hero, section spacing, and the phone menu, which flexes to fit the window.
- `auto` margins that pin a card's foot.
- Invisible tap areas: padding with a matching negative margin.
- Clearance for fixed controls and safe areas: the top bar, the Neo button, and full-bleed bands aligned to the page column.
- The wordmark's letters, sized against each other.
- The top bar's own spacing (bar, logo, and chip buttons), tuned so the bar sits in the same place on every page and surface. A browser check holds it there.
- A 1 to 3px margin on an icon that takes back the blank space inside its own box.

## Looks and color

Two independent choices, kept separately so changing one keeps the other: the family (Sentinel is the default, Matrix is optional) and the mode (light, dark, or the device's). Together they give four looks.

| Look | Family and mode | Notes |
|---|---|---|
| Providence | Sentinel, light | Ground `#F2F4F2`, accent `#246F38` |
| Desert of the real | Sentinel, dark | Ground `#0F0A0D`, accent `#79CF91` |
| Awake | Matrix, light | Ground `--paper`, brand `#035704` |
| Plugged | Matrix, dark | Ground `--void`, accent `--neon` `#6CFFA8` |

Sentinel is a plain sans with no rain. Matrix keeps the mono labels and rain. On the site the choice is `data-site-style` and `data-site-theme` on `<html>`; in 1NEON it is `data-style`, `data-theme`, and `data-look`. Components read semantic tokens (`--accent`, `--text`, `--muted`, `--panel`, `--line`, and for status `--err` and `--warn` on the site, `--red`, `--amber`, and `--ok` in 1NEON) and never a literal. Text contrast meets WCAG 2.2 AA on every ground. Colors outside token blocks are known debt (about 370 literals); new code adds none.

In Matrix, the landing's rain section is fixed art with a black ground in both light and dark modes, by design: it is neon1's informal, creative side, not a theme surface. Everything else, the Knowledge Center included, follows light and dark. Do not "fix" it.

## Settings and themes

One settings dialog (`<n1-settings>` in `@neon1llc/ui`) is the only place a person sets theme, mode, size, motion and cookies, in every product. A button with `data-n1-settings-open` opens it; the site puts a gear in the footer, the portals put one in the menu's top row beside the light/dark switch. Its title reads "<product> settings" and the override switch "only on <product>". That switch sits in a fixed bar at the foot, the title bar's height and type, with an edge-to-edge rule on its inner side; the groups scroll between the two, cookies first, a rule between groups and none after the last. Every group's label has an (i). Text has three styles: the bars', the labels', and one for everything a person picks or reads back (options, buttons, percentages). The record is one cookie, `n1_look` on `Domain=neon1.tech` (`theme.mode.size.motion`, for example `harbor.dark.1125.f`; the size is 3 digits for a whole percent and 4 digits in tenths for a half step), and applies everywhere. A product's own "use here only" switch stores its own record under `neon1.prefs.<product>` and ignores the shared one until it is switched off.

### One rule: a theme is only a palette

A theme (sentinel, matrix, harbor, ember, dusk, ink, each with a light and a dark side) does one thing: it fills one fixed set of role tokens. `packages/ui/src/pairs.js` is the table (ground, ink, accent per side, plus the roles a theme pins) and `scripts/gen-pairs.mjs` turns it into `pairs.css`. The roles, which every product already reads:

| Role | Tokens |
|---|---|
| ground | `--paper` `--page` `--bg` `--void` `--frame` |
| surface, surface-2, panel | `--surface` `--surface-2` `--panel` `--card-top` `--card-bottom` |
| ink | `--ink` `--text` `--ink-soft` `--muted` `--faint` |
| rule | `--line` `--line-strong` `--field-line` `--ctl-line` |
| accent | `--accent` `--accent-ink` `--accent-soft` `--accent-blend` `--focus` |
| state | `--err` `--warn` `--ok` |
| ramp | `--l1` to `--l4` `--badge-ink` `--band-bg` |
| glow | `--glow` |

Components reference roles only, never a theme's name. Structure, layout and behavior never change by theme: choosing Matrix over Sentinel changes colors and nothing about where things are or what they do. What makes Matrix itself (the rain, the white rabbit, neon flicker and glow, mono type) is a separate opt-in effects layer that a theme turns on with `data-effects="matrix"` on the root; a palette alone never changes layout. `scripts/theme-lint.mjs` (from `@neon1llc/ui`) fails a product's CI when a selector or script names a theme (`data-style`, `data-site-style`, `data-theme`, `data-site-theme`, `data-site-look`, `data-pair`) outside the tokens package and the effects layer; it is a ratchet, so the count of old references per file can fall and never rise.

Mode is a separate setting (light, dark or system; light by default) and works on any theme. Theme is chosen only in Settings; a product's bar or menu keeps a quick toggle for mode alone. The one exception is the neon1.tech landing's first screen, which keeps a small red/blue pill that switches into and out of Matrix. Size is a native range from 75% to 150% in steps of 12.5, snapping to tick marks (longer at 75, 100, 125, 150), and sets `--ctl-user`, which the control scale in `neon1.css` multiplies, so bars, menus, buttons and the Neo launcher grow together; touch targets stay at least 44px below 100%. `--accent-blend` is a quiet gradient used only on the bar underline, the card title rule, the primary button and the gear on hover, for the themes that draw it (harbor, ember, dusk, ink). Every theme passes 4.5:1 for text and 3:1 for interface parts and the gradient's stops (`packages/tokens/test/pairs.test.js`). The dialog's theme previews paint a small page inside `[data-pv="<theme>.<mode>"]`, which carries the same role tokens, so a preview is the theme's real ground, surface, ink, accent and blend, with a hairline in its own ink so a light half separates from a light panel and a dark half from a dark panel.

Prior art: GitHub appearance (one theme or follow the system, separate day and night themes), VS Code (preferred light and dark theme, settings sync), Radix Themes (appearance, accent and gray tokens, scaling on one root), Linear preferences (one surface for all of it).

## Controls and content: one classification

Two sizes, both 50-150% in steps of 10 (longer ticks at 50, 100, 150). **Controls** (`--ctl-user`) scale the box, the type and the spacing of everything a person operates. **Content** (`--content-user`) scales the type, spacing and width of everything a person reads. Every element is one or the other; a product never mixes them in one box.

| Controls | Content |
|---|---|
| Navbars and top bars, side rails, menu bars and menu rows | Page and section headings and the text under them |
| Tab bars, toolbars, pagination, launchers (Neo), the gear, the pill | Cards, closed and opened (expanded, in an overlay, drawer, side panel, or a popover drawn outside `main`) |
| Buttons, inputs, selects, toggles, chips used as filters | Table cell text, lists, prose, media, an icon that belongs to a card or a row |
| Dialog chrome: close, footer buttons; the page's footer | Form labels and help text, empty states, fold titles |

How it is built (`@neon1llc/tokens`, `neon1.css`): the root `--fs-*` and `--sp-*` stay at base, and each scope re-declares them. `main`, dialogs, popovers, and `[data-content]` multiply them by `--content-user`. Bars, rails, menus, the footer, `[data-ctl-scope]`, and any button, field, tab, menu item, or `[data-ctl]` inside content multiply them by `--ctl-k`. `--k` names the factor of the scope an element is in. A control on the page belongs to the text beside it: it is never smaller than the Content size, and Controls can make it at most a quarter larger, so no pair of settings puts a button under its own label's size or above its title's. The frame's text never goes under 12px. Heights come from `--ctl-h`, `--ctl-h-sm`, `--chrome-h`, `--chrome-mark`, and `--menu-row`. Anything drawn outside `main` (a portaled popover, drawer, or dialog body) takes `[data-content]`; a bar, rail, or menu takes `[data-ctl-scope]`. The settings dialog carries `[data-scale-exempt]`: it takes neither size, so it holds still while a slider moves.

## Shape and targets

Corners: `--glass-r` 8 for panes and chips, 1NEON's `--r-sm` 10 for controls and `--r` 14 for cards. Primary touch targets are at least 44 by 44. A mouse target is at least `--tap`, 24 by 24, at every size setting; use it as the floor of a small button, checkbox, or link, since a spacing step or a written 24px shrinks on a desktop. Fields are 16px or larger on a touch screen. Focus is a 2px ring on `--focus`, offset 2.

## Wordmark

The scaled wordmark is branding only: the logo lockup in the bar, the landing's hero, and the footer's brand mark (and the same three in 1NEON and admin). In menus, nav items, headings, eyebrows, cards, tables, and running text, `neon1` is plain text at the text's own size and weight, always lowercase (wrap it in `.lc` where the stylesheet sets capitals). Do not wrap the name in the lockup to "brand" a sentence or a heading.

Where it is branding, the "1" keeps the surrounding size and weight, so it stands at its figure height. "neon" is drawn larger so its lowercase height meets that figure height, and lighter so its strokes, thickened by the larger size, match the "1" stroke. A weight change alone moves no height (a face's x-height does not depend on its weight), so size and weight are matched together. The values come from each face's metrics, measured by rendering them at 6x and comparing ink height and stem width:

| Face | Used for | `neon` size | `neon` weight | `1` |
|---|---|---|---|---|
| JetBrains Mono | Matrix logo, hero, footer mark | 1.3em | 450 | 1em at 700 |
| Figtree | Sentinel logo, hero, footer mark | 1.36em | 530 | 1em at 700 |

Markup is `<span class="wm"><span class="ne">neon</span><span class="one">1</span></span>` (the bare `.ne` and `.one` pair also works inside an element that sets the look). The properties `--wm-ne`, `--wm-ne-w`, `--wm-one`, `--wm-one-w` hold the numbers (`:root` has the mono set, and Sentinel's `data-site-style` or `data-style` switches to the Figtree set). Where a branded mark's face does not follow the look, say so on the wrapper: `.wm-sans` or `.wm-mono`. Color, glow, size and letter spacing come from the surrounding element. `make behavior` measures every pair on the page (the "1" height against the mean of the n, e, o heights within 0.5px, and the stems within 12%, in Sentinel light and Matrix dark). Print (the PDFs) and email set the name in their own styles.

## The cut line

Take the lowercase letters with no neck (b, d, f, h, i, k, l, and t have one) and no tail (g, j, p, q, and y have one). That leaves a, c, e, m, n, o, r, s, u, v, w, x, and z. Cut them directly in half. That horizontal cut is the line vertical centering happens on, for the text, its icons, and anything else beside it, for every fully lowercase word.

It is written once, in `@neon1llc/tokens` (`neon1.css`, "The cut line"):

- `.ink-row` holds the words and what stands beside them, on one baseline.
- `.ink-x` is the drawn thing (an icon, a switch, an X, an arrow), `--ink-h` tall. `.ink-before` draws it as the row's `::before`, as a bullet.
- `.ink-tap` is the 44px target around a drawn thing in that row.
- `--ink-arrow-lift` is the same line for the small arrow that runs inside a sentence.
- `--ink-at` is where the line crosses a drawing that isn't cut in half by it, as a share of its height (bright's b, .624: its bowl stands on the line, not its stem).
- `.ink-free` lets a drawing stand taller than its words without making the row taller.

A drawing's ink sits in the middle of its own box; one that doesn't is fixed in the drawing. No page, panel, or product writes an offset of its own (`top`, `margin-top`, `vertical-align`, `translate`) to line something up with words. Words with a capital are centered on the capitals instead (`.ink-cap`, `--ink-arrow-lift-cap`).

The website's `scripts/ink-check.cjs` proves it on painted pixels, in Chrome's and Safari's engines.

`@neon1llc/tokens/tools/line-check.mjs` measures it in each product's own tests. It opens the product's screens and finds everything drawn beside words by itself (icons, dots, arrows, logos, switches, `::before` and `::after`), so a new one is covered the day it is added, and it fails when one stands more than 0.75px off. It also fails on a fold that shows the browser's own triangle: every `<details>` takes `.n1-fold`. Two marks tell it what it can't see: `data-cut` on a drawing the line doesn't cut in half, and `data-off-line="why"` on one that isn't meant to stand on the line. A web font has its line measured too: `size-adjust`, `ascent-override`, or the file itself has to put the middle of its letters where the others have it.

`pins-check.mjs` fails a product's tests when it holds one shared package in two versions, or has stayed on an old one for more than a week.

## Links

A link that stays in the product is underlined thinly at 55% of its color and takes the full color on hover and focus. A link that leaves (`a.ext`) is bold, never underlined, and ends in the northeast arrow. Same in every look and mode. The arrow is drawn in one place, `neon1.css`, for `.ext` and the chat's links. A product never draws or moves it: in React it writes `OutLink` (`@neon1llc/portal/out-link`), which also keeps the arrow with the last word and centers it on capitals (`.ext.cap`) or lowercase letters.

## Components that already inherit

- Helper text: `.helper` is one style for every hint, caption, and status line, and `.helper.warn` is the same line in red. A problem is never different text in the same place.
- Links, arrows, and folds follow the website rules in the corpus design standard. The wordmark follows the rule above.
- Motion uses `--t-fast`, `--t-base`, `--t-slow`, `--t-open`, and `--ease`.

## Adding to it

1. Use an existing step. If none fits, change the design, not the scale.
2. If the scale really lacks a step, add it here, in `shared/neon1.css`, and say why in the commit.
3. A one-off size gets a comment on that line naming the reason. A reviewer should be able to find every exception by searching for the comment.

One standing exception: a Knowledge Center form or template page draws its printed pages (`.kc-sheet`, `knowledge/sheet.css` and `css/fill.css`), set in points and inches so the page you write on is the PDF you save. Its sizes are print measures (8pt reads as 10.7px), not screen steps, so a measured audit's off-token findings inside `.kc-sheet` are expected. Its boxes to tick are 24px to press at any size, and its fields are more; a blank inside a sentence is as tall as its line (WCAG 2.2, 2.5.8, inline), and on a phone those lines are set further apart.

## Depth

"Start wherever you are" under services (`.start`) is four stops, not cards: a small drawing, the situation, the usual first engagement from it as the one link (stretched over the whole stop), and what comes out. Every drawing is the same three joined blocks: gray strokes are what the visitor has (dashed where it is only an idea or unbuilt), green strokes are what the work adds (a plan, the rest of the build, a mended join with a check, a framed and documented whole); both are drawn at rest, so nothing waits on a script. The stops sit on one thin rail through the drawings' centers (a line down the left on a phone), joined and unnumbered, the drawing on a page-colored patch so the line never crosses it. `js/start.js` draws the green once when a stop first shows (after the block's own fade) and again on hover or focus, and hides it beforehand only when it can play it. The joined stops are GOV.UK's step by step navigation, and a small drawing that carries the meaning is from Stripe's and Linear's product diagrams. From Softeq (softeq.com) the site takes three content ideas and none of its look: taking work on at any stage, named engagement models each with when to choose it (the Knowledge Center's Ways to engage page, from neon1's own five), and case studies that state the engagement and open with highlight facts (`.case-facts`, the Knowledge Center's Engagement and Highlights facts). Its industry pages, logo walls, review carousels, and office lists were left out.

The landing's 1NEON screens are one snapping row (`.shots`, `js/shots.js`): native scroll and scroll snap, the middle screen at full strength and its neighbors dimmed by a view timeline (a class where the browser has none), previous and next buttons before the row, one dot per screen, and a polite status line. It loops by parking the first or last screen beside the current one with CSS `order`; no screen is copied. Taken from Embla (the loop), Swiper (centered slides), and Apple's and Linear's product pages (peeking, dimmed neighbors). Retake the screens (Home, a project's timeline, the phase board, updates, files; MATRIS on dev, cropped below the demo strip) when the portal changes, at 1040 by 624, light and dark. Dots sit above the row and arrows below it, and the row is sized from the small viewport so a whole screen and its controls fit under the bar on a phone held either way.

Work (`#work`) is four client cases that lead with their result, drawn (`.case-fig`; the fields are `figure_label` and `figure` in the corpus). Each card reads, top to bottom, label with the open arrow, the figure, the title, the role, and the need and the work (the figure and the opened study tell the rest). The figure is a before row and an after row, each a value and a track: an amount is a bar drawn to scale against the other (an svg whose width is its attribute, since the policy allows no inline style; at least 3px), a word is a block, the blocks of a row sharing the track equally. Both tracks start at one x in every card, the value column is one width that fits the longest value at 24px, and every figure is the same height; the before bar and blocks are gray and the after ones brand. The first time a figure is seen the before bar fills and then the after bar, once, on `--t-open`; reduced motion, motion off, and no script show them full. From 641px the four cards are two equal columns on a shared grid (`subgrid`, so titles and needs line up across a row; without it each card is its own column), and below about 820px the value sits over its track, because three word blocks and a value no longer fit side by side. Up to 640px they are one sideways row, each 82vw with the next peeking, from the page's 24px gutter to the gutter at both ends, with no edge fade, and under it one centered line of previous, four dots, and next (the 1NEON screens' own `.chip.arrow` and `.shots-dots`, with a taller target around each dot; `js/views.js`). Other work is an always visible ruled list under it, a title and then dates and kind at the right (under it on a phone), the whole row opening the link, and one closing link to all case studies. The idea comes from Stripe's customer stories (the number first), the dated one-line rows of Linear's and Vercel's changelogs, and Apple's product galleries (dots between two arrows).

A case's Knowledge Center page opens with the same figure under its title and summary (`caseFigure` in `scripts/knowledge-lib.mjs`, styled in `css/frame.css`, which both pages load), then its facts. Every page ends in Read next: cards of the page's kind, title, and the document's first sentence, three at most; a case offers its service and then the next client case, a service the case that shows it first. The case shelf's cards show each client case's headline result beside the PDF mark. From Stripe's customer stories (the number first, the product next) and Intercom's suggestions that follow the page.

Saga's chart is a strip of months (`scripts/saga-strip.mjs`) drawn at build from the dated rows under it, from the first row to the page's own month: a point at its date, a range as a bar, marks that would touch stacked upward, years under it, and "neon1 LLC formed" the one labeled point. Gray is what was there before neon1 LLC, green the work since, as in the landing's drawings. Its words are HTML on the same percentages (a gap svg's width attribute), so they stay 12px at any width, and a mark links to its entry in the list. A single day is drawn in its half-month's column (days 1 to 15, 16 to the end), so stacks stand straight; ranges and the formed mark keep their dates. The strip is one image to assistive technology, its marks are out of the tab order (the list says the same), and touch leaves them alone, since they are about 5px. Time drawn to scale is from GitHub's contribution graph and Observable's timelines.

A screen opens large in a `<dialog>` (`.shots-view`) over the case layer's scrim: one screen per page of a snapping row, each its own scroll box, so a zoomed screen pans by scrolling and only an unzoomed one hands a swipe to the row. A double press zooms to that point, a pinch or Ctrl with the wheel zooms freely to four times, a single press closes, and opening adds a history entry so Back closes it. Taken from PhotoSwipe (press to close, double press to zoom at the point, swipe only when fit), GitHub's image viewer (whole-page scrim, small controls at the edges), and this site's case layer (history, focus return).

On a phone the service cards are a wheel (`css/svc-motion.css`, `js/svc-motion.js`, `data-svc-motion="wheel"`): a drum the finger spins freely, and the shutter under it unrolls the drum into the plain list as one rigid belt and winds it back in, always turning into the page over the drum's top, landing on the first service. A side card comes to the front on its first tap; the front card opens its details. The shutter is the wheel's base: one button, a box with a service card's surface, border, corners and shadow, flush under the wheel, as wide as the card turned in just above it (`--shutter-w`: four zero-size marks at that card's corners, read where the browser places them under every transform above them, taken at the wheel's bottom line and measured once at rest; the card's offset from the wheel's left edge (`--shutter-x`) goes with it) and easing to a card's whole width in step with the belt, on the belt's own smoothstep (`cubic-bezier(1/3, 0, 2/3, 1)`), as the first card drops down the line, and back on roll-up, its top fading to nothing into the wheel's own fade (`--fade`, which goes to 0 in the list, where the box is whole a card's gap below the last card), with the bold arrow centered in it in the link green (`--brand`): down while they are a wheel (it opens down), up while they are the list. The whole box is the target (48px tall), `aria-expanded` follows the state, and the arrow turns with the unroll. Desktop shows the grid and has no shutter. Reduced motion, no script, a short screen, or a wider one get the plain list. Why, and the treatments it replaced, are in [design/motion.md](design/motion.md). Taken from iOS picker wheels (free momentum on a drum), Apple's product pages (restrained, physical motion), and Material's motion guidance (hierarchy first, motion that explains a change of state).

On a phone, or wherever there is no hover, Neo's round button (`shared/chat.js`, `shared/chat.css`) tucks below the screen edge while any page, or 1NEON's inner scroller, scrolls down, and returns on scroll up or within 64px of the top, so it never sits on the words being read. It needs 16px of travel to change direction, ignores the rubber band past either end, resizes, and the keyboard opening, and stays while Neo is open, the button has keyboard focus, or a badge shows on it. On a Knowledge Center document (`.kc-text`) it also stays away on the way back up, until the top of the page or the end of the text. A mouse on a wide screen is unchanged. Taken from Material's floating action button (hides on scroll down, returns on scroll up) and Safari's own toolbar. Separately, at every width and on every page that loads `shared/chat.js` (the site and 1NEON's public pages), the button never covers a visible field (input, textarea, select, contenteditable, not under 8px): a field within 8px of its resting place, read from its computed position and size, tucks it at once, and it returns once that place has been clear for 200ms, so fields passing under a scroll do not flicker it. A badge holds it against the scroll tuck but not against a field; an open window or keyboard focus holds it against both.

Every control in Neo's window has a 44 by 44px hit area on a phone or a touch screen, by its own box or an invisible `::before` that grows out from it without moving anything or touching a neighbor's; links inside a sentence are exempt (WCAG 2.2, 2.5.8). Its corners sit on the scale: the window 8, the field, send, and tools 10, the chips and badges pills.

Neo starts from where you are: on a Knowledge Center or blog document page its first starting question is about that page, built in `js/neo.js` from the page's h1 and its breadcrumb's section (never the address), and the other three stay; 1NEON and every other page keep the four standard questions. Taken from Intercom's page-aware suggested replies.

The landing layers by paint alone (`css/depth.css`): no motion, and nothing in print or forced colors. Its tokens are set per look: `--depth-edge` and `--depth-shade` under each section edge, `--depth-tint` for every other section, and `--depth-glow` behind headings. Cards take the two shared steps from `shared/neon1.css`, the same on the site, the Knowledge Center, and 1NEON: `--lift-1` at rest and `--lift-2` under a pointer or on the one thing to act on, over a surface a clear step lighter than the page (Sentinel `--surface` #FCFDFB light, #1A1412 dark). Each step is three layers (contact, near, far); dark looks light the top edge over a deeper black, in neon for the Matrix look. No one-off card shadows. What floats over the page (a product picture, a sign-in card, a dialog, a pop-up) takes `--lift-float` instead: the cards' gray on light, and on dark a glow in the theme's own accent, even on every side and fading to nothing 120px out. Light looks cast shadows. A shadow can't be seen on a near-black ground, so dark looks lift the surface and light its edge, in neon for Matrix. `data-depth` on `<html>` picks `layered` (in use), `edge` (shade and cards only), or `glow` (light without sheets). After the layered shadows measured on stripe.com and oxide.computer, and the faint radial light on linear.app, on 2026-11-24.

## The menu

The phone and tablet menu (the overlay at 1040px and under) is a column of separate cards over a scrim, each link its own card one spacing step apart (`--sp-2`; two between the section links and the places elsewhere), with its mark and arrow inside and every card at least 44px tall. The cards swing in from the top right corner at `--menu-ease` over .4s, alternating a 6-degree tilt, 45ms apart; a close plays the same motion backwards, last card first, in .25s. Less motion shows one 120ms fade, and the app's motion setting off shows no animation and cards at full opacity. The bar's logo and button are not part of the menu and never move.

Palette: a card is a vertical gradient from `--card-top` to `--card-bottom` (lit at the top), a 1px border in the brand color at .28 (full on hover and focus), and the deep shadow `--lift-deep` (a contact shadow and a long one, in `--deep-shadow-rgb`; pure black on dark looks). Matrix is always off-black with the rain's green (`--neon` text, `--mark` chevrons), whatever the mode, because the menu sits over the rain: the light mode's `--surface` is white, and the menu once read it. Sentinel uses its own surface and ink, the accent on hover and focus. Text holds 4.5:1 and icons 3:1 over both ends of the gradient in rest, hover, focus and current (measured from rendered pixels: labels 14 to 15.5 at rest, 5.9 to 17 on hover or focus). Sentinel softens that shadow: light is `0 1px 2px` at .06 plus `0 6px 18px -6px` at .16 in the ink-green; dark is `0 1px 3px` at .3 plus `0 6px 22px -8px` at .55 in black. Matrix keeps its deeper one. `--card-top`, `--card-bottom`, `--lift-deep` and `--deep-shadow-rgb` are the only additions to the scale.

Between the groups (the section links, the places elsewhere on neon1, booking a call) sits a line 2px thick (`--sp-0`) in the theme's accent at .7 (`--brand-rgb`: Sentinel green, Matrix neon), as wide as the cards' outer edges and centered in the 16px gap. It is a `::before` on each group's first card, so it adds no layout and the cards stay where they were; it measures 3.4:1 against the Sentinel light scrim, 5.4 to 7.9 on the others.

Prior art studied: the concept boards of 2026-12-15 (a stack of separate cards from the top right corner, a floating panel, and panes turning up out of a blurred scrim); only the first was kept.

## Contact

Left aligned like every section. The lead line comes first, then two lists that start on one line: from 1001px two equal columns with `--sp-7` between them (ways on the left, facts on the right), below that the ways and then the facts. The ways (`.ways`) are ruled rows like the code groups under products: the title at `--fs-lg` bold, one helper line at `--fs-sm` muted, at least 56px high, the whole row the target. The message form is the first row and unfolds under it at the column's width; the outbound rows carry the northeast arrow in the same right-hand column as the fold's arrow, drawn a little larger so its ink is as tall, with its ink's right edge on the column's edge. The sign-up row has two links (the title and the guide), so it is not a stretched target. The facts (`.fit`) are one fact to a line in a 96px label column, with no separator characters; adjacent facts that are only a link share one line. The layout follows the contact pages of Stripe and Linear (choose a way first, the details beside it) and the GOV.UK summary list (one fact per line). Without script the form row stays hidden and the rest work. `scripts/behavior.cjs` measures the columns, the label width, and the row heights.

## What this was built from

Said plainly, so it can be corrected:

- The landing page's layout, header, and hero sizes came from a measured study of ten admired sites (Stripe, Linear, Vercel, Oxide, Raycast, rauno.me, Family, Teenage Engineering, Arc, and Apple's MacBook Air page): their computed fonts, sizes, weights, headers and backgrounds at 1440 by 900.
- 1NEON's features came from a survey of open-source project, CRM, and wiki tools (68 searches, 765 repositories), chosen by what to reproduce or replace.
- Accessibility and navigation come from the adopted corpus standard, Design and accessibility (WCAG 2.2 AA, the Nielsen Norman Group heuristics, and the GOV.UK Design System).
- The type and spacing scales follow the shape of GitHub Primer, Radix, and Tailwind scales (a short named ladder, rem units, a 4px grid). Their current values are compared below.
- Checked against the live pages on 2026-11-22. GitHub Primer: type steps 12, 14, 16, 20, 32 and 40px, code 13px, and a size scale of 2, 4, 6, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48 and up (not a strict 4px grid); radius 3, 6, 12, full. Radix Themes: type 12, 14, 16, 18, 20, 24, 28, 35, 60px and space 4, 8, 12, 16, 24, 32, 40, 48, 64 (all multiples of 4). Stripe Apps: spacing 2, 4, 8, 16, 24, 32, 48, the same ladder as ours, with documented empty, loading, toast, and banner patterns that review.md follows. Linear: a theme comes from three variables (base color, accent, contrast) in LCH, which is the model for the open color work. Our scale sits inside all of these. None of them publishes a minimum touch target, so the 44px primary target comes from the corpus standard and Apple's guidance, and WCAG 2.2 AA itself requires only 24px.
- Also read: Snyk's survey of UI skills, the Design Clan guide, and the UX/UI Design Reviewer listing. They shaped how the skill is built: lean `SKILL.md` with trigger words in its description, long reference pages loaded on demand, explicit accessibility floors, severity-scored audits, and several copy options rather than one draft. A fourth page (LinkedIn) refused the fetch and was not read. Intercom's messenger, Linear's command menu, and the GOV.UK Design System informed placement and forms and were not re-fetched.
- Before this change, component sizes in both repos were written line by line, with a `--type` multiplier in 1NEON. That was ad hoc, not a system.

## Hero: "engineering for"

The Sentinel first screen is one lowercase line under the wordmark: "engineering for", then a strip of words: small businesses, teams, offices, teachers, students, parents, families, and "you" (`js/hero-for.js`, `.pitch-for` in `css/sentinel.css`). People words only; the services keep the domains. The strip is a looping row of words that turns by itself, leftward, each next word arriving from the right, a pause on each. The word in the middle is current: set larger (`--L`, 1.3 times today's size, less where "small businesses", 7.05em wide, would not fit a phone) and in full black. The others are today's size (`--f`) and fainter, and size and fade ease continuously with distance from the middle, so a word grows as it arrives and the farther a word is, the fainter; how many words show is the strip's width, and an edge mask lets them in and out softly. A two-word phrase stays on one line inside the strip. On a phone the strip is the line after "engineering for", the full content width; where the line has room (measured: the line, the longest word, and a neighbor's worth either side, 20.4em) it is on the same line, in a box as wide as the longest word and a neighbor to each side, and the words sit on the line's baseline.

You can swipe it, drag it with a mouse, scroll it sideways, or move it a word with the arrow keys (the strip is one focusable group named for what it does). It is native horizontal overflow with `scroll-snap-type: x mandatory` and `scroll-snap-align: center` on each word, so a touch has the platform's own momentum and settles with a word in the middle, and nothing about the physics is written here; the script repeats the words three times and, when the strip rests in the first or the last copy, moves it by one copy's width to the same word in the middle one, so it has no end and the current word always has words on both sides. A mouse does not scroll by a press, so a drag follows the pointer and, on release, goes on by the speed of the throw to the word it would stop at. The turning waits while a finger or pointer is down, and while someone is typing in the box, and takes up again about a second after. Reduced motion shows "you", does not move by itself, and still swipes. The page-scroll speed-up of the earlier hero is gone: a swipe on the strip and a scroll of the page are different gestures and the speed-up fought the swipe. Timing: it glides to the next word in 1.2s (ease in and out) and rests 2.4s on each; on "you" it rests three times as long (`YOU_DWELL`), then goes on. A word's size and fade ease with its distance from the middle (a smoothstep), and every neighbor of the middle word is at the resting size, with near edges kept where the boxes put them, so the gap on both sides of the middle word is the same (by ink, about .55 of the line's size on the phone's 24px).
Values on the first screen that are not --sp-* or --fs-* steps, each by measure and listed in the ui-audit's `site.offTokenAllow`: `--gap` (24px plus .17 of the line's size) between the wordmark and "engineering for", the strip and what follows, and the box and the links; the trims that put each box's edge on its letters (em of Figtree's measured ink: .047 above the lead and the links, .163 and .21 above the strip, .2 below it and below the links' descenders); the strip's words' .35em either side; the line's own size (a clamp on the screen's width); and the box's 3px focus ring. A snap to a step would move the ink, so these are held by the ink checks (behavior: "one room between its parts", "gaps either side") instead.


The first time "you" is in the middle, the box to say what you need opens (and stays open): a single line, "Describe what you need", which is not there before. It opens downward between the line and the links, its height and opacity eased over the slow motion duration with the menu's opening curve (`grid-template-rows` from 0fr to 1fr), so until "you" the links sit directly under the strip. The block stays centered in the hero while it opens, so it moves smoothly; the end state, which is what is judged, is centered by ink. Reaching the box before the words have come round takes the strip to "you" and opens it. Enter takes the words to the contact form's message through the section link (one history step), opens the fold by replacing the address, and centers the label and field in the room above the keyboard. A screen reader reads one static sentence (the words in the strip are `aria-hidden`) and nothing is live.

Centering is measured by ink, not by boxes. A line box has leading above the letters and descender room below them, so boxes that are centered can still leave more visible space on one side: on a phone the space above "neon1" was 11px more than the space below "portal" while every box measured 0px. The first and last lines are trimmed to what is seen: `text-box: trim-both cap alphabetic` on the wordmark (cap height to baseline) and `trim-both cap text` on each link (to the descent, which holds the descender of "portal" and the backslash). The links row is a flex container, which has no lines to trim, so its items are trimmed. Browsers without `text-box` use the measured offsets in `--tb-*` (in em of the element's own size; the `@supports` rule zeroes them where the trim works). Check by rendering: find the first and last rows with ink between the bar's bottom line and the hero's bottom line (`inkGaps` in `scripts/behavior.cjs`); the two gaps match to within 2px (the glyphs' own overshoot and the screenshot's rounding; usually one).
The behavior check that the gaps either side of the middle word match by ink uses 1px, and 1.25px on Linux (the pitch spacing check, 1.25px, is 1.5px there for the same reason). Headless Chromium on Linux has no subpixel text positioning: each letter's advance snaps to a whole pixel (a word's laid-out width differs from the unrounded scan's by up to half a pixel), so a word's drawn ink sits up to half a pixel off per edge. This was reproduced in the CI image (`mcr.microsoft.com/playwright`) as 48.25px against 47.00px; Mac keeps 1px. Trying to correct the end bearing for the rounded advance, or `text-rendering: geometricPrecision`, did not remove it.


Scroll speeds the words up: each scroll event adds speed in proportion to the distance moved, and the speed decays on its own (a time constant of 0.6 s), so a flick coasts and settles. No library.

Prior art studied: the rotating-word heroes of Vercel, Linear, and Stripe (a slow cross-fade of one word in a fixed slot); Apple's "for everyone" lines (people before products); the iOS date and time pickers (a focused item in the middle at full size, its neighbors smaller and fainter, settling by snapping); the CSS Scroll Snap module's carousel pattern (native `overflow-x`, `scroll-snap-type: x mandatory`, `scroll-snap-align: center`: the platform's momentum and settling, nothing hand-rolled); Embla Carousel's loop and autoplay behavior (a loop made by repositioning slides, autoplay that waits while the user interacts and resumes after), reproduced here with repeated words and a jump back to the middle copy; and the WAI-ARIA Authoring Practices carousel pattern (a named group with `aria-roledescription="carousel"`, arrow keys), which this follows for the group and the keys. A circular drum (a wheel of tilted words) was built and set aside: it could not be swiped, and its neighbors collided with the lines around it at phone widths.

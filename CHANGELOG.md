# Changelog

Versions follow [Semantic Versioning](https://semver.org).

## v0.1.0 (unreleased)

- ui 0.3.23: brings back what 0.3.13 to 0.3.22 and neon1.tech changed without a commit here: the panel's shared pieces (rows, inputs, links, the (i) and its note), and the sessions and preferences switches. Those two carry the time they were picked, so the newest choice wins on every neon1 host, an off written without a time always counts, and turning preferences back on restores the shared look
- ui 0.3.12: in Settings, the light preview of a theme with effects (Matrix) no longer glows; the glow is the dark side's alone
- ui 0.3.11: opening Settings no longer shifts a page sideways by a scrollbar's width on Linux and Windows. The scroll lock reserved a gutter even on a page that had no scrollbar; it now gives back only the width the lock actually freed
- `@neon1llc/credits` 0.5.0: the owner can add to the free pool for a set time; the store reads the addition beside the pool, and the usual ceiling applies when it can't
- ui 0.3.10 (0.3.9 was already published): the settings backdrop blurs the page so it steps back on a dark page too (R06); the per-site switch reads "use these settings only on <product>" (R08), one line at 375px at every Controls step, two clean lines at 320px

- tokens 0.1.27: the desktop size is 1.25 times, and width steps stop at 1280px so laptops keep their layouts
- tokens 0.1.26: `./tools/desktop-scale.mjs` makes the desktop interface 1.25 times its written size (px to rem, a larger root, width queries to match), as a Vite plugin and a function for static builds. Phones and print are unchanged
- tokens 0.1.25: a light side of a theme with an effects layer (Matrix) reports color-scheme dark on the root, which owns the canvas, scrollbars and overscroll over the always-dark rain, while the body and everything on it keep the light scheme (0 px difference on the live site)

- `@neon1llc/ui` 0.3.9: Settings writes bright in lowercase, its own name
- `@neon1llc/portal` 0.1.3: `./keys` (focus rings only for the keyboard, and focus put back when its control goes away) and `./passkey` (Cognito passkey prompts), until now copied in each portal
- tokens 0.1.24: the menu's third lift (--lift-deep) and its shadow ink (--deep-shadow-rgb) come per side from pairs.css (dark black, Matrix's effects layer firmer) instead of theme-name rules in neon1.css; the wordmark ne scale keys on the effects layer; neon1.css names no theme

- ui 0.3.8: the settings dialog lands on whole pixels: line-heights are px tokens (--lh-xs/ui/md) instead of unitless ratios, title and legend rows are whole, slider ticks snap to the pixel, preview chips split in whole columns, the radio inputs sit at 0,0, the dialog's width and max-height round to even pixels, the use-here row is 45px so its content centers on whole pixels

- `@neon1llc/ui` 0.3.7: opening Settings gives a classic scrollbar's width back as padding (no sideways shift), and Escape in the dialog stops there, so no menu behind it closes
- `@neon1llc/tokens` 0.1.23: the dark side of every pair applies on screen only (`@media not print`), so a page prints in the product's light colors whatever the look
- `@neon1llc/tokens` 0.1.22: every theme side carries `--lift-1` and `--lift-2` (the two depth steps: contact shadow on light, lit edge on dark, glow on Matrix dark) and `--dark` (0 or 1, for a value light-dark() cannot take), so a product no longer names themes for depth or dark-only spacing
- `@neon1llc/tokens` 0.1.21: every theme side carries `--sel-arr`, the arrow a browser-drawn select shows, in that side's accent (a data URI cannot read a custom property)
- `@neon1llc/tokens` 0.1.20: every theme side, Matrix included, states its `color-scheme` (light or dark by mode), so a product without the effects layer gets `light-dark()` and native controls right without setting it itself
- `@neon1llc/tokens` 0.1.19: JetBrains Mono has a stand-in font (Menlo scaled to its width and line metrics) in the `--mono` stack, so Matrix text keeps its boxes while the font loads (no layout shift).
- `@neon1llc/tokens` 0.1.18: the Figtree stand-in font matches Figtree's width at weight 400 (size-adjust 100.3%), and the rain controls (`.rainctl`) follow Controls and keep a 44px hit area at every size.
- `@neon1llc/tokens` 0.1.17: the portal frame (`.top`, `.side`, `.tabbar`, `.menu`) and the site's `.n1-bar` are a controls scope.
- `@neon1llc/tokens` 0.1.16 (ui 0.3.6, no change): every `dialog`, `[role=dialog]` and `[popover]` is a content scope; `[role=menu|menubar|tablist|toolbar]` is a controls scope; `.btn` and `.icon-btn` count as controls inside content
- `@neon1llc/tokens` 0.1.15 and `@neon1llc/ui` 0.3.5: both sizes run 50-150% (a stored content size above 150 becomes 150). Controls scale type and spacing as well as boxes: `[data-ctl-scope]` and the controls inside content re-declare `--fs-*`/`--sp-*` times `--ctl-user`; `--ctl-k` is `--view-k` times `--ctl-user`. The settings dialog carries `[data-scale-exempt]` and takes neither size. The controls/content classification is in docs/DESIGN.md
- `@neon1llc/ui` 0.3.4: the settings dialog draws every corner from the radius scale (the dialog `--r-lg`, its controls `--r-md`, previews `--r-xs`, tracks and toggle `--r-pill`) and its small insets from `--sp-*`
- `@neon1llc/tokens` 0.1.13 and `@neon1llc/ui` 0.3.3: size is two settings. Controls (`--ctl-user`, 50-150%) and content (`--content-user`, 50-200%), steps of 10; the old single size migrates to controls. Content scales the type and spacing a content container (`main`, `[data-content]`) reads; the root `--fs-*`/`--sp-*` stay at base (`--fs-*-0`, `--sp-*-0`) so bars and menus never move; controls inside content put the base back. Cookie `theme.mode.ctl.motion[.cNNN]`
- `@neon1llc/ui` 0.3.1 and 0.3.2: the site's dialog reads "site settings" and "only on site"; the first paint reads only `look.js` (names, size steps, effects and blend flags), so the six-theme palette table (`pairs.js`) loads with the settings dialog and the entry is about 2 KB gzipped smaller
- `@neon1llc/tokens` 0.1.11 and `@neon1llc/ui` 0.3.0: a theme is only a palette filling one set of role tokens. Sentinel and Matrix pin their exact palettes; Matrix's rain, glow and mono type are an effects layer (`data-effects="matrix"`); `data-rule` marks the themes that draw the accent blend. Settings dialog: eases in and out, a 75–150% size slider in 12.5 steps, previews that show each theme's own ground, surface, ink and accent, "<product> settings" and "only on <product>" wording, and `gear.js` so a page can draw the gear without loading the dialog. New `theme-lint` check that fails when theme-name references grow.
- `@neon1llc/tokens`, `@neon1llc/ui` and `@neon1llc/portal` packages
- `@neon1llc/credits` 0.3.1: calls that start at the same moment share one guarded record of open holds, so together they can no longer set aside more than the balance
- `@neon1llc/credits` 0.2.0: free allowance $0.75 a month and pool $15, top-ups $5/$10/$20/$50 or any whole dollar from $5 to $500 (`validTopUp`)
- `@neon1llc/credits` 0.1.0: at-cost AI credit ledger, break-even top-up quotes, metering and a zero-margin report

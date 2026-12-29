# @neon1llc/portal

The portal's layout chrome as slots: `Shell`, `Side` (the menu), `Top` (the bar), `Content`, `TabBar`, with `MenuList`, `MenuRow`, `MenuSep`, `Scrim`, `SkipLink`, `TopOverflow`, and the menu's arrow keys (`menuArrows`). Each part draws the markup and class names an app's stylesheet already styles, and takes what goes inside from the app. Nothing here knows an app's data, router, theme names or assistant. React is a peer dependency; the package ships TypeScript source for bundlers such as Vite.

Prior art: shadcn/ui's Sidebar (provider, sidebar, menu, menu button as a composition of parts) and Radix's `Slot` / `asChild` (a row renders onto the app's own link instead of a tag of its own).

## What the app supplies

- **Rows:** any `MenuRow`s, by role, with optional `badge` and `MenuSep` group headings. `current` sets `aria-current="page"`. `asChild` puts the row on a router's link.
- **Context switcher:** the `switcher` slot at the top of the menu; nothing is drawn without it.
- **Top bar:** `brand`, `menuButton`, `crumbs`, then the bar's controls as children in order (messages, a next-session chip, search, display, notifications, profile), each optional. Wrap the ones that can wait in `TopOverflow` to fold them into one disclosure on phones.
- **Assistant:** no slot. An app that has one renders it beside the frame.
- **Look:** `look` is the app's own name for it, set as `data-look`; colors come from the app's CSS variables.

## Reading, focus, print

Only root attributes on `.shell`, drawn by `portal.css`: `data-text` (18, 20, 22, 24), `data-motion="reduce"`, `data-contrast="high"`, `data-print`, `data-focus`. With none set the markup is the plain frame. Focus mode hides and inerts the menu, bar and tab bar and draws the app's `exit` first, so it is the first stop.

## Keyboard

`SkipLink` first; Up, Down, Home and End move through the open menu's links (`menuArrows`, which leaves listboxes, menus, radio groups, tab lists and anything marked `data-portal-own` to their own keys); the stylesheet gives the menu's and tab bar's targets 44px; no state depends on hover.

`keyboardRings()` (`./keys`), called once at start, shows focus rings only while someone moves by keyboard (`html[data-keys]`, read by `neon1.css`) and puts focus back when the control that held it is disabled or removed.

## Passkeys

`passkeyAssertion` and `passkeyCreation` (`./passkey`) turn Cognito's request options into the browser's passkey prompt, and its answer into the JSON Cognito expects.

## Shared pieces

- `./out-link`: `OutLink`, a link that leaves. It opens in a new tab and keeps the arrow (drawn by `neon1.css`) with its last word.
- `./roll-button` with `./menu.css`: `RollButton`, a round menu button that rolls its name out on the first press and acts on the second.
- `./ink-center`: centers each menu icon by what it draws, not by its box.
- `./rowcut`: the row height that has a scrolling menu's edge cut a row through the middle.
- `./edge`: on an iPhone the page holds still and the body scrolls inside it.
- `./card-grid`: Home's card packing, moves, and sizes.
- `./load-line` with `./load-line.css`: the top bar's bottom line as a loading bar. `createLoadLine()` takes `begin()`, `track(piece)`, and `done()`; `<LoadLine>` draws it.

## Walkthroughs

`@neon1llc/portal/walkthrough` plays guided walkthroughs on an app's real screens: a cursor that clicks and types, a line of narration, and a bar with pause, speed, and chapters. Import `./walkthrough.css` beside it.

- **`Player(host, show, { at, alone })`** runs a `Show`, a list of sections written as steps (`s.click`, `s.type`, `s.say`, `s.cover`). `alone` plays one chapter, after setting up the ones before it out of sight.
- **`Host`** is all it needs from the app: move, save and restore the data, and read the screen again. `pace` sets how fast 1x plays (0.7 is 30% slower), typing, pointer, and pauses alike.
- **Framing** (`framing.ts`) is a rule, not something a script sets. Before the cursor moves, the page settles so that the thing used, its label or question, the card around it, and its result are in the clear part of the screen; if they don't all fit, the thing used comes first. Nothing scrolls when it all shows. When a result lands out of sight, the view follows it and stays long enough to read. A step can name its result (`s.click(target, after, see)`); `Host.scene` names an app's own question text.
- **`s.think(text, on?)`** shows what the person is thinking in a box near the cursor, under their name. With `on`, the view and the cursor go to that thing first. The box covers neither the thing used, nor what it is about, nor its result. No caption is replaced sooner than it can be read, at 20 characters a second.
- Each step sends a `live-step` event whose `faults()` lists what a visitor couldn't see of it, for the app's browser check.
- **`LiveBar`** draws the controls, the Start and end cards, and the list of walkthroughs. `MailWindow` and `fakePasskeys` are the pretend mail and passkey prompt.

The app supplies sample data that never leaves the page, and a browser check that plays every walkthrough. bright's is `scripts/walkthroughs.mjs`. The behavior comes from 1NEON's walkthroughs.

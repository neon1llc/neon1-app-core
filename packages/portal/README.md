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

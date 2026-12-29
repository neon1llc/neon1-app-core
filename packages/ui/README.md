# @neon1llc/ui

Headless interface parts shared by neon1 applications. React is a peer dependency. The package ships TypeScript source, for bundlers such as Vite.

- `fitRoom(top, visibleBottom, bars)`: how tall a menu starting at `top` can be.
- `useMenuFit(ref, open)`: while open, keeps `--fit` on the menu at the room under it. A stylesheet caps the menu's height with `max-height: min(var(--fit, 70dvh), 560px)`.
- `useTapOutside(ref, open, close)`: closes on a tap or click outside the box; a swipe that starts outside scrolls the page and leaves the menu open.
- `scroll` (no framework): a scroll spot per history entry, kept through Back, Forward, reload, and a tab brought back from memory. `useScrollEntry` in `scroll-react` is the React side. A product says which entry is on screen and where it opens.

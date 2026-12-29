# neon1-app-core

The shared design and app code behind [neon1.tech](https://neon1.tech), the [1NEON](https://github.com/neon1llc/neon1-1NEON) portal, and neon1's other apps. One change here reaches all of them.

It's public so you can read how neon1's products share a design. The packages are published to GitHub Packages, privately, for neon1's own apps.

| Package | What it holds |
|---|---|
| [`tokens`](packages/tokens) | Colors, type, spacing, the shared styles, the email layout, and the checks that keep each product to them |
| [`ui`](packages/ui) | The settings dialog, saved preferences, and scroll memory |
| [`portal`](packages/portal) | The menu, bar, and tab bar of a signed-in app, and the guided walkthrough player |
| [`credits`](packages/credits) | A ledger for AI credits, sold at cost |
| [`signup-guard`](packages/signup-guard) | Which email addresses may not sign up, from public lists and the owner's own |

## Run it

You need Node.js 24.

```sh
npm ci
npm run lint
npm test
```

## Layout

- `packages/`: one folder per package, each with its own version and tests.
- `docs/`: [the design](docs/DESIGN.md), and why its values are what they are.
- `scripts/`: how the color pairs are worked out.

## Source

This is a published copy. neon1 works in a private repository and refreshes this one from its `main` branch, so a change made only here is overwritten.

Copied December 29, 2026: credits 0.6.0, portal 0.5.1, signup-guard 0.1.4, tokens 0.1.55, ui 0.3.41.

## Read more

- [Changelog](CHANGELOG.md)
- [How neon1 is built](https://neon1.tech/knowledge/company/architecture/)
- [Report a security problem](SECURITY.md)

## License

Source-available. Code is under [FSL-1.1-ALv2](LICENSE-CODE), and written text under [CC BY-ND 4.0](LICENSE). The neon1 brand marks are reserved. Keep [NOTICE](NOTICE) with every copy.

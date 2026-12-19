# Demo illustration

Renders the product illustration used in the docs (`codeclarity-doc/docs/images/demo_illu.png`) from the current UI, so it stays up to date.

```sh
node_modules/.bin/playwright test -c playwright.marketing.config.mjs
```

1. `capture.shot.mts` signs in with the Dashboard's e2e mocks (plus fuller sample data) and screenshots the Dashboard and three of its cards at 2x into `out/`.
2. `compose.shot.mts` lays them out with `composition.html` (browser frame, floating cards, transparent background) and writes `out/demo_illu.png`.

Copy `out/demo_illu.png` into the docs repo. To change the layout, edit `composition.html` and run the command again; the render takes a few seconds.

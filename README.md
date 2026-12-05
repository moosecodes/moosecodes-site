# moosecodes.net

The portfolio landing page at [moosecodes.net](https://moosecodes.net): an intro and a card
for each project. A static [Astro](https://astro.build) site with no backend, no tracking
and no cookies.

```
npm install
npm run dev          # http://localhost:4321, with a theme switcher in the corner
npm run check        # type check, lint, data tests, build, accessibility + CSP + link checks
```

## Content

Everything on the page comes from two files:

- `src/data/projects.ts`: the projects. Add one, reorder them (`order`), or put one live
  (add `liveUrl`; until then its card shows only the Source link). Screenshots go in
  `src/assets/projects/`; they're converted to AVIF/WebP at the sizes the page needs.
- `src/data/site.ts`: your name, pitch, bio and links. Anything still wrapped in
  `placeholder(...)` is highlighted in `npm run dev`, and the Deploy workflow refuses to
  ship it.

## Themes

Four themes, each with a light and a dark mode that follow the system setting:
**editorial**, **terminal**, **bold** and **warm**.

- Compare them: the switcher in `npm run dev`, or `?theme=terminal&mode=dark` on any URL.
- Pick the production theme: `DEFAULT_THEME` in `src/config.ts` (one line).
- Every color, font, radius, shadow and spacing value is a CSS custom property:
  the names are in `src/styles/tokens.css`, each theme's values in `src/styles/themes/`.
  Components (`src/styles/base.css`) use only the variables.

## Checks (CI runs all of them)

| | |
|---|---|
| `npm run typecheck` | `astro check` (TypeScript strict) |
| `npm run lint` | ESLint, including the jsx-a11y rules for `.astro` files |
| `npm test` | Data file: unique slugs and orders, well-formed https Live/Source URLs, images exist with alt text |
| `npm run test:a11y` | On the production build: axe (WCAG 2.2 AA) in all 4 themes × light/dark, the production CSP with no violations, every local URL on the page loads, no horizontal scroll at 360 px |
| `deploy/tests/*.test.sh` | The deploy scripts, every branch, in a throwaway container |

## Deploying

Push a `vX.Y.Z` tag. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for first-time setup,
rollback and manual deploys.

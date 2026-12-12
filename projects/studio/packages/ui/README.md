# @microeinhundert/studio-ui

A design system and a kit of Effect UI primitives (`@effect/ui`, `@effect/ui-kit`): tokens, base styles, breakpoints and generic primitives such as buttons, dialogs, sheets, toasts and gestures. It is reusable by any Effect UI application. Private: it is not published.

## Usage

Import a primitive from the package:

```ts
import { Button } from '@microeinhundert/studio-ui';
```

An application restyles the kit by overriding the tokens' custom properties.

## Reference

The tokens stylesheet ships one such override, the chat theme: `.chat` beside `.tokens` on the document root draws the kit flat on a chat host's own surfaces (no glass, sheen or drop shadow, the system font, pill buttons through `--radius-button`) in the host's dark theme, and `.chat.light` in its light one.

### Entries

- `.`: every primitive, from the barrel `src/app/ui.ts`.
- `./tokens.module.css`, `./base.module.css`, `./breakpoints.module.css`: the stylesheets of those names as CSS modules (class maps with generated typings). A stylesheet is loaded by its own path: the Site's document takes the token and base classes, and its stylesheets name the breakpoints with `@value … from '#breakpoints'`, which the CSS pipeline resolves to this entry.
- `./testing`: the class maps of the primitives whose classes a test of another package looks for in a rendered page, from `tests/helpers/testing.ts`. A primitive's class map is no part of its public surface, so it is not in the barrel.

## Development

The package's tests run in happy-dom, except the suites that need a real browser, which run in Playwright's headless Chromium: install it with `npm run browsers:install --workspace=@microeinhundert/studio-ui` before running them. Naming rules and how a suite becomes a browser suite are in [`AGENTS.md`](AGENTS.md).

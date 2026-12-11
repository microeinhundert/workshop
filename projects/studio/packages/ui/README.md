# @microeinhundert/studio-ui

A design system and a kit of Effect UI primitives (`@effect/ui`, `@effect/ui-kit`): tokens, base styles, breakpoints and generic primitives such as buttons, dialogs, sheets, toasts and gestures. It is reusable by any Effect UI application. Private: it is not published.

## Usage

Import a primitive or a stylesheet by its module:

```ts
import { Button } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
```

An application restyles the kit by overriding the tokens' custom properties.

## Reference

The tokens stylesheet ships one such override, the chat theme: `.chat` beside `.tokens` on the document root draws the kit flat on a chat host's own surfaces (no glass, sheen or drop shadow, the system font, pill buttons through `--radius-button`) in the host's dark theme, and `.chat.light` in its light one.

## Development

The package's tests run in happy-dom, except the suites that need a real browser, which run in Playwright's headless Chromium: install it with `npm run browsers:install --workspace=@microeinhundert/studio-ui` before running them. Naming rules and how a suite becomes a browser suite are in [`AGENTS.md`](AGENTS.md).

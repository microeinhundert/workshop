# @microeinhundert/studio-ui

A design system and a kit of Effect UI primitives (`@effect/ui`, `@effect/ui-kit`), reusable by any Effect UI application. The Studio Site builds its pages on it and bundles it into the Worker and the browser bundle. An application restyles the kit by overriding the tokens' custom properties. The tokens stylesheet ships one such override, the chat theme: `.chat` beside `.tokens` on the document root draws the kit flat on a chat host's own surfaces (no glass, sheen or drop shadow, the system font, pill buttons through `--radius-button`) in the host's dark theme, and `.chat.light` in its light one.

## Naming

A stateful primitive exports one object named after it (`Motion`, `Toasts`), since the house rules forbid namespace imports. A view names the kit's parts it gets after the kit component (`dialog` of `Modal`, `alertDialog` of `AlertModal`, `drawer` of `Sheet`), a parent names its messages for a child's requests after the child (`RequestedOpenModal`, `RequestedCloseSheet`, `ConfirmedDeleteAlert`), and a mount is named for what it does, in the imperative (`TrackZoomGestures`, `FollowSlides`).

## Browser suites

happy-dom computes no styles and has no popover API. A suite that needs a real browser (the popover API the kit's `Dialog` and `Drawer` open in, real focus and layout, or a default action a listener must cancel, such as following a link) keeps its name and place in the test layout and is listed in `BROWSER_SUITES` of `vite.config.ts`, which runs it in Playwright's headless Chromium. Install the browser with `npx playwright install --only-shell chromium` before running them.

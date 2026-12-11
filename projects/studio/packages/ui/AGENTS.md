# studio-ui: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md), the Studio's [`AGENTS.md`](../../AGENTS.md) and the Site's [`AGENTS.md`](../../apps/site/AGENTS.md), which govern this package's code. Which kit component each primitive builds on is in [`.agents/rules/effect-ui.md`](../../.agents/rules/effect-ui.md).

## Naming

- A stateful primitive exports one object named after it (`Motion`, `Toasts`), since the house rules forbid namespace imports.
- A view names the kit's parts it gets after the kit component (`dialog` of `Modal`, `alertDialog` of `AlertModal`, `drawer` of `Sheet`).
- A parent names its messages for a child's requests after the child (`RequestedOpenModal`, `RequestedCloseSheet`, `ConfirmedDeleteAlert`).
- A mount is named for what it does, in the imperative (`TrackZoomGestures`, `FollowSlides`).

## Browser suites

happy-dom computes no styles and has no popover API. A suite that needs a real browser (the popover API the kit's `Dialog` and `Drawer` open in, real focus and layout, or a default action a listener must cancel, such as following a link) keeps its name and place in the test layout and is listed in `BROWSER_SUITES` of `vite.config.ts`, which runs it in Playwright's headless Chromium.

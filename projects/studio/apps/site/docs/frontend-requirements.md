# Frontend requirements

Read this before adding or moving a page, a component or a stylesheet, or changing a chat card. The Site's frontend is Effect UI (`@effect/ui`, `@effect/ui-kit`) on the primitives of [`@microeinhundert/studio-ui`](../../../packages/ui/README.md); the headline rules stay in [`AGENTS.md`](../AGENTS.md).

## Components

- One component per file; a file may hold several components only when they share the same name prefix (`ViewerStage` and `ViewerStageArrow`, `house/component-name-prefix`).
- A view function takes the builders `h` and at most one `options` object typed by an `…Options` interface, the shape of the kit's own (`Button(h, { element, props, onPress })`): `props` for the data it shows, `on…` for the messages it sends, `element`, `key`, `parts` and named content, never a positional parameter after `h`; so does every helper that takes `h` first (`house/view-function-options`). Named content is typed `const C extends View.Children<Msg>` and passed whole to `.children(…)`; a single node may be typed `View.Content<Msg>`, whose requirement defaults to `never` so nothing is erased (`alert-modal.ts`, `setup-step.ts`, `viewer-stage.ts`).
- A stateful component (`Html.component`) is a directory `<c>/` of file kinds (`house/component-file-kind`): `<c>.ts` (definition, `update`, `view`, Commands, Mounts), `<c>-messages.ts` (every schema of the directory lives here), `-state`, `-props`, `-queries`, `-stand-in`, `-<part>.ts` (the views of one part, `<C><Part>`) and `<c>.module.css`. A stateless view is one file plus its stylesheet.
- UI modules (`ui/`) render and wire events; business logic (labels, counts, states, URLs, validation) belongs in the feature's `lib/` or `model/` and is unit-tested there.

## Pages

- Pages follow the URL, not the feature. A page is a component directory `<name>-page/` in the folder of its URL's static segments under `src/pages/` (`src/pages/groups/group-page/group-page.ts` for `/groups/:draftId/:requestId`), its component `<Name>Page`. The directory departs on purpose from the one file per route of "Organizing an app" in `node_modules/@effect/ui/AGENTS.md`, because a stateful component is a directory of file kinds.
- Two routes render the page of another: `/` renders `LibraryPage` of `src/pages/library/`, `/actions/connection` renders `ConnectionPage` of `src/pages/connect/`.
- A page imports features, shared components, queries and the route table `StudioRoute` (`src/shared/model/routes/studio-route.ts`); only the app shell (`src/app/`) and the tests import a page, and a page never imports another.
- Checked by `house/page-placement` (names, the page a directory's root module defines, a page's imports), the `src/pages` layer of `site/hexagonal-architecture` (layer order) and `tests/tooling/architecture.page-folders.test.ts` (each route's page folder is its URL's static segments, which a lint rule cannot see without the route table).

## Chat cards

`DraftCard`, `ResultCard` and `SnapshotCard` show what their tool result holds and never the state a draft is in or who it waits for, and carry no status chip, since a card in the chat is a snapshot that goes stale when the draft moves on. A draft card offers only the steps its result's draft asks the user for: the upload of its scene and person through their own pictures (`photos`), of a requested reference photo (`upload`) and the choice of its mode (`modes`). The per-image note of the result card (`ResultCardNote`) says only what that image is doing. Their headers show no raw draft or request ID, and the preview of a result card's image opens its result page as its Details button does.

## Styling

Design tokens (color, typography, spacing, radius, elevation, motion) are CSS custom properties in one shared tokens stylesheet. Each component styles itself with a real CSS module (`<component>/<component>.module.css`) in its own directory that uses only token variables, never raw values. Class names are type-checked through generated typings, and the same scoped names apply to the server render and the browser bundle. Stylesheets reach the page through the platform (`<link rel="stylesheet">` with the CSP nonce, asset URLs from the build), not hand-written style plumbing.

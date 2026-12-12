---
description: Which @effect/ui-kit component or @microeinhundert/studio-ui primitive to build on before hand-writing a widget, motion, notification or form validation in the Site or @microeinhundert/studio-ui.
alwaysApply: false
---

# Effect UI kit

This is the Studio's rule on top of the repository's [`effect-ui` rule](../../../../.agents/rules/effect-ui.md): the root rule lists the kit's components and their jobs, this one maps them to the primitives of `@microeinhundert/studio-ui` and records their status.

`@effect/ui-kit` is Effect UI's kit of headless, accessible components, installed (pinned) in `@microeinhundert/studio-ui` and the Site and allowed in both by their architecture (`projects/studio/packages/ui/tooling/architecture.ts`, `projects/studio/apps/site/tooling/architecture.ts`). Treat it as the **first source** for any interactive widget: before writing a component, mount or helper for one of the jobs below, build on the component named for it. Its source is the reference (`node_modules/@effect/ui-kit/src/<Component>.ts`), with `node_modules/@effect/ui-kit/AGENTS.md` and `node_modules/@effect/ui-kit/ai-docs/` for how a headless component composes, mounts and server-renders.

Wrap a kit component once in `projects/studio/packages/ui/src/shared/ui/` (as `modal/modal.ts` wraps `Dialog`), in the Studio's terms and styles, and have the Site use the primitive. When you adopt a kit component, move its row below to **In use** and name the primitive.

## Components

- **`Button`**
  - Job: A pressable control with its pressed and disabled states
  - Studio status: **In use** through `button/button.ts` (`ButtonControl`) and `icon-button/icon-button.ts` (`IconButton`).
- **`Dialog`, `AlertDialog`, `Drawer`**
  - Job: Modal dialogs, confirmations and sheets in the top layer
  - Studio status: **In use** through `modal/modal.ts` (`Modal`), `alert-modal/alert-modal.ts` (`AlertModal`) and `sheet/sheet.ts` (`Sheet`). `ModalPanel` takes `props: { isWide: true }` for a form of many fields, a wide dialog that docks to the bottom of a phone as a sheet; the Snapshot Finder's search and filters dialog (`SnapshotFilterDialog`) is one, a modal and not a `Sheet` since its focus must stay inside (AC-22). `Sheet` takes an optional `onEscape`, the message Escape sends instead of `onClose`, so a sheet inside a dialog, as the lightbox's details are, lets one Escape close the dialog. `Modal` and `Sheet` take an optional `key`, passed to the kit's `Dialog` and `Drawer`, so a scene can tell them apart: `childEmit` reaches a `Dialog` and a `Drawer` unkeyed, as they are different components, and needs a key only when one parent holds two `Modal`s or two `Sheet`s (`childEmit(Dialog, '<key>', DialogEvents.RequestedClose({ reason: 'escape-key' }))`). The lightbox keys its dialog and its sheet (`LIGHTBOX_ID` and `LIGHTBOX_SHEET_KEY` in `snapshot-lightbox-messages.ts`) so its tests address them by name. To test an `AlertModal` in a scene, click its trigger, then `expectMount(InertPage({ open: true }))` before the next step (a scene fails on a mount nothing acknowledged), find the dialog with `HtmlLocator.role('alertdialog')` and give the confirm and keep buttons ids a `Locator.attr('id', …)` finds: `snapshot-collection-tools.scene.test.ts` (confirm sends the page's event, keep sends none, `expectNone()`) and `group-page.scene.test.ts` (the dialog opens inert).
- **`Toast`**
  - Job: Transient notifications with a provider, timeouts and announcements
  - Studio status: **In use** through `studio-toasts/studio-toasts.ts` (`StudioToasts`, `Toasts.show`), whose provider `StudioApp` holds around every page; a toast tells a `success` (which closes itself after four seconds), a `progress`, an `undo` (the Snapshot Finder's rejection, with an Undo button whose press `StudioApp` hears as `PressedToastUndo`) or a `failure`. A message is sent to the provider only from a component below it: `Component.Shared` requires the sender to sit under the provider it sends to, nothing checks that before run time, and a page that renders its own provider and sends to it from its own `update` fails only in a scene test or the browser. `StudioApp` renders the provider, so a page's toast goes out as an event its parent maps (the undo toast of the Snapshot Finder is routed through `StudioApp`). Failures beside an action stay in that action's live-region paragraph. A write to the clipboard is a `Clipboard` service (`clipboard/clipboard.ts`, with `layerBrowser`, built on the `layerFrom(read)` seam a test scripts a missing or refusing clipboard through) reached from a `Command.Service`, which answers with the outcome the page toasts.
- **`VirtualList`**
  - Job: Long lists and grids that draw only the items near the viewport
  - Studio status: **In use** through `virtual-grid/virtual-grid.ts` (`VirtualGrid`, square cells), which `ImageGrid` of the Site draws each section's tiles on, and `justified-virtual-grid/justified-virtual-grid.ts` (`JustifiedVirtualGrid`, rows of one height whose cells keep their aspect ratio, cut by `justifiedRows` at the width `MeasuredWidth` measures).
- **`Form`**
  - Job: A `<form>` that submits its named fields as a message, without validation by the browser
  - Studio status: A file download is not a form: the kit's `Form` always prevents the native submit and `house/prefer-kit-form` bars a raw `h.form`, so a control that saves a file is an anchor with `download` (or `Router.Load` from a key such as `D`), as the snapshot lightbox's Download section is (`snapshot-lightbox-download.ts`). **In use** through `form/form.ts` (`Form`) for every form but the connection key form: the disconnect row and the Snapshot Finder's search form, each still working without JavaScript through its `action` and `method`, and the group-addition dialog's form, which only exists once JavaScript opens the dialog. `house/prefer-kit-form` reports an `h.form` drawn without the kit's `root` part. The kit's form logs every named field of a submit unredacted, so a form with a secret control that must keep its `name` for the post without JavaScript stays a plain `h.form` with an exemption in its package's lint config (the connection key form, `SITE_EXEMPTIONS` in `projects/studio/apps/site/tooling/lint/site-exemptions.ts`).
- **`Popover`, `Positioning`, `Tooltip`, `PreviewCard`**
  - Job: Non-modal floating surfaces placed against a trigger or a point
  - Studio status: **Ready** for the first floating panel or tooltip. Modal surfaces stay on `Modal`, `AlertModal` and `Sheet`.
- **`Menu`, `ContextMenu`, `Menubar`**
  - Job: Action menus, context menus, submenus, typeahead
  - Studio status: **Ready** for the first "more actions" or right-click menu.
- **`Select`, `Combobox`, `Autocomplete`, `Typeahead`, `ListNavigation`**
  - Job: Custom single-choice pickers, searchable pickers, roving focus
  - Studio status: **In use** for `Select` through `select/select.ts` (`SelectControl` of `@microeinhundert/studio-ui`: a labelled trigger that opens a glass popup of choices, with the kit's keyboard, an icon in front of the trigger, the chosen value a hidden form value under its `name`, the empty-string choice mapped to a value of its own since the kit counts `''` as no value, and the popup not modal so a select inside a dialog leaves the dialog's focus and dismissal alone); the caller owns `open` and `value` (a screen with several selects keeps one open choice in its Model, as `SnapshotFilterDialog` does) and a native `<select>` is not used. **Ready** for `Combobox`, `Autocomplete`, `Typeahead` and `ListNavigation` at the first picker that searches.
- **`Tabs`**
  - Job: Tab lists switching panels inside one page, with roving focus
  - Studio status: **Ready** for the first in-page panel switch. A choice between pages (the library's All / Favorites) stays links with `aria-current`.
- **`Accordion`, `Collapsible`**
  - Job: Groups of disclosures, single or multiple open
  - Studio status: **Ready** for the first group of related disclosures. A lone disclosure stays native `<details>`.
- **`Switch`, `Toggle`, `ToggleGroup`, `Checkbox`, `RadioGroup`**
  - Job: On/off and choice form values
  - Studio status: **In use** for `RadioGroup` through `chip-group/chip-group.ts` (`ChipGroup` of `@microeinhundert/studio-ui`: chips of which one is chosen or none, the choice a form value under its `name`, with the kit's roving focus, its tick the kit's `indicator` part passed to the shared `Chip` of `chip/chip.ts`, which also draws the removable filter chips, the pressed toggle chips of the snapshot lightbox (collections, ratings)), the Snapshot Finder's scene chips. **Ready** for the first on/off setting submitted with a form. An action that runs a command on press stays a button, a toggle one with `aria-pressed`: the lightbox's Favorite is an `ActionPillButton` of its action pill with a star glyph and `aria-pressed`, and its Copy ID a secondary `Button`.
- **`Field`**
  - Job: A labelled control with its description and its error, marked invalid
  - Studio status: **In use** through `form-field/form-field.ts` (`FormField`, with `FORM_FIELD_CONTROL` for a text box and an optional `icon` in front of the control, drawn in a `FormFieldWell` that `SelectControl` shares): the Snapshot Finder's filters, the group-addition count and the connection key. A form that validates with `Validation` of `@effect/ui` passes the kit's `fieldValidationProps`.
- **`Fieldset`**
  - Job: Several fields under one legend
  - Studio status: **Ready** for the first group of fields that share a legend.

## Motion

The kit has no motion. The Studio's motion is `Motion` of `@microeinhundert/studio-ui` (`motion/motion.ts`), Effect UI mounts on Web Animations springs that play nothing under reduced motion: `Motion.Animate` for an element's entrance, layout moves and exit, and `Motion.EnterPage` for a page's entrance, which `PageTransition` (`page-transition/page-transition.ts`) plays on every page after the first. A listing whose items leave swaps under `$.viewTransition` with a `viewTransitionName` per item, as the groups and library pages do. New motion extends `Motion`.

## Outside the kit

These Studio primitives have no counterpart in the kit; keep them: `PanZoom` (`pan-zoom/`), `SnapStrip` (`snap-strip/`), `PreviewImage` (`preview-image/`, image retries), `Loading` and `Placeholder` (`loading/`, `placeholder/`, the loading pattern of `projects/studio/apps/site/ARCHITECTURE.md`), `SkipLink`, `ProgressiveBlur`, `Spinner`, `ThinkingAura`, `PrivacyDot`, `Eyebrow`, `SectionTitle` (`section-title/`, the muted capitalized title of a panel section), `Chip` with `ChipDot` (`chip/`, **the one chip primitive**: every short label in a well, whether a static fact such as a status or a source, a caption, a name and its value, a day label, a reference or layout row in running text, a button that takes a press or a radio of `ChipGroup`; its `tone` is `field` or `glass`, its `size` `control`, `compact` or `inline`, its `element` the span, button, link, figcaption or div it is drawn on (an `h.div` is a row of a `dl`, with a `term`), and its label is centred by the cap-height trim in `chip.module.css` alone, the one deliberate exception being the count of the filter dialog (`.count` of `snapshot-filter-dialog.module.css`, a round digit on a button, not a chip); a new chip is a `Chip`, never a feature stylesheet with a radius, a tint and a label, and a house rule cannot say so, since the hand-rolled chip is CSS, not syntax a lint rule sees, so this rule and review hold it) and the full-screen viewer pieces the library viewer and the snapshot lightbox share: `ViewerDialog` (`viewer-dialog/`, the dialog layers), `AmbientBackdrop` (`ambient-backdrop/`, the blurred copy of the picture), `ViewerTitle` (`viewer-title/`), `ActionPill` (`action-pill/`, the floating glass pill, outside the kit) with its round control `ActionPillButton`, a deliberate stand-in for the kit `Button` (and for `Toggle` when it carries `aria-pressed`, as the favorite star does; it keeps one accessible name, "Favorite", in both states as `Toggle.ts` asks; the kit `Toggle` could wrap it through its `element` option, which the Studio forgoes because the pill sets `aria-pressed` itself and styles no `data-pressed`), `SheetDetails`, `SheetHead` and `SheetActions` (`sheet-details/`, `sheet-head/`, `sheet-actions/`, the column a sheet's details stand in, their head and their button row) and `FactTiles` with `FactTile` and `FactTileMarked` (`fact-tiles/`, `fact-tile/`, facts as two-column tiles, a value led by a glyph or dot).

## Verification

A component built on the kit or a primitive is checked with axe in its suite (`accessibilityViolations` of `@microeinhundert/test-kit/features/views/lib/accessibility.ts`) and, on its page, in a real browser by `verify` of `projects/studio/apps/browser-tests/` (WCAG 2.2 AA, which happy-dom cannot check for contrast or target size, and the page's screenshots at every capture width). A flow it adds or changes belongs in the end-to-end flows of `e2e` (`projects/studio/apps/browser-tests/src/features/e2e/api/specs/`).

## Upgrades

The kit is versioned with `@effect/ui`, both pinned to the same build in `projects/studio/packages/ui/package.json` and `projects/studio/apps/site/package.json`: upgrade them together, then re-read the changed components' source and update this table.

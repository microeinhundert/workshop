---
description: Which @effect/ui-kit component or @studio/ui primitive to build on before hand-writing a widget, motion, notification or form validation in the Site or @studio/ui.
alwaysApply: false
---

# Effect UI kit

`@effect/ui-kit` is Effect UI's kit of headless, accessible components, installed (pinned) in `@studio/ui` and the Site and allowed in both by their architecture (`packages/ui/tooling/architecture.ts`, `apps/site/tooling/architecture.ts`). Treat it as the **first source** for any interactive widget: before writing a component, mount or helper for one of the jobs below, build on the component named for it. Its source is the reference (`node_modules/@effect/ui-kit/src/<Component>.ts`), with `node_modules/@effect/ui-kit/AGENTS.md` and `node_modules/@effect/ui-kit/ai-docs/` for how a headless component composes, mounts and server-renders.

Wrap a kit component once in `packages/ui/src/shared/ui/` (as `modal/modal.ts` wraps `Dialog`), in the Studio's terms and styles, and have the Site use the primitive. When you adopt a kit component, move its row below to **In use** and name the primitive.

## Components

| Kit component                                                       | Job                                                                   | Studio status                                                                                                                                                                                                   |
| ------------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`                                                            | A pressable control with its pressed and disabled states              | **In use** through `button/button.ts` (`Button`) and `icon-button/icon-button.ts` (`IconButton`).                                                                                                               |
| `Dialog`, `AlertDialog`, `Drawer`                                   | Modal dialogs, confirmations and sheets in the top layer              | **In use** through `modal/modal.ts` (`Modal`), `alert-modal/alert-modal.ts` (`AlertModal`) and `sheet/sheet.ts` (`Sheet`).                                                                                      |
| `Toast`                                                             | Transient notifications with a provider, timeouts and announcements   | **In use** through `studio-toasts/studio-toasts.ts` (`StudioToasts`, `Toasts.show`), whose provider `StudioApp` holds around every page. Failures beside an action stay in that action's live-region paragraph. |
| `VirtualList`                                                       | Long lists and grids that draw only the items near the viewport       | **In use** through `virtual-grid/virtual-grid.ts` (`VirtualGrid`, square cells), which `ImageGrid` of the Site draws each section's tiles on, and `justified-virtual-grid/justified-virtual-grid.ts` (`JustifiedVirtualGrid`, rows of one height whose cells keep their aspect ratio, cut by `justifiedRows` at the width `MeasuredWidth` measures).                                                                                 |
| `Popover`, `Positioning`, `Tooltip`, `PreviewCard`                  | Non-modal floating surfaces placed against a trigger or a point       | **Ready** for the first floating panel or tooltip. Modal surfaces stay on `Modal`, `AlertModal` and `Sheet`.                                                                                                    |
| `Menu`, `ContextMenu`, `Menubar`                                    | Action menus, context menus, submenus, typeahead                      | **Ready** for the first "more actions" or right-click menu.                                                                                                                                                     |
| `Select`, `Combobox`, `Autocomplete`, `Typeahead`, `ListNavigation` | Custom single-choice pickers, searchable pickers, roving focus        | **Ready** for the first picker a native `<select>` cannot style or search well enough.                                                                                                                          |
| `Tabs`                                                              | Tab lists switching panels inside one page, with roving focus         | **Ready** for the first in-page panel switch. A choice between pages (the library's All / Favorites) stays links with `aria-current`.                                                                           |
| `Accordion`, `Collapsible`                                          | Groups of disclosures, single or multiple open                        | **Ready** for the first group of related disclosures. A lone disclosure stays native `<details>`.                                                                                                               |
| `Switch`, `Toggle`, `ToggleGroup`, `Checkbox`, `RadioGroup`         | On/off and choice form values                                         | **Ready** for the first on/off setting submitted with a form. An action that runs a command on press (the favourite star) stays a button with `aria-pressed`.                                                   |
| `Form`, `Field`, `Fieldset`, with `Validation` of `@effect/ui`      | Fields with labels, descriptions and their validation drawn as errors | **Ready** for the first form that validates as the person types. The connection form validates on the server and answers with its failure, which needs neither.                                                 |

## Motion

The kit has no motion. The Studio's motion is `Motion` of `@studio/ui` (`motion/motion.ts`), Effect UI mounts on Web Animations springs that play nothing under reduced motion: `Motion.Animate` for an element's entrance, layout moves and exit, and `Motion.EnterPage` for a page's entrance, which `PageTransition` (`page-transition/page-transition.ts`) plays on every page after the first. A listing whose items leave swaps under `$.viewTransition` with a `viewTransitionName` per item, as the groups and library pages do. New motion extends `Motion`.

## Outside the kit

These Studio primitives have no counterpart in the kit; keep them: `PanZoom` (`pan-zoom/`), `SnapStrip` (`snap-strip/`), `PreviewImage` (`preview-image/`, image retries), `Loading` and `Placeholder` (`loading/`, `placeholder/`, the loading pattern of `apps/site/ARCHITECTURE.md`), `SkipLink`, `ProgressiveBlur`, `Spinner`, `StatePill`, `ThinkingAura`, `PrivacyDot` and `Eyebrow`.

## Verification

A component built on the kit or a primitive is checked with axe in its suite (`accessibilityViolations` of `@studio/test-kit/features/views/lib/accessibility.ts`) and, on its page, in a real browser by `verify` of `apps/browser-tests/` (WCAG 2.2 AA, which happy-dom cannot check for contrast or target size, and the page's screenshots at every capture width). A flow it adds or changes belongs in the end-to-end flows of `e2e` (`apps/browser-tests/src/features/e2e/api/specs/`).

## Upgrades

The kit is versioned with `@effect/ui`, both pinned to the same build in `packages/ui/package.json` and `apps/site/package.json`: upgrade them together, then re-read the changed components' source and update this table.

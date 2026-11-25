---
description: Which @remix-run/ui module to build on before hand-writing a widget, motion, notification or form validation in the Site or @studio/ui.
alwaysApply: false
---

# Remix UI kit

`@remix-run/ui` is Remix's kit of accessible widgets and motion, installed (pinned) in `@studio/ui` and allowed there by `packages/ui/tooling/architecture.ts`. Treat it as the **first source** for any interactive widget: before writing a component, mixin or helper for one of the jobs below, build on the module named for it. Its types are the reference (`node_modules/@remix-run/ui/dist/<module>.d.ts`); `node_modules/remix/guides/07-animation.md` covers motion.

Wrap a module once in `packages/ui/src/lib/` (as `motion.ts` wraps `animation`), in the Studio's terms, and have components use the wrapper. When you adopt a module, move its row below to **In use** and name the wrapper.

## Modules

| Module                          | Job                                                                   | Studio status                                                                                                                                                                                                                                                                 |
| ------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `animation`                     | Entrances, exits, layout moves (FLIP), spring timings, reduced motion | **In use** through `motion.ts` (`riseIn`, `fadeIn`, `shrinkOut`, `reflow`, `SPRING_PROPERTIES`). New motion extends that module.                                                                                                                                              |
| `toast`                         | Transient notifications with a manager, timeouts and announcements    | **In use** through `toasts.ts` (`studioToasts`, `syncedToast` and the renamed parts), drawn by the Site's `StudioToasts` at the top of the screen; the notice about a page's query is its first toast. Failures beside an action stay in that action's live-region paragraph. |
| `popover`, `anchor`             | Non-modal floating surfaces placed against a trigger or a point       | **Ready** for the first floating panel or tooltip. Modal dialogs stay on `modal.ts` (native `<dialog>` with `showModal`), which the kit has no counterpart for.                                                                                                               |
| `menu`                          | Action menus, context menus, submenus, typeahead                      | **Ready** for the first "more actions" or right-click menu.                                                                                                                                                                                                                   |
| `select`, `listbox`, `combobox` | Custom single-choice pickers, searchable pickers                      | **Ready** for the first picker a native `<select>` cannot style or search well enough.                                                                                                                                                                                        |
| `tabs`                          | Tab lists switching panels inside one page, with roving focus         | **Ready** for the first in-page panel switch. A choice between pages (the library's All / Favorites) stays links with `aria-current`.                                                                                                                                         |
| `accordion`                     | Groups of disclosures, single or multiple open                        | **Ready** for the first group of related disclosures. A lone disclosure stays native `<details>`.                                                                                                                                                                             |
| `toggle`                        | A switch backed by a hidden checkbox, for an on/off form value        | **Ready** for the first on/off setting submitted with a form. An action that runs a mutation on press (the favourite star) stays a button with `aria-pressed`.                                                                                                                |
| `form`                          | Native constraint validation drawn as field feedback                  | **Held.** Experimental (may change in patch releases) and bound to `@remix-run/data-schema`, while Effect `Schema` owns every shape here. Reconsider once it is stable and can take its constraints from an Effect `Schema`.                                                  |

## Outside the kit

These Studio helpers have no counterpart in the kit; keep them: `modal.ts` (modal dialogs), `snap-to.ts` (scroll-snap strips), `load-failure.ts` (image retries) and the Effect bindings (`component-atoms.ts`, `component-programs.ts`, `tracked-mutation.ts`, `page-navigation.ts`).

## Upgrades

The kit is `0.x` and versioned apart from `remix`: upgrade it with `remix` and its `@remix-run/component` (`npm ls @remix-run/component` shows one copy), then re-read the changed modules' types and update this table.

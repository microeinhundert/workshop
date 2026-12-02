---
description: Which @effect/ui-kit component to build on before hand-writing a widget, motion, notification or form validation in an Effect UI application. A project's own rule maps each component to its primitive.
alwaysApply: false
---

# Effect UI kit

`@effect/ui-kit` is Effect UI's kit of headless, accessible components, installed (pinned) in the packages that build an Effect UI interface. Treat it as the **first source** for any interactive widget: before writing a component, mount or helper for one of the jobs below, build on the component named for it. Its source is the reference (`node_modules/@effect/ui-kit/src/<Component>.ts`), with `node_modules/@effect/ui-kit/AGENTS.md` and `node_modules/@effect/ui-kit/ai-docs/` for how a headless component composes, mounts and server-renders.

Wrap a kit component once in the project's UI package, in the project's terms and styles, and have the applications use the primitive. A project's own rule (in `projects/<project>/.agents/rules/`) maps each component below to its primitive and records which are in use.

## Components

- **`Button`**
  - Job: A pressable control with its pressed and disabled states
- **`Dialog`, `AlertDialog`, `Drawer`**
  - Job: Modal dialogs, confirmations and sheets in the top layer
- **`Toast`**
  - Job: Transient notifications with a provider, timeouts and announcements
- **`VirtualList`**
  - Job: Long lists and grids that draw only the items near the viewport
- **`Form`**
  - Job: A `<form>` that submits its named fields as a message, without validation by the browser
- **`Popover`, `Positioning`, `Tooltip`, `PreviewCard`**
  - Job: Non-modal floating surfaces placed against a trigger or a point
- **`Menu`, `ContextMenu`, `Menubar`**
  - Job: Action menus, context menus, submenus, typeahead
- **`Select`, `Combobox`, `Autocomplete`, `Typeahead`, `ListNavigation`**
  - Job: Custom single-choice pickers, searchable pickers, roving focus
- **`Tabs`**
  - Job: Tab lists switching panels inside one page, with roving focus
- **`Accordion`, `Collapsible`**
  - Job: Groups of disclosures, single or multiple open
- **`Switch`, `Toggle`, `ToggleGroup`, `Checkbox`, `RadioGroup`**
  - Job: On/off and choice form values
- **`Field`**
  - Job: A labelled control with its description and its error, marked invalid
- **`Fieldset`**
  - Job: Several fields under one legend

## Motion

The kit has no motion. A project's motion is built as Effect UI mounts on Web Animations springs that play nothing under reduced motion; new motion extends the project's own motion primitive.

## Verification

A component built on the kit or a primitive is checked with axe in its suite (`accessibilityViolations` of `@microeinhundert/test-kit/features/views/lib/accessibility.ts`) and, on its page, in a real browser (WCAG 2.2 AA, which happy-dom cannot check for contrast or target size).

## Upgrades

The kit is versioned with `@effect/ui`, both pinned to the same build in every package that installs them: upgrade them together, then re-read the changed components' source and update the project's rule.

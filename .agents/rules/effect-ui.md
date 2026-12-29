---
description: Which @effect/ui-kit component to build on before hand-writing a widget, motion, notification or form validation in an Effect UI application.
alwaysApply: false
---

# Effect UI kit

`@effect/ui-kit` holds headless, accessible components: before you write a widget for one of these jobs in an Effect UI application, build on the component named for it. Wrap it once in the project's UI package, in the project's terms and styles. `node_modules/@effect/ui-kit/src/<Component>.ts` is the reference, and `node_modules/@effect/ui-kit/AGENTS.md` says how a headless component composes, mounts and server-renders.

- **Modal dialogs, confirmations, sheets**: `Dialog`, `AlertDialog`, `Drawer`
- **Notifications**: `Toast`
- **Surfaces placed against a trigger or a point**: `Popover`, `Positioning`, `Tooltip`, `PreviewCard`
- **Action menus**: `Menu`, `ContextMenu`, `Menubar`
- **Pickers**: `Select`, `Combobox`, `Autocomplete`, `Typeahead`, `ListNavigation`
- **Tabs and disclosures**: `Tabs`, `Accordion`, `Collapsible`
- **On, off and choice**: `Switch`, `Toggle`, `ToggleGroup`, `Checkbox`, `RadioGroup`
- **Long lists**: `VirtualList`
- **Forms**: `Form`, `Field`, `Fieldset`, with `Validation` of `@effect/ui`; the kit's `Form` leaves the browser's validation out

The kit has no motion: build it as mounts that play nothing under reduced motion.

Check a component with axe in its suite (`accessibilityViolations` of `@microeinhundert/test-kit/views`), and on its page in a real browser, since happy-dom can judge neither contrast nor target size.

The kit and `@effect/ui` are pinned to one build in every package that installs them. Upgrade them together.

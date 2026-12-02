# @microeinhundert/studio-icons

The Studio Site's icons, one Effect UI view function per icon, drawn on the shared outline frame of `src/shared/ui/outline-icon.ts`.

## Style

An icon meets these constraints, which the frame cannot enforce:

- **Live area.** Every point a shape passes through lies within 3.5–20.5 on both axes, so all icons look the same size. A narrow shape, such as a chevron, sits near the middle and need not fill the area.
- **Fill.** None: shapes are outlines only. A stylesheet of the control may fill an icon to show a state, as the Site does for `StarIcon` with `fill: currentColor`.
- **Color.** An icon sets no color of its own; it takes the text color of the element it sits in.
- **Size.** Set by the stylesheet that places the icon, not by the icon, with the `@microeinhundert/studio-ui` icon size tokens.
- **Shapes.** `<path>`, `<circle>` and `<rect>` only. Corners are rounded in proportion to the shape: `rx="1.5"` on the small tiles of `LibraryIcon`, `rx="3"` on the folder of `GroupsIcon`.
- **Accessibility.** An icon has no accessible name; the control that holds it carries the label (`aria-label`, or visible text).

Before adding an icon, render it next to the existing ones at 16 px and at a large size, and compare its weight and extent with them.

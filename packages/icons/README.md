# @studio/icons

The Studio Site's icons, one Effect UI view function per icon (`src/shared/ui/`, #242). Each draws a decorative 24-unit SVG (`viewBox="0 0 24 24"`, `aria-hidden="true"`) with outline strokes in `currentColor`, so it takes its size and color from the element it sits in. At runtime the package imports nothing but the types of `@effect/ui`. The Site bundles it into the Worker and the browser bundle. The package carries the Turborepo tag `library`.

## Icons

An icon is imported by path, with its file's extension: `import { StarIcon } from '@studio/icons/shared/ui/star.ts'`, then `StarIcon(h)` among a view's children. Each file in `src/shared/ui/` but the frame (`outline-icon.ts`) holds one icon. The file is named after the icon (`<name>.ts`, in kebab case) and exports `<Name>Icon`, a function of the caller's view helper that returns the `<svg>` builder, drawn on the frame of `src/shared/ui/outline-icon.ts`:

| Icon               | Shape                                              |
| ------------------ | -------------------------------------------------- |
| `AlertIcon`        | Exclamation mark in a circle                       |
| `ChevronLeftIcon`  | Left-pointing chevron                              |
| `ChevronRightIcon` | Right-pointing chevron                             |
| `CloseIcon`        | Diagonal cross                                     |
| `ConnectionIcon`   | Two sliders                                        |
| `DownloadIcon`     | Arrow into a tray                                  |
| `GroupsIcon`       | Stacked folders                                    |
| `ImageOffIcon`     | Crossed-out picture                                |
| `InfoIcon`         | Letter i in a circle                               |
| `LibraryIcon`      | Grid of four tiles                                 |
| `MinusIcon`        | Horizontal bar                                     |
| `PlusIcon`         | Upright cross                                      |
| `RepeatIcon`       | Circling arrows                                    |
| `StarIcon`         | Outlined five-pointed star (a stylesheet fills it) |
| `TrashIcon`        | Waste bin                                          |

## Style

All icons share one outline style. `OutlineIcon` (`src/shared/ui/outline-icon.ts`) holds that style, and every icon draws inside it. These are the constraints an icon meets:

| Constraint    | Rule                                                                                                                                                                                                                 |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Grid          | 24 × 24 units (`viewBox="0 0 24 24"`).                                                                                                                                                                               |
| Live area     | Every point a shape passes through lies within 3.5–20.5 on both axes, so all icons look the same size. A narrow shape, such as a chevron, sits near the middle and need not fill the area.                           |
| Strokes       | 1.75 units wide, with round ends and round corners (`stroke-linecap` and `stroke-linejoin` `round`). `OutlineIcon` sets these. An icon sets no stroke attributes of its own. At the Site's sizes this is 1.2–1.6 px. |
| Dots          | A dot, such as the point of `!` or `i` or the light in `ImageOffIcon`, is `OutlineIconDot` at its centre. It draws a round point 2.5 units wide, heavier than a stroke so it still reads at 16 px.                   |
| Fill          | None. Shapes are outlines only. A stylesheet of the control may fill an icon to show a state, as the Site does for `StarIcon` with `fill: currentColor` in `favorite-toggle.module.css` and `image-tile.module.css`. |
| Color         | `currentColor`: an icon takes its color from the text color of the element it sits in. An icon sets no color of its own.                                                                                             |
| Size          | Set by the stylesheet that places the icon, not by the icon. The Site uses the `@studio/ui` tokens `--size-icon-small` (16 px), `--size-icon` (20 px) and `--size-icon-large` (22 px).                               |
| Shapes        | `<path>`, `<circle>` and `<rect>` only. Corners are rounded in proportion to the shape: `rx="1.5"` on the small tiles of `LibraryIcon`, `rx="3"` on the folder of `GroupsIcon`.                                      |
| Accessibility | Decorative (`aria-hidden="true"`). An icon has no accessible name; the control that holds it carries the label (`aria-label`, or visible text).                                                                      |

A new icon follows the same structure as the existing ones:

```ts
import type { Html } from '@effect/ui/html';

import { OutlineIcon, OutlineIconDot } from '#src/shared/ui/outline-icon.ts';

/**
 * Exclamation-in-a-circle icon of something that went wrong.
 */
export const AlertIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(
    h.circle.attr('cx', '12').attr('cy', '12').attr('r', '8.5'),
    h.path.attr('d', 'M12 7.75v5'),
    OutlineIconDot(h, {
      props: {
        x: 12,
        y: 16.25,
      },
    }),
  );
};
```

Before adding an icon, render it next to the existing ones at 16 px and at a large size, and compare its weight and extent with them.

## Development

The package follows the Site's code rules (`apps/site/AGENTS.md`, `apps/site/CONVENTIONS.md`). It has no suites of its own: the Site's component suites and the UI kit's primitive suites render the icons inside the controls that use them.

```sh
npm run fmt          # format
npm run fmt:check    # format check
npm run lint         # house rules, the Effect language service and the type check
npm run typecheck    # the Effect-patched tsc on every tsconfig*.json project
```

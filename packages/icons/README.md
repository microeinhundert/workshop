# @studio/icons

The Studio Site's icons, one Remix component per icon, and each again as an Effect UI view function (`src/views/`, #242) for the kit's rewrite on Effect UI (#240); the Remix components stay until the Site's pages move to Effect UI. Each draws a decorative 24-unit SVG (`viewBox="0 0 24 24"`, `aria-hidden="true"`) with outline strokes in `currentColor`, so it takes its size and color from the element it sits in. At runtime the package imports nothing but Remix's JSX runtime (`remix/component`) and, for the views, the types of `@effect/ui`. The Site bundles it into the Worker and the browser bundle. The package carries the Turborepo tag `library`.

## Icons

An icon is imported by path, with its file's extension: `import { StarIcon } from '@studio/icons/star.tsx'`. Each file in `src/` but the frame (`outline-icon.tsx`) holds one icon. The file is named after the icon (`<name>.tsx`, in kebab case) and exports `<Name>Icon`, a component that takes no props. Its Effect UI view sits in `src/views/<name>.ts` under the same name, a function of the caller's view helper that returns the `<svg>` builder: `import { StarIcon } from '@studio/icons/views/star.ts'`, then `StarIcon(h)` among a view's children. The views draw the same markup as the components, on the frame of `src/views/outline-icon.ts`:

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

All icons share one outline style. `OutlineIcon` (`src/outline-icon.tsx`) holds that style, and every icon draws inside it. These are the constraints an icon meets:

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

```tsx
import { OutlineIcon, OutlineIconDot } from '#src/outline-icon.tsx';

/**
 * Exclamation-in-a-circle icon of something that went wrong.
 */
export const AlertIcon = () => {
  return () => {
    return (
      <OutlineIcon>
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.75v5" />
        <OutlineIconDot x={12} y={16.25} />
      </OutlineIcon>
    );
  };
};
```

Its view draws the same shapes:

```ts
import type { Html } from '@effect/ui/html';

import { OutlineIcon, OutlineIconDot } from '#src/views/outline-icon.ts';

/**
 * Exclamation-in-a-circle icon of something that went wrong.
 */
export const AlertIcon = <Msg>(h: Html.H<Msg>) => {
  return OutlineIcon(h).children(
    h.circle.attr('cx', '12').attr('cy', '12').attr('r', '8.5'),
    h.path.attr('d', 'M12 7.75v5'),
    OutlineIconDot(h, {
      x: 12,
      y: 16.25,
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
```

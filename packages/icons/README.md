# @studio/icons

The Studio Site's icons, one Remix component per icon. Each draws a decorative 24-unit SVG (`viewBox="0 0 24 24"`, `aria-hidden="true"`) with outline strokes in `currentColor`, so it takes its size and color from the element it sits in. At runtime the package imports nothing but Remix's JSX runtime (`remix/component`). The Site bundles it into the Worker and the browser bundle. The package carries the Turborepo tag `library`.

## Icons

An icon is imported by path, with its file's extension: `import { StarIcon } from '@studio/icons/star.tsx'`. Each file in `src/` but the frame (`outline-icon.tsx`) holds one icon. The file is named after the icon (`<name>.tsx`, in kebab case) and exports `<Name>Icon`, a component that takes no props:

| Icon               | Shape                                              |
| ------------------ | -------------------------------------------------- |
| `AlertIcon`        | Exclamation mark in a circle                       |
| `ChevronLeftIcon`  | Left-pointing chevron                              |
| `ChevronRightIcon` | Right-pointing chevron                             |
| `ConnectionIcon`   | Two sliders                                        |
| `DownloadIcon`     | Arrow into a tray                                  |
| `GroupsIcon`       | Stacked folders                                    |
| `ImageOffIcon`     | Crossed-out picture                                |
| `InfoIcon`         | Letter i in a circle                               |
| `LibraryIcon`      | Grid of four tiles                                 |
| `RepeatIcon`       | Circling arrows                                    |
| `StarIcon`         | Outlined five-pointed star (a stylesheet fills it) |
| `TrashIcon`        | Waste bin                                          |

Every icon draws inside `OutlineIcon` (`src/outline-icon.tsx`), which holds the one style they share: strokes 1.75 units wide with round ends and corners, no fill, and strokes kept inside 3.5–20.5 on both axes. A dot (the point of `!` or `i`, the light in `ImageOffIcon`) is `OutlineIconDot`, a heavier 2.5-unit round point. A new icon passes its shapes to `OutlineIcon` and sets no stroke attributes of its own.

An icon has no accessible name. The control that holds it carries the label (`aria-label`, or visible text).

## Development

The package follows the Site's code rules (`apps/site/AGENTS.md`, `apps/site/CONVENTIONS.md`). It has no suites of its own: the Site's component suites render the icons inside the controls that use them.

```sh
npm run fmt          # format
npm run fmt:check    # format check
npm run lint         # house rules, the Effect language service and the type check
```

# @microeinhundert/perihelion-typeface

This package contains the typeface of Perihelion, Roboto Flex. The Launcher and the Stage read the same font file, so that both draw the same letters. The package is private.

## Usage

The stylesheet gives a page the family `Roboto Flex`:

```css
@import '@microeinhundert/perihelion-typeface/typeface.css';
```

- `@microeinhundert/perihelion-typeface/RobotoFlex.ttf` is the font file, for a page that loads it before its stylesheet asks for it.
- `LICENSES_DIRECTORY` is the folder of the license. **If you ship the font, ship this folder with it.**
- A program that is not built with Node.js reads the file by its path, `src/app/fonts/RobotoFlex.ttf`.

## Reference

The font is one variable file:

| Axis            | CSS property          | Range         |
| --------------- | --------------------- | ------------- |
| Width (`wdth`)  | `font-stretch`        | 25 % to 151 % |
| Weight (`wght`) | `font-weight`         | 100 to 1000   |
| Size (`opsz`)   | `font-optical-sizing` | 8 to 144      |

The file is `fonts/RobotoFlex[GRAD,…,wdth,wght].ttf` of [googlefonts/roboto-flex](https://github.com/googlefonts/roboto-flex) at commit `04263028f0fe6dbb0cac9df9fc69e3dd69668b26`, without a change. Its git blob is `0abe2ee29292f1b39f59103d069feda87cde585e`.

It has Latin, Greek and Cyrillic letters. For other scripts, name a fallback.

## Development

Contributors read the [`AGENTS.md`](../../AGENTS.md) of the project.

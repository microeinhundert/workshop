# @microeinhundert/flow-map

This package draws a map of work: groups of blocks, what hangs on a block, and lines for what leads to what. You get it as a React component or as an image. It has one look, light and dark, and you cannot theme it. The package is private.

![A group with its progress on the left. Next to it stand a blue block that goes on now and a white block below it, joined by lines. A yellow block hangs on the first one.](tests/pictures/flow-map-map-map-main.png)

## Usage

Describe the map, and render it on a tinted ground:

```tsx
import { FlowMap, type FlowMapDescription, placeId } from '@microeinhundert/flow-map';
import { Option } from 'effect';

const description: FlowMapDescription = {
  connections: [],
  groups: [
    {
      beside: [],
      id: placeId('morning'),
      line: [],
      progress: Option.none(),
      text: Option.some('Whoever comes at seven finds warm bread.'),
      title: 'The morning',
    },
  ],
};

<FlowMap description={description} />;
```

Import the colours and sizes once, in the stylesheet of your page:

```css
@import '@microeinhundert/flow-map/tokens.css';
```

`@microeinhundert/flow-map/parts` contains the small parts that a page needs next to a map: a text that folds away, a sentence that explains, and a link inside a text.

### As an image

In Node.js, turn the same description into an SVG or a PNG:

```ts
import { flowMapImage, flowMapPng } from '@microeinhundert/flow-map/image';
import { Effect } from 'effect';

const draw = Effect.gen(function* () {
  const image = yield* flowMapImage(description, { isOpen: false, scheme: 'light', width: 1248 });
  const png = yield* flowMapPng(image, 2);

  return { image, png };
});
```

- `image.svg` is a file of its own: it loads nothing, holds no script and needs no typeface.
- `image.words` says what the map shows. Use it as the alternative text.
- `isOpen` shows what the component shows at a press. Without it, the image leaves that out.
- The number for the PNG is how many pixels it has for each one of the image.

For a picture of your own that matches the map, `mapLook('light')` gives the colours and sizes of the tokens.

The image is an entry of its own because it needs Node.js, which a page does not have.

## Reference

- **The typeface:** the look is made for Hanken Grotesk. Your page loads it. If it does not, the map uses the font of the system.
- **The description:** give the same object as long as nothing changes. For each new object, the map finds the place of every block again.
- **A narrow space:** below 774 pixels, all blocks stand in one column. There, the map draws only the lines with `isInSequence`. Say the others in `next`, which the block then shows.
- **The letters of an image:** it can write the Latin script. For any other letter, `flowMapImage` fails with `LettersMissing`, which names them.

## Development

`npm run storybook` opens the map and its parts, with an invented example.

Contributors read [`AGENTS.md`](AGENTS.md).

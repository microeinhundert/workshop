import { assert, describe, it } from '@effect/vitest';
import { STAGE_FUNCTIONS, type StageFunctionReference } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Effect, Function, Option } from 'effect';

import { functionPage } from '#src/shared/model/reference/function-page.ts';
import { pageRows, rowAt } from '#tests/helpers/page-rows.ts';

/**
 * The text of the reference page of the function named.
 */
const pageOf = Effect.fnUntraced(function* (name: StageFunctionReference['name']) {
  const stageFunction = yield* Effect.fromOption(
    Array.findFirst(STAGE_FUNCTIONS, (candidate) => {
      return candidate.name === name;
    }),
  );

  const { text } = yield* functionPage(stageFunction);

  return text;
});

/**
 * The row of the size of an effect of the kind given on the page of `SetScreens`, or that there is none.
 */
const sizeRow = (text: string, kind: string) => {
  return Option.getOrElse(rowAt(pageRows(text), '.Uses[].Layers[].Effects[].Size', Option.some(kind)), Function.constant('no row'));
};

describe('functionPage', () => {
  it.effect('gives each kind of effect a table of the fields it reads, once for layers and overrides', () => {
    return Effect.gen(function* () {
      const text = yield* pageOf('SetScreens');

      assert.include(text, '\n### `Uses[].Layers[].Effects[]` and `Uses[].Overrides[].Effects[]`\n');
      assert.match(sizeRow(text, 'Twirl'), /\| `Size` \| \[channel\]\(#channels\): 0\.05 to 4 \| `2` \|/u);
      assert.match(sizeRow(text, 'Split'), /\| `Size` \| \[channel\]\(#channels\): 0 to 1 \| `0\.05` \|/u);
      assert.strictEqual(sizeRow(text, 'Posterise'), 'no row');
      assert.notInclude(text, '\n#### `Invert`\n');
    });
  });

  it.effect('tells the two sets of words named Kind apart', () => {
    return Effect.gen(function* () {
      const text = yield* pageOf('SetScreens');

      assert.include(text, '[a value of `Kind`](#values-of-effectskind)');
      assert.include(text, '[a value of `Kind`](#values-of-crossingkind)');
      assert.include(text, '\n### Values of `Effects[].Kind`\n');
      assert.include(text, '\n### Values of `Crossing.Kind`\n');
    });
  });

  it.effect('sends a layer’s parameter without a value of its own to what each generator has for it', () => {
    return Effect.gen(function* () {
      const text = yield* pageOf('SetScreenPresets');

      assert.match(text, /\| `Beats` \| 0, or 0\.25 to 4500 \| \[its generator’s\]\(#values-of-generator\) \|/u);
      assert.include(text, '| `FloorGrid` | 12 | 4 | 0.5 | 0.3 | 0.1 |');
      assert.include(text, '| `FloorGrid` | 0 | 3 | 0.4 | 0.4 | 0.3 |');
    });
  });

  it.effect('tells of a field left out as the command takes it: kept, at the value its row gives, or as the answer shows it', () => {
    return Effect.gen(function* () {
      const transport = yield* pageOf('SetTransport');
      const view = yield* pageOf('SetView');
      const trusses = yield* pageOf('SetTrusses');
      const screens = yield* pageOf('SetScreens');
      const start = yield* pageOf('StartShow');

      assert.include(start, 'A field you leave out takes the value its row gives.');
      assert.notInclude(view, 'shows as `{}`');
      assert.include(transport, 'One you left out shows as `{}` where it repeats its name');
      assert.include(trusses, 'A field you leave out keeps the value it has.');
      assert.include(trusses, 'one you left out shows as `{}`, or as `[]`');
      assert.include(screens, 'A field you leave out takes the value its row gives.');
      assert.include(screens, 'One you left out shows as `{}` where it repeats its name');
    });
  });

  it.effect('says of the command that answers without itself that its `ReturnValue` comes alone', () => {
    return Effect.gen(function* () {
      const drawings = yield* pageOf('SetScreenDrawings');
      const presets = yield* pageOf('SetScreenPresets');

      assert.include(drawings, 'It answers 200 with a `ReturnValue` and without the `Command`:');
      assert.notInclude(drawings, 'with the `Command` it read');
      assert.include(drawings, 'answers 403 and changes nothing');
      assert.include(presets, 'Beside the `Command` it answers a `ReturnValue`:');
    });
  });
});

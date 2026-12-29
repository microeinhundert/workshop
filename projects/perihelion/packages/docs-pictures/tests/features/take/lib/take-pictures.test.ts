import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { scriptedSpawner, type StartedProcess, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Ref, String, Struct } from 'effect';
import { Digest } from 'effect/crypto';
import { ChildProcessSpawner } from 'effect/process';
import sharp from 'sharp';

import type { Recipes } from '#src/features/recipes/model/recipe.ts';
import { stageRecipe } from '#src/features/recipes/model/stage-recipe.ts';
import { duePictures } from '#src/features/take/lib/due-pictures.ts';
import { takePictures } from '#src/features/take/lib/take-pictures.ts';

/**
 * A picture of the stage, one cut from it and the flash warning.
 */
const PICTURES: Recipes = {
  card: {
    from: 'red-rails',
    height: 63,
    kind: 'cut',
    width: 120,
  },
  'red-rails': stageRecipe({
    requests: [
      {
        example: 'red-rails.json',
      },
    ],
    seconds: 16.25,
    view: 'crane',
    width: 160,
  }),
  warning: {
    kind: 'warning',
    resolution: '1366x768',
    width: 80,
  },
};

/**
 * A grey capture as the stage writes one.
 */
const capture = Effect.promise(() => {
  return sharp({
    create: {
      background: 'grey',
      channels: 3,
      height: 180,
      width: 320,
    },
  })
    .png()
    .toBuffer();
});

/**
 * The folders of a project whose stage has written its captures and whose docs show an old picture.
 */
const project = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;

  const root = yield* temporaryDirectory({
    'captures/old.json': '{}',
    'examples/red-rails.json': '{"functionName":"SetFixtures"}',
    'pictures/red-rails.webp': '',
    'stage/Config/a.ini': 'a',
    'stage/Shaders/a.ush': 'a',
    'stage/Source/a.cpp': 'a',
  });

  const picture = yield* capture;

  yield* fileSystem.writeFile(`${root}/captures/docs_red-rails.png`, picture);
  yield* fileSystem.writeFile(`${root}/captures/docs_warning.png`, picture);
  yield* fileSystem.writeFile(`${root}/pictures/red-rails.webp`, picture);

  return {
    captures: `${root}/captures`,
    examples: `${root}/examples`,
    ledger: `${root}/taken.json`,
    pictures: `${root}/pictures`,
    stage: `${root}/stage`,
  };
});

/**
 * Takes the pictures of a project, its stage's scripts ending with the given code. Gives
 * how that ended, the scripts started, and the folders.
 */
const taking = Effect.fnUntraced(function* (exitCode: number) {
  const folders = yield* project;
  const started = yield* Ref.make<readonly StartedProcess[]>([]);

  const spawner = scriptedSpawner(started, () => {
    return {
      exitCode,
      stderr: '',
      stdout: '',
    };
  });

  const result = yield* takePictures(folders, PICTURES, ['card', 'red-rails', 'warning']).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner), Effect.result);
  const processes = yield* Ref.get(started);

  return {
    folders,
    lines: Array.map(processes, Struct.get('line')),
    result,
  };
});

layer(NodeServices.layer)('Taking the pictures of the docs', (it) => {
  it.effect('runs the sitting and the warning, writes each picture in its size, and leaves none due', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { folders, lines, result } = yield* taking(0);
      const sheet = yield* Effect.fromResult(result);

      const sizes = yield* Effect.forEach(
        ['card.jpg', 'red-rails.webp', 'warning.webp'],
        (file) => {
          return Effect.promise(() => {
            return sharp(`${folders.pictures}/${file}`).metadata();
          });
        },
        {
          concurrency: 1,
        },
      );

      const due = yield* duePictures(folders, PICTURES);
      const hasSheet = yield* fileSystem.exists(sheet);

      assert.deepStrictEqual(
        Array.map(sizes, ({ format, height, width }) => {
          return `${format} ${width}x${height}`;
        }),
        ['jpeg 120x63', 'webp 160x90', 'webp 80x45'],
      );
      assert.deepStrictEqual(
        Array.map(['unreal:sitting', 'unreal:capture'], (script) => {
          return Array.filter(lines, String.includes(script)).length;
        }),
        [1, 1],
      );
      assert.isTrue(hasSheet);
      assert.deepStrictEqual(due, []);
    }).pipe(provideBuilt(Digest.layerWebCrypto));
  });

  it.effect('makes a picture due again once an example it sends changes', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { folders } = yield* taking(0);

      yield* fileSystem.writeFileString(`${folders.examples}/red-rails.json`, '{"functionName":"SetLasers"}');

      const due = yield* duePictures(folders, PICTURES);

      assert.deepStrictEqual(due, [
        {
          name: 'red-rails',
          reason: 'its recipe or a request changed',
        },
      ]);
    }).pipe(provideBuilt(Digest.layerWebCrypto));
  });

  it.effect('changes nothing in the docs where the stage fails', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { folders, result } = yield* taking(1);
      const failure = yield* Effect.flip(Effect.fromResult(result));
      const files = yield* fileSystem.readDirectory(folders.pictures);

      assert.strictEqual(failure._tag, 'ToolFailed');
      assert.deepStrictEqual(files, ['red-rails.webp']);
    }).pipe(provideBuilt(Digest.layerWebCrypto));
  });
});

import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { failing, printing, scriptedSpawner, type StartedProcess, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function, Option, pipe, Ref, String, Struct } from 'effect';
import { Digest } from 'effect/crypto';
import { ChildProcessSpawner } from 'effect/process';
import sharp from 'sharp';

import type { ProjectFolders } from '#src/features/take/api/project-folders.ts';
import { duePictures } from '#src/features/take/lib/due-pictures.ts';
import { takePictures } from '#src/features/take/lib/take-pictures.ts';
import { PICTURES } from '#tests/helpers/pictures.ts';

/**
 * The script that takes the pictures of a sitting, up to the file of its plan, whose folder is a temporary one.
 */
const SITTING = 'npm run --silent unreal:sitting -- --plan=';

/**
 * The script that takes the moment of the Opening.
 */
const OPENING = 'npm run --silent unreal:capture -- --opening=22 --artist=Nova Kestrel --view=floor --resolution=1920x1080 --frames=240 --name=docs_opening';

/**
 * The script that takes the moment of the Show.
 */
const SHOW = 'npm run --silent unreal:capture -- --view=floor --time=7.9 --resolution=1920x1080 --frames=240 --name=docs_show';

/**
 * The scripts that take the moment of a loaded Score, over the folder the first of them writes the examples into.
 */
const scoreScripts = (folder: string) => {
  return [`npm run --silent unreal:examples -- ${folder}`, `npm run --silent unreal:capture -- --serve=${folder} --score=tempo-change --view=floor --time=24 --resolution=1920x1080 --frames=240 --name=docs_score`];
};

/**
 * The script that takes the flash warning.
 */
const WARNING = 'npm run --silent unreal:capture -- --warning=start --view=floor --time=0 --resolution=1366x768 --name=docs_warning';

/**
 * A capture of one colour as the stage writes one.
 */
const capture = (background: string) => {
  return Effect.promise(() => {
    return sharp({
      create: {
        background,
        channels: 3,
        height: 180,
        width: 320,
      },
    })
      .png()
      .toBuffer();
  });
};

/**
 * The folders of a project whose stage has black captures of an earlier run and whose docs show an old picture.
 */
const project = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;

  const root = yield* temporaryDirectory({
    'captures/old.json': '{}',
    'examples/red-rails.json': '{"functionName":"SetFixtures"}',
    'pictures/red-rails.webp': 'old',
    'stage/Config/a.ini': 'a',
    'stage/Perihelion.uproject': '{}',
    'stage/Scores/a.score.json': '{}',
    'stage/Shaders/a.ush': 'a',
    'stage/Source/a.cpp': 'a',
  });

  const old = yield* capture('black');

  yield* fileSystem.writeFile(`${root}/captures/docs_red-rails.png`, old);
  yield* fileSystem.writeFile(`${root}/captures/docs_warning.png`, old);
  yield* fileSystem.writeFile(`${root}/pictures/red-rails.webp`, old);

  const folders: ProjectFolders = {
    captures: `${root}/captures`,
    examples: `${root}/examples`,
    ledger: `${root}/taken.json`,
    pictures: `${root}/pictures`,
    stage: `${root}/stage`,
  };

  return folders;
});

/**
 * Writes the captures a script of the stage is asked for by its command line, in white.
 */
const writeCaptures = Effect.fnUntraced(function* ({ captures }: ProjectFolders, line: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const picture = yield* capture('white');

  const plan = yield* pipe(
    String.match(line, /--plan=(?<file>\S+)/u),
    Option.map(([, file]) => {
      return fileSystem.readFileString(file ?? '');
    }),
    Effect.transposeOption,
  );

  const asked = Option.getOrElse(plan, Function.constant(line));
  const names = String.matchAll(asked, /docs_[a-z-]+/gu);

  yield* Effect.forEach(
    names,
    ([name]) => {
      return fileSystem.writeFile(`${captures}/${name}.png`, picture);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * A stage whose scripts write their captures, the one whose line has the given text failing without any.
 */
const standInStage = Effect.fnUntraced(function* (folders: ProjectFolders, started: Ref.Ref<readonly StartedProcess[]>, broken: Option.Option<string>) {
  const fileSystem = yield* FileSystem.FileSystem;

  /**
   * Whether the script of a command line is the one that fails.
   */
  const fails = (line: string) => {
    return Option.exists(broken, (part) => {
      return String.includes(line, part);
    });
  };

  const scripts = scriptedSpawner(started, (line) => {
    if (fails(line)) {
      return failing('');
    }

    return printing('');
  });

  return ChildProcessSpawner.make(
    Effect.fnUntraced(function* (command) {
      const handle = yield* scripts.spawn(command);
      const processes = yield* Ref.get(started);

      const line = Option.match(Array.last(processes), {
        onNone: Function.constant(''),
        onSome: Struct.get('line'),
      });

      if (!fails(line)) {
        yield* Effect.orDie(writeCaptures(folders, line)).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem));
      }

      return handle;
    }),
  );
});

/**
 * Takes the pictures of a project on a stage of which the script with the given text fails.
 * Gives how that ended and the command lines started.
 */
const takeOn = Effect.fnUntraced(function* (folders: ProjectFolders, broken: Option.Option<string>) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);
  const stage = yield* standInStage(folders, started, broken);
  const result = yield* takePictures(folders, PICTURES, ['card', 'opening', 'red-rails', 'score', 'show', 'warning']).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, stage), Effect.result);
  const processes = yield* Ref.get(started);

  return {
    lines: Array.map(processes, Struct.get('line')),
    result,
  };
});

/**
 * The names of the pictures that are due.
 */
const dueNames = (folders: ProjectFolders) => {
  return Effect.map(duePictures(folders, PICTURES), Array.map(Struct.get('name')));
};

/**
 * How bright a picture is, from 0 for black to 255 for white.
 */
const brightness = Effect.fnUntraced(function* (file: string) {
  const { channels } = yield* Effect.promise(() => {
    return sharp(file).stats();
  });

  return Math.round(channels[0]?.mean ?? 0);
});

layer(NodeServices.layer)('Taking the pictures of the docs', (it) => {
  it.effect('runs the sitting, then the Opening, the Score of an example, the Show and the warning each by itself, writes what they took in its size, and leaves none due', () => {
    return Effect.gen(function* () {
      const folders = yield* project;
      const { lines, result } = yield* takeOn(folders, Option.none());

      yield* Effect.fromResult(result);

      const sizes = yield* Effect.forEach(
        ['card.jpg', 'opening.webp', 'red-rails.webp', 'score.webp', 'show.webp', 'warning.webp'],
        Effect.fnUntraced(function* (file) {
          const light = yield* brightness(`${folders.pictures}/${file}`);

          const { format, height, width } = yield* Effect.promise(() => {
            return sharp(`${folders.pictures}/${file}`).metadata();
          });

          return `${format} ${width}x${height} ${light}`;
        }),
        {
          concurrency: 1,
        },
      );

      const due = yield* dueNames(folders);

      assert.deepStrictEqual(sizes, ['jpeg 120x63 255', 'webp 80x45 255', 'webp 160x90 255', 'webp 80x45 255', 'webp 80x45 255', 'webp 80x45 255']);
      assert.isTrue(String.startsWith(lines[0] ?? '', SITTING));
      assert.deepStrictEqual(Array.drop(lines, 1), [OPENING, ...scoreScripts(String.split(lines[2] ?? '', ' ').at(-1) ?? ''), SHOW, WARNING]);
      assert.deepStrictEqual(due, []);
    }).pipe(provideBuilt(Digest.layerWebCrypto));
  });

  it.effect('makes a picture and those cut from it due once an example it sends changes', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folders = yield* project;

      yield* takeOn(folders, Option.none());
      yield* fileSystem.writeFileString(`${folders.examples}/red-rails.json`, '{"functionName":"SetLasers"}');

      const due = yield* dueNames(folders);

      assert.deepStrictEqual(due, ['card', 'red-rails']);
    }).pipe(provideBuilt(Digest.layerWebCrypto));
  });

  it.effect('leaves none due for the input settings the editor writes, and every one for a setting', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folders = yield* project;

      yield* takeOn(folders, Option.none());
      yield* fileSystem.writeFileString(`${folders.stage}/Config/DefaultInput.ini`, 'written by the editor');

      const afterInput = yield* dueNames(folders);

      yield* fileSystem.writeFileString(`${folders.stage}/Config/a.ini`, 'b');

      const afterSetting = yield* dueNames(folders);

      assert.deepStrictEqual(afterInput, []);
      assert.deepStrictEqual(afterSetting, ['card', 'opening', 'red-rails', 'score', 'show', 'warning']);
    }).pipe(provideBuilt(Digest.layerWebCrypto));
  });

  it.effect('makes every one due once the Score that the stage brings changes', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folders = yield* project;

      yield* takeOn(folders, Option.none());
      yield* fileSystem.writeFileString(`${folders.stage}/Scores/a.score.json`, '{"Version":1}');

      const due = yield* dueNames(folders);

      assert.deepStrictEqual(due, ['card', 'opening', 'red-rails', 'score', 'show', 'warning']);
    }).pipe(provideBuilt(Digest.layerWebCrypto));
  });

  it.effect('changes nothing in the docs where the last script fails', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folders = yield* project;
      const { lines, result } = yield* takeOn(folders, Option.some('unreal:capture'));
      const failure = yield* Effect.flip(Effect.fromResult(result));
      const files = yield* fileSystem.readDirectory(folders.pictures);
      const light = yield* brightness(`${folders.pictures}/red-rails.webp`);
      const hasLedger = yield* fileSystem.exists(folders.ledger);

      assert.strictEqual(failure._tag, 'ToolFailed');
      assert.lengthOf(lines, 2);
      assert.deepStrictEqual(files, ['red-rails.webp']);
      assert.strictEqual(light, 0);
      assert.isFalse(hasLedger);
    }).pipe(provideBuilt(Digest.layerWebCrypto));
  });

  it.effect('starts no script where the ledger cannot be read', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folders = yield* project;

      yield* fileSystem.writeFileString(folders.ledger, '<<<<<<< HEAD');

      const { lines, result } = yield* takeOn(folders, Option.none());
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'RecipeFileUnreadable');
      assert.deepStrictEqual(lines, []);
    }).pipe(provideBuilt(Digest.layerWebCrypto));
  });
});

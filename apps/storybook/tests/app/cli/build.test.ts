import { assert, layer } from '@effect/vitest';
import { BROWSER_CASE_TIMEOUT } from '@microeinhundert/test-kit/browsers';
import { Array, Effect, FileSystem, Path, pipe, Record, Result, Schema, String } from 'effect';

import { FixtureStorybook, fixtureStorybookLayer } from '#tests/helpers/fixture-storybook.ts';
import { clickEntry, type Look, lookOf, opened, outsideOf, previewOf, storyFrameOf } from '#tests/helpers/shown-storybook.ts';

/**
 * The part of the list of a Storybook's pages the cases read.
 */
const decodeIndex = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      entries: Schema.Record(
        Schema.String,
        Schema.Struct({
          title: Schema.String,
        }),
      ),
    }),
  ),
);

/**
 * The part of the list of parts for agents the cases read.
 */
const decodeManifest = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      components: Schema.Record(
        Schema.String,
        Schema.Struct({
          description: Schema.optionalKey(Schema.String),
          summary: Schema.optionalKey(Schema.String),
        }),
      ),
    }),
  ),
);

/**
 * What a build says it was built from.
 */
const decodeRecord = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      folders: Schema.Array(Schema.String),
      hashes: Schema.String,
    }),
  ),
);

/**
 * What the stylesheet of the contributor that clips its page and names its own face makes of its note.
 */
const CLIPPED: Look = {
  color: 'rgb(200, 0, 0)',
  font: '"Fixture Face", monospace',
  overflow: 'clip',
};

/**
 * What the other contributor's stylesheet makes of its note:
 * it sets a colour and leaves the rest as the browser has it.
 */
const PLAIN: Look = {
  color: 'rgb(0, 0, 200)',
  font: 'initial',
  overflow: 'visible',
};

/**
 * The texts of every file of the built pages a browser reads as text, by path.
 */
const builtTexts = Effect.fn('builtTexts')(function* (pages: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const files = yield* fileSystem.readDirectory(pages, {
    recursive: true,
  });

  return yield* Effect.forEach(
    Array.filter(files, (file) => {
      return /\.(?:css|html|js|json|map)$/u.test(file);
    }),
    Effect.fnUntraced(function* (file) {
      const text = yield* fileSystem.readFileString(path.join(pages, file));

      return {
        file,
        text,
      };
    }),
    {
      concurrency: 8,
    },
  );
});

// The live clock, so that the limits of the server and of the page waits run out.
layer(fixtureStorybookLayer, {
  excludeTestServices: true,
  timeout: BROWSER_CASE_TIMEOUT,
})('The Storybook of a repository', (it) => {
  it.effect('shows every contributor it finds, under the names of its folders', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { pages } = yield* FixtureStorybook;
      const text = yield* fileSystem.readFileString(path.join(pages, 'index.json'));
      const { entries } = yield* decodeIndex(text);

      const titles = Record.map(entries, ({ title }) => {
        return title;
      });

      assert.deepStrictEqual(titles, {
        'fixture-clipped-foundations-colour--colour': 'Fixture/Clipped/Foundations/Colour',
        'fixture-clipped-note--docs': 'Fixture/Clipped/note',
        'fixture-clipped-note--main': 'Fixture/Clipped/note',
        'plain-note--docs': 'Plain/note',
        'plain-note--main': 'Plain/note',
        'plain-note--windowed': 'Plain/note',
      });
    });
  });

  it.effect(
    'draws a story with the stylesheet of its contributor alone, also after that of another',
    () => {
      return Effect.gen(function* () {
        const { asked, base, page } = yield* opened('?path=/story/fixture-clipped-note--main');
        const preview = yield* previewOf(page);
        const first = yield* lookOf(preview, 'Clipped');

        yield* clickEntry(page, 'plain-note');
        yield* clickEntry(page, 'plain-note--main');
        const second = yield* lookOf(preview, 'Plain');

        yield* clickEntry(page, 'fixture-clipped-note--main');
        const third = yield* lookOf(preview, 'Clipped');
        const outside = outsideOf(asked, base);

        assert.deepStrictEqual([first, second, third], [CLIPPED, PLAIN, CLIPPED]);
        assert.deepStrictEqual(outside, []);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'keeps the stylesheet of a contributor inside the frames of its docs page',
    () => {
      return Effect.gen(function* () {
        const { page } = yield* opened('?path=/docs/fixture-clipped-note--docs');
        const preview = yield* previewOf(page);
        const clipped = yield* storyFrameOf(preview, 'fixture-clipped-note--main');
        const first = yield* lookOf(clipped, 'Clipped');

        const around = yield* Effect.promise(() => {
          return preview.evaluate(() => {
            return [getComputedStyle(document.body).overflow, getComputedStyle(document.documentElement).getPropertyValue('--ink')];
          });
        });

        yield* clickEntry(page, 'plain-note');
        yield* clickEntry(page, 'plain-note--docs');
        const plain = yield* storyFrameOf(preview, 'plain-note--main');
        const second = yield* lookOf(plain, 'Plain');

        assert.deepStrictEqual([first, second], [CLIPPED, PLAIN]);
        assert.deepStrictEqual(around, ['visible', '']);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect(
    'opens a story by its own address',
    () => {
      return Effect.gen(function* () {
        const { page } = yield* opened('iframe.html?id=plain-note--main&viewMode=story');
        const look = yield* lookOf(page.mainFrame(), 'Plain');

        assert.deepStrictEqual(look, PLAIN);
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect('tells the public nothing of the machine that built it: no path, no source map, no page for its development', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { pages } = yield* FixtureStorybook;
      const texts = yield* builtTexts(pages);
      const checkout = path.resolve(import.meta.dirname, '..', '..', '..');

      const telling = Array.filterMap(texts, ({ file, text }) => {
        if (pipe(text, String.includes(checkout)) || pipe(file, String.endsWith('.map'))) {
          return Result.succeed(file);
        }

        return Result.failVoid;
      });

      const files = Array.map(texts, ({ file }) => {
        return file;
      });

      assert.deepStrictEqual(telling, []);
      assert.notInclude(files, 'project.json');
      assert.notInclude(files, 'manifests/components.html');
    });
  });

  it.effect('tells an agent what a part is for, in the one line its stories say so', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { pages } = yield* FixtureStorybook;
      const text = yield* fileSystem.readFileString(path.join(pages, 'manifests', 'components.json'));
      const { components } = yield* decodeManifest(text);

      assert.deepStrictEqual(components['plain-note'], {
        description: 'A note of this contributor, from `note.tsx`.',
        summary: 'Says one thing in plain words.',
      });
    });
  });

  it.effect(
    'shows a reader of a docs page the comment of the part without its tags',
    () => {
      return Effect.gen(function* () {
        const { page } = yield* opened('?path=/docs/plain-note--docs');
        const preview = yield* previewOf(page);

        const text = yield* Effect.promise(() => {
          return preview.getByText('A note of this contributor').textContent();
        });

        const shown = yield* Effect.promise(() => {
          return preview.locator('body').textContent();
        });

        assert.strictEqual(text, 'A note of this contributor, from note.tsx.');
        assert.notInclude(shown, '@summary');
      });
    },
    BROWSER_CASE_TIMEOUT,
  );

  it.effect('records what it was built from beside its pages', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { pages } = yield* FixtureStorybook;
      const text = yield* fileSystem.readFileString(path.join(path.dirname(pages), 'sources.json'));
      const record = yield* decodeRecord(text);

      assert.deepStrictEqual(record.folders, ['../host/.storybook', 'packages/plain/.storybook', 'packages/plain/src', 'projects/fixture/apps/clipped/.storybook', 'projects/fixture/apps/clipped/src']);
      assert.match(record.hashes, /^[\da-f]{64} {2}\S*packages\/plain\/src\/note\.tsx$/mu);
    });
  });
});

import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { failing, printedBy, printing, type ProcessAnswer, scriptedSpawner, type StartedProcess } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Option, Path, Ref, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import sharp from 'sharp';

import { publishScreenshots } from '#src/features/screenshots/lib/screenshot-publishing.ts';

/**
 * A folder of small screenshots under these names.
 */
const folderOf = Effect.fnUntraced(function* (files: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* fileSystem.makeTempDirectoryScoped();

  yield* Effect.forEach(
    files,
    (file) => {
      return Effect.promise(() => {
        return sharp({
          create: {
            background: 'white',
            channels: 3,
            height: 2,
            width: 2,
          },
        })
          .png()
          .toFile(path.join(folder, file));
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return folder;
});

/**
 * Publishes a folder to pull request 7 where GitHub answers so: gives the lines
 * it printed, how it failed where it did, and the calls of `gh`.
 */
const publish = Effect.fnUntraced(function* (folder: string, answer: ProcessAnswer = printing('')) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);

  const spawner = scriptedSpawner(started, (line) => {
    if (String.startsWith(line, 'git ')) {
      return printing('git@github.com:owner/name.git\n');
    }

    return answer;
  });

  const { logLines, value } = yield* publishScreenshots('.', 7, folder).pipe(Effect.flip, Effect.option, Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner), printedBy);
  const processes = yield* Ref.get(started);

  const lines = Array.map(processes, ({ line }) => {
    return line;
  });

  return {
    calls: Array.filter(lines, String.startsWith('gh ')),
    logLines,
    refusal: Option.map(value, ({ message }) => {
      return message;
    }),
  };
});

/**
 * The call that puts an artifact into pull request 7.
 */
const callFor = (name: string) => {
  return `gh api --method PUT --header X-GitHub-Api-Version: 2026-03-10 repos/owner/name/pulls/7/artifacts/${name} --input - --silent`;
};

layer(NodeServices.layer)('publishScreenshots', (it) => {
  it.effect('publishes one artifact for what a pair shows, also where one side is missing', () => {
    return Effect.gen(function* () {
      const folder = yield* folderOf(['before-landing-phone.png', 'after-landing-phone.png', 'after-search.png']);
      const { calls, logLines, refusal } = yield* publish(folder);

      assert.deepStrictEqual(refusal, Option.none());
      assert.deepStrictEqual(calls, [callFor('screenshots-landing-phone'), callFor('screenshots-search')]);
      assert.deepStrictEqual(logLines, ['screenshots-landing-phone: published', 'screenshots-search: published']);
    });
  });

  it.effect('publishes nothing of a folder with another file in it, or with none', () => {
    return Effect.gen(function* () {
      const mixed = yield* folderOf(['before-landing.png', 'landing.png']);
      const empty = yield* folderOf([]);
      const ofMixed = yield* publish(mixed);
      const ofEmpty = yield* publish(empty);

      assert.deepStrictEqual(ofMixed.refusal, Option.some(`${mixed} must hold screenshots named before-<what>.png and after-<what>.png, and nothing else.`));
      assert.isTrue(Option.isSome(ofEmpty.refusal));
      assert.deepStrictEqual(Array.appendAll(ofMixed.calls, ofEmpty.calls), []);
    });
  });

  it.effect('fails with the name of a file that is no picture', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* folderOf(['after-landing.png']);

      yield* fileSystem.writeFileString(`${folder}/after-landing.png`, 'no picture');

      const { calls, refusal } = yield* publish(folder);

      assert.include(Option.getOrThrow(refusal), `${folder}/after-landing.png could not be read as a picture`);
      assert.deepStrictEqual(calls, []);
    });
  });

  it.effect('fails with the name of an artifact that GitHub does not take', () => {
    return Effect.gen(function* () {
      const folder = yield* folderOf(['after-landing.png']);
      const { logLines, refusal } = yield* publish(folder, failing('HTTP 422'));

      assert.deepStrictEqual(refusal, Option.some('GitHub did not take the artifact screenshots-landing: gh failed with exit code 1.'));
      assert.deepStrictEqual(logLines, []);
    });
  });
});

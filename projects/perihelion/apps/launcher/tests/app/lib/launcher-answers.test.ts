import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { Array, Effect, ErrorReporter, FileSystem, Layer, Ref } from 'effect';
import { Etag, HttpPlatform } from 'effect/http';

import { loader } from '#src/app/http/changes.ts';
import { launcherAnswers } from '#src/app/lib/launcher-answers.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { stillStageLayer } from '#tests/helpers/recorded-stage.ts';
import { buildOf } from '#tests/helpers/server-build.ts';

/**
 * What serves files on this machine.
 */
const FILES_LAYER = Layer.provideMerge(HttpPlatform.layer, Layer.merge(Etag.layer, NodeServices.layer));

/**
 * A folder whose `client/` holds a script of the page and a folder nobody may look into, beside a file that is none of
 * the page's.
 */
const builtFolder = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const folder = yield* fileSystem.makeTempDirectoryScoped();

  yield* fileSystem.makeDirectory(`${folder}/client/assets`, {
    recursive: true,
  });
  yield* fileSystem.writeFileString(`${folder}/client/assets/page.js`, 'a script');
  // Empty, so it can be deleted with the rest: to look into it fails, whatever it holds.
  yield* fileSystem.makeDirectory(`${folder}/client/assets/locked`, {
    mode: 0o000,
  });
  yield* fileSystem.writeFileString(`${folder}/secret.js`, 'a secret');

  return folder;
});

/**
 * Asks a Launcher for an address: gives the status and the text of the answer.
 */
const answered = Effect.fnUntraced(
  function* (address: string) {
    const folder = yield* builtFolder;

    const answer = yield* launcherAnswers({
      build: buildOf({
        changes: {
          loader,
        },
      }),
      clientFolder: `${folder}/client`,
    });

    const response = yield* Effect.promise(() => {
      return answer(new Request(address));
    });

    const text = yield* Effect.promise(() => {
      return response.text();
    });

    return {
      status: response.status,
      text,
    };
  },
  Effect.scoped,
  provideBuilt(stillStageLayer(InstallState.cases.Unpacking.make({}))),
);

layer(FILES_LAYER)('launcherAnswers', (it) => {
  it.effect('gives a file of the page by its path', () => {
    return Effect.gen(function* () {
      const answer = yield* answered('launcher://app/assets/page.js');

      assert.deepStrictEqual(answer, {
        status: 200,
        text: 'a script',
      });
    });
  });

  it.effect.each([
    {
      address: 'launcher://app/assets/..%2f..%2fsecret.js',
    },
    {
      address: 'launcher://app/assets/%2e%2e%2f%2e%2e%2fsecret.js',
    },
    {
      address: 'launcher://app/assets/none.js',
    },
    {
      address: 'launcher://elsewhere/assets/page.js',
    },
  ])('has nothing at $address', ({ address }) => {
    return Effect.gen(function* () {
      const answer = yield* answered(address);

      assert.deepStrictEqual(answer, {
        status: 404,
        text: '',
      });
    });
  });

  it.effect('reports a file of the page that cannot be read', () => {
    return Effect.gen(function* () {
      const reported = yield* Ref.make<readonly string[]>([]);

      const reporter = ErrorReporter.make(({ error, fiber }) => {
        Effect.runSyncWith(fiber.context)(Ref.update(reported, Array.append(error.message)));
      });

      const answer = yield* answered('launcher://app/assets/locked/page.js').pipe(provideBuilt(ErrorReporter.layer([reporter])));
      const errors = yield* Ref.get(reported);

      assert.deepStrictEqual(answer, {
        status: 500,
        text: '',
      });
      assert.lengthOf(errors, 1);
    });
  });

  it.effect('gives everything else to the routes', () => {
    return Effect.gen(function* () {
      const { status, text } = yield* answered('launcher://app/changes');

      assert.strictEqual(status, 200);
      assert.include(text, 'Unpacking');
    });
  });
});

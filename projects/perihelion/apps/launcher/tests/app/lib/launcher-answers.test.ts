import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { InstallState } from '@microeinhundert/updates';
import { Array, Effect, ErrorReporter, FileSystem, Function, Layer, Ref } from 'effect';
import { Etag, HttpPlatform } from 'effect/http';

import { loader } from '#src/app/http/changes.ts';
import { launcherAnswers } from '#src/app/lib/launcher-answers.ts';
import { stillReportsLayer } from '#tests/helpers/recorded-reports.ts';
import { stillStageLayer } from '#tests/helpers/recorded-stage.ts';
import { buildOf } from '#tests/helpers/server-build.ts';
import { stillUpdateLayer, thisLauncherLayer } from '#tests/helpers/this-launcher.ts';

/**
 * What serves files on this machine.
 */
const FILES_LAYER = Layer.provideMerge(HttpPlatform.layer, Layer.merge(Etag.layer, NodeServices.layer));

/**
 * A folder whose `client/` holds a script of the page, one nobody may read and a folder nobody may look into, beside a
 * file that is none of the page's.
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
  yield* fileSystem.writeFileString(`${folder}/client/assets/locked.js`, 'a script nobody may read', {
    mode: 0o000,
  });
  yield* fileSystem.writeFileString(`${folder}/secret.js`, 'a secret');

  return folder;
});

/**
 * What stands for the text of an answer that ends before all of it was sent.
 */
const BROKEN_OFF = '(broken off)';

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

    const text = yield* Effect.tryPromise({
      catch: Function.constVoid,
      try: () => {
        return response.text();
      },
    }).pipe(Effect.orElseSucceed(Function.constant(BROKEN_OFF)));

    return {
      status: response.status,
      text,
    };
  },
  Effect.scoped,
  provideBuilt(Layer.mergeAll(stillStageLayer(InstallState.cases.Unpacking.make({})), stillReportsLayer, stillUpdateLayer(), thisLauncherLayer)),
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

  it.effect.each([
    {
      address: 'launcher://app/assets/locked/page.js',
      answer: {
        status: 500,
        text: '',
      },
      name: 'found',
    },
    {
      address: 'launcher://app/assets/locked.js',
      answer: {
        status: 200,
        text: BROKEN_OFF,
      },
      name: 'read',
    },
  ])('reports a file of the page that cannot be $name', ({ address, answer }) => {
    return Effect.gen(function* () {
      const reported = yield* Ref.make<readonly string[]>([]);

      const reporter = ErrorReporter.make(({ error, fiber }) => {
        Effect.runSyncWith(fiber.context)(Ref.update(reported, Array.append(error.message)));
      });

      const given = yield* answered(address).pipe(provideBuilt(ErrorReporter.layer([reporter])));
      const errors = yield* Ref.get(reported);

      assert.deepStrictEqual(given, answer);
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

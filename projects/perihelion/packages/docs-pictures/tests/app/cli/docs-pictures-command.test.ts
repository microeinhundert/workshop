import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { commandRuns, printedText } from '@microeinhundert/test-kit';
import { Effect, Record, String } from 'effect';
import { Digest } from 'effect/crypto';
import { TestConsole } from 'effect/testing';

import { docsPicturesCommand } from '#src/app/cli/docs-pictures-command.ts';
import { RECIPES } from '#src/features/recipes/model/recipes.ts';

/**
 * Runs `docs-pictures` with the given arguments.
 */
const run = commandRuns(docsPicturesCommand);

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('docs-pictures', (it) => {
  it.effect('says how many of all the pictures are due', () => {
    return Effect.gen(function* () {
      yield* run(['due']);

      const lines = yield* TestConsole.logLines;

      assert.isTrue(String.includes(printedText(lines), `of ${Record.size(RECIPES)} pictures are due.`));
    }).pipe(provideBuilt(Digest.layerWebCrypto));
  });

  it.effect('refuses to take a picture it has no recipe for, before the stage starts', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(run(['take', 'flame']));

      assert.strictEqual(failure._tag, 'PictureUnknown');
    }).pipe(provideBuilt(Digest.layerWebCrypto));
  });
});

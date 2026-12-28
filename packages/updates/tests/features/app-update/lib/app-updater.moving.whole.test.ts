import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { Effect, Path } from 'effect';

import { EDITOR } from '#tests/helpers/example-products.ts';
import { buildAt, putStandIn, standInPlaces, toldWithOpened } from '#tests/helpers/stand-in-apps.ts';
import { opensUpTo, ranOnce, WHOLE_RUN_TIMEOUT } from '#tests/helpers/whole-runs.ts';

layer(NodeServices.layer, {
  excludeTestServices: true,
})('A move of an app from its start to its end', (it) => {
  it.effect(
    'opens the app from its new place once the one that moved has quit, and tells it so',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;
        const places = yield* standInPlaces;
        const translocated = path.join(places.root, 'AppTranslocation', '5B0F2D3C', 'd', EDITOR.bundle);

        yield* putStandIn(translocated, '1.4.0', 'works');

        const told = yield* ranOnce('moving-editor-program.ts', places, {
          EDITOR_APPLICATIONS: path.dirname(places.bundle),
          EDITOR_BUNDLE: translocated,
        });

        const opened = yield* opensUpTo(places, 1);
        const copy = yield* buildAt(places.bundle);
        const toldCopy = yield* toldWithOpened(places);

        assert.strictEqual(told, 'moved');
        deepStrictEqual(opened, ['1.4.0']);
        assertSome(copy, '1.4.0');
        deepStrictEqual(toldCopy, ['--args --moved-here']);
      });
    },
    WHOLE_RUN_TIMEOUT,
  );
});

import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path } from 'effect';

import { OPENING_SECOND, OPENING_VIEW } from '#src/shared/model/stage-opening.ts';

/**
 * The text of a public header of the stage's runtime module.
 */
const headerText = Effect.fnUntraced(function* (name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(import.meta.dirname, '../../../Source/Perihelion/Public', name));
});

layer(NodeServices.layer)('The opening of the stage', (it) => {
  it.effect('is the View and the second the C++ opens on, so that a record names what the frame shows', () => {
    return Effect.gen(function* () {
      const viewCommand = yield* headerText('PerihelionViewCommand.h');
      const transport = yield* headerText('PerihelionTransport.h');

      assert.strictEqual(OPENING_VIEW, 'floor');
      assert.include(viewCommand, 'EPerihelionView View = EPerihelionView::Floor;');
      assert.include(transport, `double LaunchSeconds = ${OPENING_SECOND};`);
    });
  });
});

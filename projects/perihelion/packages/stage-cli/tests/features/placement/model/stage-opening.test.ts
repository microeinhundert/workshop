import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { OPENING_SECOND, OPENING_VIEW } from '#src/features/placement/model/stage-opening.ts';
import { stageFile } from '#tests/helpers/stage-workspace.ts';

/**
 * The text of a public header of the stage's runtime module.
 */
const headerText = (name: string) => {
  return stageFile(`Source/Perihelion/Public/${name}`);
};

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

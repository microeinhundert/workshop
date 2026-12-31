import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { LAUNCH_SECOND, LAUNCH_VIEW } from '#src/features/placement/model/stage-launch.ts';
import { stageFile } from '#tests/helpers/stage-workspace.ts';

/**
 * The text of a public header of the stage's runtime module.
 */
const headerText = (name: string) => {
  return stageFile(`Source/Perihelion/Public/${name}`);
};

layer(NodeServices.layer)('The launch of the stage', (it) => {
  it.effect('is at the View and the second the C++ launches at, so that a record names what the frame shows', () => {
    return Effect.gen(function* () {
      const viewCommand = yield* headerText('PerihelionViewCommand.h');
      const transport = yield* headerText('PerihelionTransport.h');

      assert.strictEqual(LAUNCH_VIEW, 'floor');
      assert.include(viewCommand, 'EPerihelionView View = EPerihelionView::Floor;');
      assert.include(transport, `double LaunchSeconds = ${LAUNCH_SECOND};`);
    });
  });
});

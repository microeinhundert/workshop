import { assert, describe, it } from '@effect/vitest';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { ScreenProgress, titleOf } from '#src/pages/launcher-page/screen-parts.ts';
import { PLAYED, screenOfRun } from '#tests/helpers/seen-screens.ts';

/**
 * What the page knows of a Stage it has asked to close.
 */
const STOP_ASKED = {
  isStopAsked: true,
};

describe('launcherScreen of a Stage that was asked to close', () => {
  it.each([
    {
      name: 'starts',
      run: StageRun.cases.Starting.make({}),
    },
    {
      name: 'warns',
      run: StageRun.cases.Running.make({
        isFlashWarningGiven: false,
        isPlaying: false,
        seconds: 0,
      }),
    },
    {
      name: 'plays',
      run: StageRun.cases.Running.make({
        isFlashWarningGiven: true,
        isPlaying: true,
        seconds: 12,
      }),
    },
  ])('says that it closes while it still $name, with nothing to press and no moment of the Show', ({ run }) => {
    const screen = screenOfRun(run, PLAYED, STOP_ASKED);

    assert.strictEqual(titleOf(screen), 'Closing the Stage');
    assert.deepStrictEqual(screen.light, {
      kind: 'falling',
    });
    assert.deepStrictEqual(screen.actions, []);
    assert.deepNestedPropertyVal(screen, 'progress', ScreenProgress.cases.Work.make({}));
  });

  it.each([
    {
      name: 'closed',
      run: StageRun.cases.Stopped.make({}),
    },
    {
      name: 'lost',
      run: StageRun.cases.Lost.make({}),
    },
  ])('shows the $name Stage as it is', ({ run }) => {
    const screen = screenOfRun(run, PLAYED, STOP_ASKED);

    assert.deepStrictEqual(screen, screenOfRun(run));
  });
});

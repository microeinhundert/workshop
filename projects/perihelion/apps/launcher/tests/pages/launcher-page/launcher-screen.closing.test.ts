import { assert, describe, it } from '@effect/vitest';

import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageVersion } from '#src/features/install/model/stage-release.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { launcherScreen } from '#src/pages/launcher-page/launcher-screen.ts';
import { ScreenProgress, titleOf } from '#src/pages/launcher-page/screen-parts.ts';

/**
 * The screen of an installed Stage, which was asked to close or not.
 */
const screenOf = (run: StageRun, isStopAsked: boolean) => {
  return launcherScreen(
    {
      install: InstallState.cases.Installed.make({
        version: StageVersion.make('1.4.0'),
      }),
      run,
    },
    {
      isStopAsked,
    },
  );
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
    const screen = screenOf(run, true);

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
    const screen = screenOf(run, true);

    assert.deepStrictEqual(screen, screenOf(run, false));
  });
});

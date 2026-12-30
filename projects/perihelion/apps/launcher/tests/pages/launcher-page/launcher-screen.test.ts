import { assert, describe, it } from '@effect/vitest';
import { InstallState } from '@microeinhundert/updates';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { type LauncherScreen, ScreenProgress, titleOf } from '#src/pages/launcher-page/screen-parts.ts';
import { commandsOf, screenOfInstall, screenOfRun, screenOfRunning, STOPPED, wordsOf } from '#tests/helpers/seen-screens.ts';

/**
 * What goes on while a poster is shown. A page shows nothing of it.
 */
const progressOf = (screen: LauncherScreen): ScreenProgress => {
  if (screen.kind !== 'poster') {
    return assert.fail(`"${titleOf(screen)}" is a page`);
  }

  return screen.progress;
};

describe('launcherScreen', () => {
  it('lights the name as far as the download is', () => {
    const screen = screenOfInstall(
      InstallState.cases.Downloading.make({
        received: 500_000_000,
        size: 2_000_000_000,
      }),
    );

    assert.deepStrictEqual(screen.light, {
      kind: 'fill',
      part: 0.25,
    });
    assert.deepStrictEqual(
      progressOf(screen),
      ScreenProgress.cases.Download.make({
        amount: '0.5 GB of 2.0 GB',
        part: 0.25,
        percent: '25%',
      }),
    );
  });

  it('writes a small download in megabytes', () => {
    const screen = screenOfInstall(
      InstallState.cases.Downloading.make({
        received: 1_000_000,
        size: 40_000_000,
      }),
    );

    assert.propertyVal(progressOf(screen), 'amount', '1.0 MB of 40.0 MB');
  });

  it.each([
    {
      install: InstallState.cases.Checking.make({}),
    },
    {
      install: InstallState.cases.Unpacking.make({}),
    },
  ])('shows that work goes on while it is $install._tag, with nothing to press', ({ install }) => {
    const screen = screenOfInstall(install);

    assert.deepStrictEqual(screen.actions, []);
    assert.deepStrictEqual(progressOf(screen), ScreenProgress.cases.Work.make({}));
  });

  it('says that the version of a ready Stage is that of the Stage, beside a notice that may name one of the Launcher', () => {
    assert.include(wordsOf(screenOfRun(STOPPED)), 'Stage 1.4.0 opens in its own window.');
  });

  it.each([
    {
      command: 'start',
      run: STOPPED,
    },
    {
      command: 'stop',
      run: StageRun.cases.Starting.make({}),
    },
    {
      command: 'start',
      run: StageRun.cases.Lost.make({}),
    },
    {
      command: 'start',
      run: StageRun.cases.PortTaken.make({}),
    },
    {
      command: 'start',
      run: StageRun.cases.VersionMismatch.make({}),
    },
  ])('offers to $command while the Stage is $run._tag', ({ command, run }) => {
    assert.deepStrictEqual(commandsOf(screenOfRun(run)), [command]);
  });

  it.each([
    {
      commands: ['play', 'rewind', 'stop'],
      isPlaying: false,
      light: 'line-low',
      title: 'The Show is paused',
    },
    {
      commands: ['pause', 'stop'],
      isPlaying: true,
      light: 'line',
      title: 'The Show is playing',
    },
  ])('says "$title" with its moment, and offers to $commands.0', ({ commands, isPlaying, light, title }) => {
    const screen = screenOfRunning(true, isPlaying);

    assert.strictEqual(titleOf(screen), title);
    assert.deepStrictEqual(commandsOf(screen), commands);
    assert.strictEqual<string>(screen.light.kind, light);
    assert.propertyVal(screen.light, 'part', 0.4);
    assert.deepStrictEqual(
      progressOf(screen),
      ScreenProgress.cases.Show.make({
        seconds: 36,
      }),
    );
  });

  it.each([
    {
      light: 'absent',
      name: 'a Stage that is looked for',
      screen: screenOfInstall(InstallState.cases.Checking.make({})),
    },
    {
      light: 'packed',
      name: 'a Stage that is unpacked',
      screen: screenOfInstall(InstallState.cases.Unpacking.make({})),
    },
    {
      light: 'lit',
      name: 'a ready Stage',
      screen: screenOfRun(STOPPED),
    },
    {
      light: 'rising',
      name: 'a Stage that starts',
      screen: screenOfRun(StageRun.cases.Starting.make({})),
    },
    {
      light: 'unlit',
      name: 'a warning',
      screen: screenOfRunning(false),
    },
    {
      light: 'low',
      name: 'a Stage that has closed',
      screen: screenOfRun(StageRun.cases.Lost.make({})),
    },
    {
      light: 'outline',
      name: 'another Stage in its place',
      screen: screenOfRun(StageRun.cases.PortTaken.make({})),
    },
    {
      light: 'outline',
      name: 'a Stage of another version',
      screen: screenOfRun(StageRun.cases.VersionMismatch.make({})),
    },
  ])('shows $name by the light in the name', ({ light, screen }) => {
    assert.strictEqual<string>(screen.light.kind, light);
  });
});

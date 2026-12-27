import { assert, describe, it } from '@effect/vitest';
import { Array, Number, pipe, String, Struct } from 'effect';

import { ArchiveDamaged, DiskFull, type InstallFailure, LibraryUnusable, ReleaseMissing, ReleasesUntrusted, SourceUnknown, SourceUnreachable } from '#src/features/install/model/install-failures.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageVersion } from '#src/features/install/model/stage-release.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { launcherScreen } from '#src/pages/launcher-page/launcher-screen.ts';
import { type LauncherScreen, litPart, ScreenProgress, titleOf } from '#src/pages/launcher-page/screen-parts.ts';

/**
 * A Stage that does not run.
 */
const STOPPED = StageRun.cases.Stopped.make({});

/**
 * What the cause of every failure says, which no screen may repeat to the person.
 */
const CAUSE_TEXT = 'ECONNRESET at socket 7';

/**
 * A failure of each kind, that of a build without a source first.
 */
const failures = (): readonly InstallFailure[] => {
  const cause = new Error(CAUSE_TEXT);

  return [
    SourceUnknown.make({}),
    SourceUnreachable.make({
      cause,
    }),
    ReleasesUntrusted.make({
      cause,
    }),
    ReleaseMissing.make({}),
    DiskFull.make({
      missing: 1_500_000_000,
    }),
    ArchiveDamaged.make({
      cause,
    }),
    LibraryUnusable.make({
      cause,
    }),
  ];
};

/**
 * The commands a screen offers, in their order.
 */
const commandsOf = ({ actions }: LauncherScreen) => {
  return Array.map(actions, Struct.get('command'));
};

/**
 * The screen of an installation while no Stage runs.
 */
const screenOfInstall = (install: InstallState) => {
  return launcherScreen(
    {
      install,
      reports: 'declined',
      run: STOPPED,
    },
    {
      isStopAsked: false,
    },
  );
};

/**
 * The screen of an installation that ended in the failure.
 */
const screenOfFailure = (failure: InstallFailure) => {
  return screenOfInstall(
    InstallState.cases.Failed.make({
      failure,
    }),
  );
};

/**
 * The screen of an installed Stage.
 */
const screenOfRun = (run: StageRun) => {
  return launcherScreen(
    {
      install: InstallState.cases.Installed.make({
        version: StageVersion.make('1.4.0'),
      }),
      reports: 'declined',
      run,
    },
    {
      isStopAsked: false,
    },
  );
};

/**
 * The screen of a Stage that runs, paused unless it plays.
 */
const screenOfRunning = (isFlashWarningGiven: boolean, isPlaying = false) => {
  return screenOfRun(
    StageRun.cases.Running.make({
      isFlashWarningGiven,
      isPlaying,
      seconds: 12,
    }),
  );
};

describe('launcherScreen', () => {
  it('offers to try again after every failure but that of a build without a source', () => {
    const screens = Array.map(failures(), screenOfFailure);

    assert.deepStrictEqual(Array.map(screens, commandsOf), [[], ['retry'], ['retry'], ['retry'], ['retry'], ['retry'], ['retry']]);
  });

  it('gives every failure words of its own, with the light out and without its cause', () => {
    const screens = Array.map(failures(), screenOfFailure);
    const titles = Array.map(screens, titleOf);
    const texts = Array.map(screens, Struct.get('text'));

    assert.lengthOf(Array.dedupe(titles), 7);
    assert.lengthOf(Array.dedupe(texts), 7);
    assert.notInclude(Array.join([...titles, ...texts], ' '), CAUSE_TEXT);
    assert.deepStrictEqual(Array.dedupe(Array.map(screens, Struct.get('light'))), ['out']);
  });

  it('names the space that is missing', () => {
    const { text } = screenOfFailure(
      DiskFull.make({
        missing: 1_500_000_000,
      }),
    );

    assert.include(text, '1.5 GB');
  });

  it('lights the name as far as the download is', () => {
    const { light, progress } = screenOfInstall(
      InstallState.cases.Downloading.make({
        received: 500_000_000,
        size: 2_000_000_000,
      }),
    );

    assert.strictEqual(light, 'arriving');
    assert.strictEqual(litPart(progress), 0.25);
    assert.deepStrictEqual(
      progress,
      ScreenProgress.cases.Download.make({
        amount: '0.5 GB of 2.0 GB',
        part: 0.25,
        percent: '25%',
      }),
    );
  });

  it('lights the whole name where nothing is downloaded', () => {
    const { progress } = screenOfInstall(InstallState.cases.Unpacking.make({}));

    assert.strictEqual(litPart(progress), 1);
  });

  it('writes a small download in megabytes', () => {
    const { progress } = screenOfInstall(
      InstallState.cases.Downloading.make({
        received: 1_000_000,
        size: 40_000_000,
      }),
    );

    assert.propertyVal(progress, 'amount', '1.0 MB of 40.0 MB');
  });

  it.each([
    {
      install: InstallState.cases.Checking.make({}),
    },
    {
      install: InstallState.cases.Unpacking.make({}),
    },
  ])('shows that work goes on while it is $install._tag, with nothing to press', ({ install }) => {
    const { actions, progress } = screenOfInstall(install);

    assert.deepStrictEqual(actions, []);
    assert.deepStrictEqual(progress, ScreenProgress.cases.Work.make({}));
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
    const screen = screenOfRun(run);

    assert.deepStrictEqual<readonly string[]>(commandsOf(screen), [command]);
  });

  it('shows the warning of flashing light, and no way to play, before the Show can', () => {
    const screen = screenOfRunning(false);

    assert.deepStrictEqual(commandsOf(screen), ['soften', 'flash', 'stop']);
    assert.deepStrictEqual(screen.progress, ScreenProgress.cases.None.make({}));
  });

  it('warns of seizures first, and promises no more of softened flashes than a lower risk', () => {
    const { text } = screenOfRunning(false);

    assert.match(text, /^Flashing lights can set off seizures in people with photosensitive epilepsy\./u);
    assert.include(text, 'up to 3 times a second');
    assert.include(text, 'That lowers the risk, but doesn’t remove it.');
  });

  it('says whether the Show plays or is paused', () => {
    const paused = screenOfRunning(true);
    const playing = screenOfRunning(true, true);

    assert.strictEqual(titleOf(paused), 'The Show is paused');
    assert.strictEqual(titleOf(playing), 'The Show is playing');
  });

  it('shows the timeline of the Show once the warning is answered', () => {
    const screen = screenOfRunning(true);

    assert.deepStrictEqual(commandsOf(screen), ['stop']);
    assert.strictEqual(screen.progress._tag, 'Show');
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
      light: 'full',
      name: 'a ready Stage',
      screen: screenOfRun(STOPPED),
    },
    {
      light: 'rising',
      name: 'a Stage that starts',
      screen: screenOfRun(StageRun.cases.Starting.make({})),
    },
    {
      light: 'aside',
      name: 'a warning',
      screen: screenOfRunning(false),
    },
    {
      light: 'full',
      name: 'a playing Show',
      screen: screenOfRunning(true, true),
    },
    {
      light: 'low',
      name: 'a paused Show',
      screen: screenOfRunning(true),
    },
    {
      light: 'low',
      name: 'a Stage that has closed',
      screen: screenOfRun(StageRun.cases.Lost.make({})),
    },
    {
      light: 'out',
      name: 'another Stage in its place',
      screen: screenOfRun(StageRun.cases.PortTaken.make({})),
    },
    {
      light: 'out',
      name: 'a Stage of another version',
      screen: screenOfRun(StageRun.cases.VersionMismatch.make({})),
    },
  ])('shows $name by the light in the name', ({ light, screen }) => {
    assert.strictEqual<string>(screen.light, light);
  });

  it('gives every title two lines, neither of which is longer than the room beside the words', () => {
    const screens = [...Array.map(failures(), screenOfFailure), screenOfRun(STOPPED), screenOfRun(StageRun.cases.Lost.make({})), screenOfRun(StageRun.cases.PortTaken.make({})), screenOfRun(StageRun.cases.VersionMismatch.make({}))];
    const lengths = pipe(screens, Array.flatMap(Struct.get('title')), Array.map(String.length));

    assert.isAtLeast(Number.ReducerMin.combineAll(lengths), 1);
    assert.isAtMost(Number.ReducerMax.combineAll(lengths), 19);
  });
});

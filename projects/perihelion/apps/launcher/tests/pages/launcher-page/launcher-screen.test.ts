import { assert, describe, it } from '@effect/vitest';
import { Array, Struct } from 'effect';

import { ArchiveDamaged, DiskFull, type InstallFailure, LibraryUnusable, ReleaseMissing, ReleasesUntrusted, SourceUnknown, SourceUnreachable } from '#src/features/install/model/install-failures.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageVersion } from '#src/features/install/model/stage-release.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { launcherScreen } from '#src/pages/launcher-page/launcher-screen.ts';
import { type LauncherScreen, ScreenLine } from '#src/pages/launcher-page/screen-parts.ts';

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
  return launcherScreen({
    install,
    run: STOPPED,
  });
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
  return launcherScreen({
    install: InstallState.cases.Installed.make({
      version: StageVersion.make('1.4.0'),
    }),
    run,
  });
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

  it('gives every failure words of its own, in the dark and without its cause', () => {
    const screens = Array.map(failures(), screenOfFailure);
    const titles = Array.map(screens, Struct.get('title'));
    const texts = Array.map(screens, Struct.get('text'));

    assert.lengthOf(Array.dedupe(titles), 7);
    assert.lengthOf(Array.dedupe(texts), 7);
    assert.notInclude(Array.join([...titles, ...texts], ' '), CAUSE_TEXT);
    assert.deepStrictEqual(Array.dedupe(Array.map(screens, Struct.get('lit'))), [0]);
  });

  it('names the space that is missing', () => {
    const { text } = screenOfFailure(
      DiskFull.make({
        missing: 1_500_000_000,
      }),
    );

    assert.include(text, '1.5 GB');
  });

  it('lights the picture as far as the download is', () => {
    const { line, lit } = screenOfInstall(
      InstallState.cases.Downloading.make({
        received: 500_000_000,
        size: 2_000_000_000,
      }),
    );

    assert.strictEqual(lit, 0.25);
    assert.deepStrictEqual(
      line,
      ScreenLine.cases.Download.make({
        amount: '0.5 GB of 2.0 GB',
        part: 0.25,
        percent: '25%',
      }),
    );
  });

  it('writes a small download in megabytes', () => {
    const { line } = screenOfInstall(
      InstallState.cases.Downloading.make({
        received: 1_000_000,
        size: 40_000_000,
      }),
    );

    assert.propertyVal(line, 'amount', '1.0 MB of 40.0 MB');
  });

  it.each([
    {
      install: InstallState.cases.Checking.make({}),
    },
    {
      install: InstallState.cases.Unpacking.make({}),
    },
  ])('shows that work goes on while it is $install._tag, with nothing to press', ({ install }) => {
    const { actions, line } = screenOfInstall(install);

    assert.deepStrictEqual(actions, []);
    assert.deepStrictEqual(line, ScreenLine.cases.Work.make({}));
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
    assert.deepStrictEqual(screen.line, ScreenLine.cases.None.make({}));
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

    assert.strictEqual(paused.title, 'The Show is paused');
    assert.strictEqual(playing.title, 'The Show is playing');
  });

  it('shows the timeline of the Show once the warning is answered', () => {
    const screen = screenOfRunning(true);

    assert.deepStrictEqual(commandsOf(screen), ['stop']);
    assert.strictEqual(screen.line._tag, 'Show');
  });

  it('keeps the line full once the download has arrived', () => {
    const screen = screenOfRun(STOPPED);

    assert.deepStrictEqual(screen.line, ScreenLine.cases.Done.make({}));
  });

  it.each([
    {
      light: 'full',
      name: 'a ready Stage',
      screen: screenOfRun(STOPPED),
      sign: 'none',
    },
    {
      light: 'growing',
      name: 'work that goes on',
      screen: screenOfInstall(InstallState.cases.Checking.make({})),
      sign: 'none',
    },
    {
      light: 'out',
      name: 'a warning',
      screen: screenOfRunning(false),
      sign: 'warning',
    },
    {
      light: 'full',
      name: 'a playing Show',
      screen: screenOfRunning(true, true),
      sign: 'none',
    },
    {
      light: 'low',
      name: 'a paused Show',
      screen: screenOfRunning(true),
      sign: 'none',
    },
    {
      light: 'low',
      name: 'a Stage that has closed',
      screen: screenOfRun(StageRun.cases.Lost.make({})),
      sign: 'none',
    },
    {
      light: 'out',
      name: 'a Stage that cannot be used',
      screen: screenOfRun(StageRun.cases.PortTaken.make({})),
      sign: 'trouble',
    },
  ])('shows $name by its light and its sign', ({ light, screen, sign }) => {
    assert.strictEqual<string>(screen.light, light);
    assert.strictEqual<string>(screen.sign, sign);
  });

  it('puts the sign of trouble on every failure', () => {
    const screens = Array.map(failures(), screenOfFailure);

    assert.deepStrictEqual(Array.dedupe(Array.map(screens, Struct.get('sign'))), ['trouble']);
  });
});

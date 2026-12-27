import { assert, describe, it } from '@effect/vitest';
import { InstallState } from '@microeinhundert/updates';
import { Array, Function, Option, Struct } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { type LauncherHeader, launcherView } from '#src/pages/launcher-page/launcher-view.ts';
import { DOWNLOADING, failedOnDisk, installing, LOST, type PageState, READY, running, showing, shown, UNPACKING, UNTOUCHED } from '#tests/helpers/viewed-launcher.ts';

/**
 * What stands in the header because of the screen below it.
 */
type ScreenHeader = Omit<LauncherHeader, 'notice'>;

/**
 * What stands in the header because of the screen below it, before anything was pressed.
 */
const headerOver = (snapshot: LauncherSnapshot): ScreenHeader => {
  return Struct.omit(launcherView(snapshot, UNTOUCHED).header, ['notice']);
};

/**
 * A screen of the Stage the settings are opened over.
 */
interface OpenedOver {
  readonly name: string;
  readonly stage: LauncherSnapshot;
  readonly stageKey: 'flash-warning' | 'ready' | 'running';
}

/**
 * The screens nobody may lose a message over: the one that waits, a Show and its warning.
 */
const OPENED_OVER: readonly OpenedOver[] = [
  {
    name: 'a ready Stage',
    stage: READY,
    stageKey: 'ready',
  },
  {
    name: 'a playing Show',
    stage: showing(true),
    stageKey: 'running',
  },
  {
    name: 'the warning',
    stage: showing(false),
    stageKey: 'flash-warning',
  },
];

/**
 * The page whose reports were opened over a screen of the Stage, while they stood as in the snapshot.
 */
const openedOn = (stageKey: OpenedOver['stageKey'], { reports }: LauncherSnapshot): PageState => {
  return {
    ...UNTOUCHED,
    reports: {
      answering: Option.none(),
      isUnsaved: false,
      openedOn: Option.some({
        reports,
        stageKey,
      }),
    },
  };
};

/**
 * The page on which an answer could not be saved.
 */
const UNSAVED: PageState = {
  ...UNTOUCHED,
  reports: {
    answering: Option.none(),
    isUnsaved: true,
    openedOn: Option.none(),
  },
};

/**
 * A Launcher whose Stage is ready and that sends reports.
 */
const AGREED: LauncherSnapshot = {
  ...READY,
  reports: 'agreed',
};

/**
 * What the page's buttons do.
 */
const commandsOf = (snapshot: LauncherSnapshot, state: PageState) => {
  return Array.map(launcherView(snapshot, state).screen.actions, Struct.get('command'));
};

describe('the view of reports', () => {
  it.each([
    {
      name: 'the download has begun',
      snapshot: DOWNLOADING,
    },
    {
      name: 'the Stage is unpacked',
      snapshot: UNPACKING,
    },
    {
      name: 'the Stage is there',
      snapshot: READY,
    },
    {
      name: 'the Stage has closed',
      snapshot: LOST,
    },
  ])('asks on a page of its own once $name', ({ snapshot }) => {
    assert.deepStrictEqual(shown(snapshot), ['page', 'question']);
    assert.deepStrictEqual(commandsOf(snapshot, UNTOUCHED), ['agree', 'decline']);
  });

  it.each([
    {
      key: 'checking',
      snapshot: Function.constant(installing(InstallState.cases.Checking.make({}))),
    },
    {
      key: 'starting',
      snapshot: Function.constant(running(StageRun.cases.Starting.make({}))),
    },
    {
      key: 'running',
      snapshot: Function.constant(showing(true)),
    },
    {
      key: 'flash-warning',
      snapshot: Function.constant(showing(false)),
    },
    {
      key: 'port-taken',
      snapshot: Function.constant(running(StageRun.cases.PortTaken.make({}))),
    },
    {
      key: 'disk-full',
      snapshot: failedOnDisk,
    },
  ])('does not ask over the screen $key', ({ key, snapshot }) => {
    assert.strictEqual(launcherView(snapshot(), UNTOUCHED).screen.key, key);
  });

  it('never asks in a build that has nowhere to report to, which says nothing of reports', () => {
    const snapshot: LauncherSnapshot = {
      ...READY,
      reports: 'unavailable',
    };

    assert.deepStrictEqual(shown(snapshot), ['poster', 'ready']);
    assert.deepStrictEqual(headerOver(snapshot), {
      link: Option.none(),
      start: Option.none(),
      status: Option.none(),
    });
  });

  it('holds nothing up: its header says how far the Stage is, and starts it once it is there', () => {
    assert.deepStrictEqual(headerOver(DOWNLOADING), {
      link: Option.none(),
      start: Option.none(),
      status: Option.some({
        figure: Option.some({
          part: 0.34,
          text: '34%',
        }),
        text: 'Downloading the Stage',
      }),
    });
    assert.deepStrictEqual<ScreenHeader>(headerOver(READY), {
      link: Option.none(),
      start: Option.some({
        command: 'start',
        label: 'Start the Stage',
        rank: 'main',
      }),
      status: Option.some({
        figure: Option.none(),
        text: 'The Stage is ready',
      }),
    });
  });

  it('can close the question again where the person opened it while it waits', () => {
    const snapshot = showing(true);

    assert.deepStrictEqual(commandsOf(snapshot, openedOn('running', snapshot)), ['agree', 'decline', 'close']);
  });

  it('opens the settings from the line in the header, which they take the place of', () => {
    const closed = launcherView(AGREED, UNTOUCHED);
    const opened = launcherView(AGREED, openedOn('ready', AGREED));

    assert.deepStrictEqual(closed.header.link, Option.some('Reports are on'));
    assert.deepStrictEqual([opened.screen.kind, opened.screen.key], ['page', 'reports']);
    assert.deepStrictEqual(opened.header.link, Option.none());
    assert.deepStrictEqual(commandsOf(AGREED, openedOn('ready', AGREED)), ['decline', 'close']);
  });

  it('closes the settings once another answer holds', () => {
    const declined: LauncherSnapshot = {
      ...READY,
      reports: 'declined',
    };

    assert.deepStrictEqual(shown(declined, openedOn('ready', AGREED)), ['poster', 'ready']);
  });

  it.each(OPENED_OVER)('offers a no that is not kept again whenever the settings are opened over $name', ({ stage, stageKey }) => {
    const unkept: LauncherSnapshot = {
      ...stage,
      reports: 'declinedUnkept',
    };

    const kept: LauncherSnapshot = {
      ...unkept,
      reports: 'declined',
    };

    const opened = openedOn(stageKey, unkept);
    const { header, screen } = launcherView(unkept, UNTOUCHED);

    assert.strictEqual(screen.key, stageKey);
    assert.deepStrictEqual(header.link, Option.some('Reports are off'));
    assert.deepStrictEqual(shown(unkept, opened), ['page', 'reports']);
    assert.deepStrictEqual(commandsOf(unkept, opened), ['decline', 'close']);
    assert.strictEqual(launcherView(kept, opened).screen.key, stageKey);
  });

  it.each([
    {
      name: 'opened by itself',
      state: UNTOUCHED,
    },
    {
      name: 'was opened over a warning',
      stage: showing(false),
      state: openedOn('flash-warning', READY),
    },
  ])('keeps the question as it was where it $name until the answer is written down', ({ stage = READY, state }) => {
    const answered: LauncherSnapshot = {
      ...stage,
      reports: 'declined',
    };

    const { screen } = launcherView(answered, {
      ...state,
      reports: {
        ...state.reports,
        answering: Option.some('unasked'),
      },
    });

    assert.strictEqual(screen.key, 'question');
  });

  it('gives way to a warning that appears, and opens over one that was there', () => {
    const warning: LauncherSnapshot = {
      ...showing(false),
      reports: 'agreed',
    };

    assert.strictEqual(launcherView(warning, openedOn('ready', warning)).screen.key, 'flash-warning');
    assert.strictEqual(launcherView(warning, openedOn('flash-warning', warning)).screen.key, 'reports');
  });

  it('stays where an answer could not be saved, but not over a warning', () => {
    const warning: LauncherSnapshot = {
      ...showing(false),
      reports: 'agreed',
    };

    assert.strictEqual(launcherView(AGREED, UNSAVED).screen.key, 'reports');
    assert.strictEqual(launcherView(warning, UNSAVED).screen.key, 'flash-warning');
  });
});

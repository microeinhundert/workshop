import { LookupTable } from '@microeinhundert/effect-kit';
import { VersionNumber } from '@microeinhundert/updates';
import { Array, Effect, Function, Option, Struct } from 'effect';
import { createContext, type ReactElement, useContext, useState } from 'react';
import { type ActionFunctionArgs, createRoutesStub } from 'react-router';

import { LauncherNotReplaced } from '#src/features/launcher-update/model/launcher-update-failures.ts';
import { OpeningNotKept } from '#src/features/opening/model/opening-failures.ts';
import { StageCommandRefused, StageCommandUnanswered } from '#src/features/playback/model/playback-failures.ts';
import { ChoiceNotKept } from '#src/features/reports/model/reports-failures.ts';
import type { ReportsState } from '#src/features/reports/model/reports-state.ts';
import { commandOutcome } from '#src/pages/launcher-page/launcher-commands.ts';
import { type CommandFailure, StageNotInstalled } from '#src/pages/launcher-page/launcher-failures.ts';
import type { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { LiveLauncher } from '#src/pages/launcher-page/live-launcher.tsx';
import type { KeptAnswer, MeasuredScreen } from '#tests/helpers/measured-screen.ts';
import { MEASURED_SCREENS } from '#tests/helpers/measured-screens.ts';
import { moveRefusalOf } from '#tests/helpers/stuck-launchers.ts';

/**
 * Props of {@link HeldLauncher}: the screen, by its name in the list the test of the layout measures,
 * and whether the held Stage takes the start of a Show, of which it then tells nothing.
 */
interface HeldLauncherProps {
  readonly isStartTaken?: boolean;
  readonly screen: string;
}

/**
 * How the reports stand once the Launcher has read what was kept. Where something is in the way it has read nothing.
 */
const REPORTS_BY_ANSWER = LookupTable.make<KeptAnswer, ReportsState>({
  agreed: 'agreed',
  blocked: 'unasked',
  declined: 'declined',
  none: 'unasked',
});

/**
 * The names of the screens a story can show.
 */
export const SCREEN_NAMES = Array.map(MEASURED_SCREENS, Struct.get('name'));

/**
 * The screen of this name; a name no screen has is a mistake in a story.
 */
export const screenOf = (name: string): MeasuredScreen => {
  return Option.getOrThrow(
    Array.findFirst(MEASURED_SCREENS, (screen) => {
      return screen.name === name;
    }),
  );
};

/**
 * The Launcher that runs, in as long a version as there may be.
 */
const LAUNCHER: LauncherSnapshot['launcher'] = {
  version: VersionNumber.make('10.20.30'),
};

/**
 * What the Launcher says while it is held on a screen, before anything is pressed.
 */
export const snapshotOf = ({ answer, state }: MeasuredScreen): LauncherSnapshot => {
  return {
    ...state(),
    launcher: LAUNCHER,
    reports: REPORTS_BY_ANSWER.get(answer),
  };
};

/**
 * Answers a command with its refusal, as the routes of the Launcher do.
 */
const refusing = (failure: () => (typeof CommandFailure)['Type']) => {
  return () => {
    return Effect.runPromise(commandOutcome(Effect.failSync(failure)));
  };
};

/**
 * What answers the commands to a Stage that is held: it cannot be started, takes no command, leaves a skip without an
 * answer, and never says that it has closed, so the screen that waits for that stays.
 */
const STAGE_ROUTES = [
  {
    action: refusing(() => {
      return StageNotInstalled.make({});
    }),
    path: '/stage/start',
  },
  {
    action: refusing(() => {
      return StageCommandRefused.make({});
    }),
    path: '/show/transport',
  },
  {
    action: refusing(() => {
      return StageCommandRefused.make({});
    }),
    path: '/show/flash-warning',
  },
  {
    action: refusing(() => {
      return StageCommandUnanswered.make({});
    }),
    path: '/show/skip-opening',
  },
  {
    action: () => {
      return Effect.runPromise(commandOutcome(Effect.void));
    },
    path: '/install/retry',
  },
  {
    action: () => {
      return Effect.runPromise(Effect.never);
    },
    path: '/stage/stop',
  },
];

/**
 * What answers a command that the Launcher quits for: it is refused on a screen that a press leads to, and never
 * answered on any other, as by a Launcher that is about to quit.
 */
const quittingAction = ({ presses }: MeasuredScreen, failure: () => (typeof CommandFailure)['Type']) => {
  if (Array.isReadonlyArrayNonEmpty(presses)) {
    return refusing(failure);
  }

  return () => {
    return Effect.runPromise(Effect.never);
  };
};

/**
 * What answers the start of a Show: the held Stage refuses it, or takes it and begins none.
 */
const startAction = (isTaken: boolean) => {
  if (isTaken) {
    return () => {
      return Effect.runPromise(commandOutcome(Effect.void));
    };
  }

  return refusing(() => {
    return StageCommandRefused.make({});
  });
};

/**
 * What answers every command but that about the reports.
 */
const commandRoutes = (measured: MeasuredScreen, isStartTaken: boolean) => {
  return [
    ...STAGE_ROUTES,
    {
      action: startAction(isStartTaken),
      path: '/show/start',
    },
    {
      action: quittingAction(measured, () => {
        return moveRefusalOf(measured.state().launcherUpdate);
      }),
      path: '/launcher/move',
    },
    {
      action: quittingAction(measured, () => {
        return LauncherNotReplaced.make({});
      }),
      path: '/launcher/restart',
    },
  ];
};

/**
 * What an answer in a form is.
 */
type SentAnswer = 'no' | 'yes';

/**
 * How the reports stand after an answer that is kept.
 */
const AFTER_KEPT = LookupTable.make<SentAnswer, ReportsState>({
  no: 'declined',
  yes: 'agreed',
});

/**
 * How they stand after one that could not be kept: a no holds all the same, and a yes leaves them as they were.
 */
const AFTER_UNKEPT = LookupTable.make<'no', ReportsState>({
  no: 'declinedUnkept',
});

/**
 * Reads the form of an answer.
 */
const answerIn = async (request: Request): Promise<SentAnswer> => {
  const form = await request.formData();

  if (form.get('areSent') !== 'true') {
    return 'no';
  }

  return 'yes';
};

/**
 * What answers whether reports are sent, and tells how they stand from then on.
 */
const reportsRoute = (isBlocked: boolean, onReports: (reports: ReportsState) => void) => {
  const kept = commandOutcome(Effect.void);

  const unkept = commandOutcome(
    Effect.failSync(() => {
      return ChoiceNotKept.make({});
    }),
  );

  return {
    action: async ({ request }: ActionFunctionArgs) => {
      const answer = await answerIn(request);

      Option.match((isBlocked ? AFTER_UNKEPT : AFTER_KEPT).lookup(answer), {
        onNone: Function.constVoid,
        onSome: onReports,
      });

      return await Effect.runPromise(isBlocked ? unkept : kept);
    },
    path: '/reports/choice',
  };
};

/**
 * What answers whether the Opening plays: the choice holds, and cannot be saved, as in the app while it is held.
 */
const openingRoute = (onOpening: (isOpeningPlayed: boolean) => void) => {
  const unkept = refusing(() => {
    return OpeningNotKept.make({});
  });

  return {
    action: async ({ request }: ActionFunctionArgs) => {
      const form = await request.formData();

      onOpening(form.get('isPlayed') === 'true');

      return await unkept();
    },
    path: '/opening/choice',
  };
};

/**
 * What the Launcher last said, for the page the router renders.
 */
const Latest = createContext(snapshotOf(screenOf('a ready Stage')));

/**
 * The Launcher's one page.
 */
const HeldPage = (): ReactElement => {
  return <LiveLauncher isLive latest={useContext(Latest)} />;
};

/**
 * What one of the person's choices changes of what the Launcher says.
 */
type ChosenPart = Pick<LauncherSnapshot, 'isOpeningPlayed'> | Pick<LauncherSnapshot, 'reports'>;

/**
 * The page with everything that answers it, for the life of a story. What a choice changes is told.
 */
const routerOf = (measured: MeasuredScreen, isStartTaken: boolean, onChange: (changed: ChosenPart) => void) => {
  const reportsAnswer = reportsRoute(measured.answer === 'blocked', (reports) => {
    onChange({
      reports,
    });
  });

  const openingAnswer = openingRoute((isOpeningPlayed) => {
    onChange({
      isOpeningPlayed,
    });
  });

  return createRoutesStub([
    {
      Component: HeldPage,
      path: '/',
    },
    ...commandRoutes(measured, isStartTaken),
    openingAnswer,
    reportsAnswer,
  ]);
};

/**
 * The Launcher held on one screen, made of the views and the logic of the app:
 * its buttons can be pressed, and are answered as a held Stage answers them.
 */
export const HeldLauncher = ({ isStartTaken = false, screen }: HeldLauncherProps): ReactElement => {
  const [measured] = useState(() => {
    return screenOf(screen);
  });

  const [latest, setLatest] = useState(() => {
    return snapshotOf(measured);
  });

  const [Router] = useState(() => {
    return routerOf(measured, isStartTaken, (changed) => {
      setLatest((current) => {
        return Struct.assign(current, changed);
      });
    });
  });

  return (
    <Latest value={latest}>
      <Router />
    </Latest>
  );
};

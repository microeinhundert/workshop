import { AppUpdateState } from '@microeinhundert/updates';
import { Function, Option } from 'effect';

import { failurePage } from '#src/pages/launcher-page/failure-page.ts';
import { launcherUpdateNotice, nextLauncherOf } from '#src/pages/launcher-page/launcher-update-notice.ts';
import type { PageScreen, ScreenAction, StageKey } from '#src/pages/launcher-page/screen-parts.ts';
import type { NoticePart } from '#src/pages/launcher-page/update-notice.ts';

/**
 * How far a newer Launcher is, in the words of the header's notice, and the button that
 * opens it once it is ready, or that moves this Launcher to where a newer one can come.
 */
type NewerLauncher = Pick<NoticePart, 'action' | 'details'>;

/**
 * What there is to say of a newer Launcher while none is known of. A build that never finds one names who has it.
 */
const withoutNewer = (update: AppUpdateState): NewerLauncher => {
  const next = nextLauncherOf(update);

  return {
    action: Option.none(),
    details: AppUpdateState.guards.Off(update) ? [next, 'Ask whoever gave it to you for a newer one.'] : [next],
  };
};

/**
 * How far a newer Launcher is, on a screen that only such a one helps out of. No Stage is open beside it.
 */
const newerLauncher = (update: AppUpdateState): NewerLauncher => {
  return Option.getOrElse(launcherUpdateNotice(update, false), () => {
    return withoutNewer(update);
  });
};

/**
 * The buttons of a screen that only a newer Launcher helps out of: the screen's own, which
 * has the rank given for as long as it is the only one, and what brings the newer one as soon
 * as something does. That one joins behind it, so that nobody presses it who meant the other.
 */
const actionsBeside = ({ action }: NewerLauncher, own: ScreenAction): readonly ScreenAction[] => {
  return Option.match(action, {
    onNone: Function.constant([own]),
    onSome: (joining) => {
      return [
        {
          ...own,
          rank: 'other',
        },
        joining,
      ];
    },
  });
};

/**
 * The page of a Stage of another version than this Launcher. Its own
 * button is never the main one, since another start alone seldom helps.
 */
export const versionMismatchPage = (update: AppUpdateState): PageScreen<StageKey> => {
  const newer = newerLauncher(update);

  return failurePage({
    actions: actionsBeside(newer, {
      command: 'start',
      label: 'Try again',
      rank: 'other',
    }),
    // Of two lines, as most of what stands beside it, so that the buttons keep their place as a newer Launcher arrives.
    help: [newer.details, ['The newest Launcher matches the newest Stage.', 'Once it is open, start the Stage again.']],
    key: 'version-mismatch',
    title: ['The Stage doesn’t', 'match this Launcher'],
    what: 'They come from different versions, so the Launcher closed the Stage.',
  });
};

/**
 * The page of a Launcher for which there is no Stage that fits it and this computer.
 */
export const versionMissingPage = (update: AppUpdateState): PageScreen<StageKey> => {
  const newer = newerLauncher(update);

  return failurePage({
    actions: actionsBeside(newer, {
      command: 'retry',
      label: 'Look again',
      rank: 'main',
    }),
    help: [newer.details, ['A newer Launcher may find one.', 'Otherwise, look again another day.']],
    key: 'version-missing',
    title: ['No Stage for', 'this computer yet'],
    what: 'No download fits both this kind of computer and this version of the Launcher.',
  });
};

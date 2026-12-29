import { Schema } from 'effect';

import { LauncherNotMoved, LauncherNotReplaced, LauncherPlaceTaken } from '#src/features/launcher-update/model/launcher-update-failures.ts';
import { OpeningNotKept } from '#src/features/opening/model/opening-failures.ts';
import { StageCommandRefused, StageCommandUnanswered } from '#src/features/playback/model/playback-failures.ts';
import { ChoiceNotKept } from '#src/features/reports/model/reports-failures.ts';

/**
 * There is no Stage on this machine to start.
 */
export class StageNotInstalled extends Schema.TaggedError<
  StageNotInstalled,
  {
    readonly brand: unique symbol;
  }
>()('StageNotInstalled', {}) {}

/**
 * Why a command of the page's buttons was not carried out, or why nobody knows whether it was.
 */
export const CommandFailure = Schema.Union([ChoiceNotKept, LauncherNotMoved, LauncherNotReplaced, LauncherPlaceTaken, OpeningNotKept, StageCommandRefused, StageCommandUnanswered, StageNotInstalled]);

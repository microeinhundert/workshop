import { Schema } from 'effect';

import { StageCommandRefused } from '#src/features/playback/model/playback-failures.ts';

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
 * Why a command of the page's buttons was not carried out.
 */
export const CommandFailure = Schema.Union([StageCommandRefused, StageNotInstalled]);

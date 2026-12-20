import { Schema } from 'effect';

/**
 * What plays the Show: the Score built into the stage, or Remote Control, whose commands the stage then follows alone.
 */
export const ControlSource = Schema.Literals(['score', 'remote']);

/**
 * What plays the Show.
 */
export type ControlSource = typeof ControlSource.Type;

/**
 * Who has control of the Show (`SetControl`): the Score yields to Remote Control and takes over again.
 */
export const StageControl = Schema.Struct({
  source: ControlSource,
});

/**
 * Who has control of the Show.
 */
export type StageControl = typeof StageControl.Type;

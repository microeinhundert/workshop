import { Schema } from 'effect';

/**
 * A View of the Stage, one of the fixed places a person watches it from, in the original's order (its nav buttons 1 to
 * 8): Floor, In crowd, Crane, Booth, Solo, Stage, Hall and Front row, each by the name a command line and a file name
 * take.
 */
export const StageView = Schema.Literals(['floor', 'in-crowd', 'crane', 'booth', 'solo', 'stage', 'hall', 'front-row']);

/**
 * A View of the Stage.
 */
export type StageView = typeof StageView.Type;

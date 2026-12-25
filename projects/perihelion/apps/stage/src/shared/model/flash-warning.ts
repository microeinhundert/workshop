import { Schema } from 'effect';

/**
 * A control of the stage's flash warning, by the word its command line takes (`-PerihelionWarning=`): the button that
 * starts the show, or the switch that softens the flashes.
 */
export const FlashWarningControl = Schema.Literals(['start', 'choice']);

/**
 * A control of the stage's flash warning.
 */
export type FlashWarningControl = typeof FlashWarningControl.Type;

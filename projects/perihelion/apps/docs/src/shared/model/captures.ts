import { Struct } from 'effect';

import { PROGRAMMED_CAPTURES } from '#src/shared/model/programmed-captures.ts';
import { SHOW_CAPTURES } from '#src/shared/model/show-captures.ts';

/**
 * The pictures the stage rendered, by the name a page gives one: where the site serves each,
 * and what it shows for a reader who cannot see it. Every one is 16 by 9.
 */
export const CAPTURES = Struct.assign(PROGRAMMED_CAPTURES, SHOW_CAPTURES);

/**
 * The name of a picture of the stage.
 */
export type CaptureName = keyof typeof CAPTURES;

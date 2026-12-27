import { Schema } from 'effect';

/**
 * How many characters of a message the page sends at most.
 */
export const MESSAGE_LENGTH = 1000;

/**
 * How many characters of the name of an error the page sends at most.
 */
export const NAME_LENGTH = 100;

/**
 * How many characters of a stack the page sends at most: the frames of the place it broke at come first.
 */
export const STACK_LENGTH = 8000;

/**
 * How many errors a run of the Launcher takes from its page: a page that breaks again and again says nothing new.
 */
export const MOST_PAGE_FAULTS = 50;

/**
 * What the page tells of an error of its own, as the fields of a form.
 */
export const PageFault = Schema.Struct({
  message: Schema.String.check(Schema.isMaxLength(MESSAGE_LENGTH)),
  name: Schema.String.check(Schema.isMaxLength(NAME_LENGTH)),
  stack: Schema.String.check(Schema.isMaxLength(STACK_LENGTH)),
});

/**
 * What the page tells of an error of its own.
 */
export type PageFault = typeof PageFault.Type;

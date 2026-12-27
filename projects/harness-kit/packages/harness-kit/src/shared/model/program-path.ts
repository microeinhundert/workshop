import { type Predicate, String } from 'effect';

/**
 * Whether a program is written as a path (it holds a `/`) rather than as a name found on `PATH`.
 */
export const isProgramPath: Predicate.Predicate<string> = String.includes('/');

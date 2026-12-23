import { HashSet } from 'effect';

/**
 * The global constructors that a module of Effect shadows and exports under its own name: `String.String` of `effect`
 * is the global `String`, with its statics. The suite of this module compares the names with the installed Effect.
 */
export const EFFECT_CONSTRUCTORS: HashSet.HashSet<string> = HashSet.make('Array', 'BigInt', 'Boolean', 'Number', 'RegExp', 'String');

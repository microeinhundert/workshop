import { HashMap, HashSet } from 'effect';

/**
 * The functions of `effect` that take any number of arguments and print or log all of them: `Console.log(line, 0)`
 * prints the index too.
 */
export const VARIADIC_FUNCTIONS: HashSet.HashSet<string> = HashSet.make(
  'Console.assert',
  'Console.debug',
  'Console.dirxml',
  'Console.error',
  'Console.info',
  'Console.log',
  'Console.timeLog',
  'Console.trace',
  'Console.warn',
  'Effect.log',
  'Effect.logDebug',
  'Effect.logError',
  'Effect.logFatal',
  'Effect.logInfo',
  'Effect.logTrace',
  'Effect.logWarning',
);

/**
 * The functions of `effect` whose second argument may be left out and whose type takes the index a caller such as
 * `Array.map` hands them there, each with what that argument sets. A function whose options are an object is none of
 * them, since the type checker refuses an index there. The suite of this module reads the declarations of the installed
 * Effect and fails on a function neither this table nor {@link VARIADIC_FUNCTIONS} nor its own list of the ones left
 * out names.
 */
export const OPTIONAL_ARGUMENTS: HashMap.HashMap<string, string> = HashMap.make(
  ['BigDecimal.ceil', 'the scale it rounds to'],
  ['BigDecimal.floor', 'the scale it rounds to'],
  ['BigDecimal.truncate', 'the scale it rounds to'],
  ['Channel.fromIterableArray', 'the size of its chunks'],
  ['Channel.fromIteratorArray', 'the size of its chunks'],
  ['Console.dir', 'the options of its print'],
  ['Cron.next', 'the time it counts from'],
  ['Cron.prev', 'the time it counts from'],
  ['Cron.sequence', 'the time it counts from'],
  ['Inspectable.toStringUnknown', 'the whitespace of its JSON'],
  ['Iterable.range', 'the end of its range'],
  ['Schedule.exponential', 'the factor its delay grows by'],
  ['Stream.fromIteratorSucceed', 'the size of its chunks'],
  ['String.slice', 'the place it cuts from'],
);

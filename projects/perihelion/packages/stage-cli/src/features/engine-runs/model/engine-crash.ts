import { Array, Option, pipe, String } from 'effect';

/**
 * What the engine says of an assertion or a fatal error of its own that ends it, with the next
 * line of it, below a blank one or not, which tells the values an assertion failed on or what
 * the error is (`FMacErrorOutputDevice::Serialize`, `FUnixErrorOutputDevice::Serialize`):
 * `LogMac: Error: appError called: Assertion failed: …`.
 */
const FATAL_ERROR = /Log(?:Core|Mac): Error: appError called: (?<cause>[^\n]+(?:\n+(?!\[)[^\n]+)?)/u;

/**
 * What the engine says of the signal that ended it, the bad access or one it raised itself after a fatal error, on the
 * line below the heading of its stack: `SIGSEGV: invalid attempt to access memory at address 0x290`.
 */
const CRITICAL_ERROR = /[=]== Critical error: ===\n(?<cause>[^\n]+)/u;

/**
 * The first function of the stage's own modules in the stack of a crash:
 * `0x83628028 libUnrealEditor-Perihelion.dylib!UPerihelionStagePart::Assemble()   [UnknownFile])`,
 * and on Linux with the file and the line in the brackets.
 */
const STAGE_FRAME = /[=]== Critical error: ===[\s\S]*?libUnrealEditor-Perihelion\w*\.(?:dylib|so)!(?<frame>[^\n]+?) +\[/u;

/**
 * The text of a named group of a match, none where there is no match.
 */
export const groupOf = (match: Option.Option<RegExpMatchArray>, group: string) => {
  return Option.flatMap(match, ({ groups }) => {
    return Option.fromUndefinedOr(groups?.[group]);
  });
};

/**
 * What a run's log says of the crash that ended it, in lines: the engine's assertion or fatal error,
 * or the signal where it names neither, and the first function of the stage's own in the stack
 * where there is one; none for a run that did not crash.
 */
export const crashLines = (log: string): Option.Option<readonly string[]> => {
  const frame = Option.map(groupOf(String.match(log, STAGE_FRAME), 'frame'), (name) => {
    return `at ${name}`;
  });

  return pipe(
    groupOf(String.match(log, FATAL_ERROR), 'cause'),
    Option.orElse(() => {
      return groupOf(String.match(log, CRITICAL_ERROR), 'cause');
    }),
    Option.map((cause) => {
      return pipe(cause, String.trim, String.split(/\s*\n/u), Array.appendAll(Option.toArray(frame)));
    }),
  );
};

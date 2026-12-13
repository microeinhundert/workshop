import { Array, Function, Number, Option, pipe, Predicate, String } from 'effect';

import type { SentryStackFrame } from '#src/shared/lib/sentry-event.ts';

/**
 * One frame of a V8 stack: `at function (file:line:column)` or `at file:line:column`.
 */
const V8_FRAME = /^\s*at (?:(?<name>.+?) \()?(?<filename>.*?):(?<lineno>\d+):(?<colno>\d+)\)?\s*$/u;

/**
 * One frame of a Gecko or WebKit stack: `function@file:line:column`, or `@file:line:column` for an anonymous one.
 */
const GECKO_FRAME = /^\s*(?<name>[^@\s]*)@(?<filename>.*?):(?<lineno>\d+):(?<colno>\d+)\s*$/u;

/**
 * The most frames an exception sends, those nearest the throw.
 */
const MAX_FRAMES = 50;

/**
 * The prefix V8 gives the function of an awaited frame.
 */
const ASYNC_PREFIX = 'async ';

/**
 * Whether a file belongs to a dependency rather than the application.
 */
const isDependency = (filename: string) => {
  return String.includes(filename, '/node_modules/');
};

/**
 * Whether a file belongs to the runtime rather than the application.
 */
const isRuntime = (filename: string) => {
  return String.startsWith(filename, 'node:') || filename === 'native';
};

/**
 * Whether a file is the application's own rather than a dependency's or the runtime's.
 */
const isInApp = (filename: string) => {
  return !isDependency(filename) && !isRuntime(filename);
};

/**
 * A line or column number of a frame, zero when the stack writes none.
 */
const positionOf = (text: string | undefined) => {
  return pipe(Option.fromUndefinedOr(text), Option.flatMap(Number.parse), Option.getOrElse(Function.constant(0)));
};

/**
 * The function name of a frame, without the prefix V8 gives an awaited one.
 */
const functionNameOf = (name: string) => {
  if (!String.startsWith(name, ASYNC_PREFIX)) {
    return name;
  }

  return pipe(name, String.slice(ASYNC_PREFIX.length));
};

/**
 * The frame of one stack line, when it is a V8, Gecko or WebKit frame with a location.
 */
const frameOf = (line: string): Option.Option<SentryStackFrame> => {
  const groups = (V8_FRAME.exec(line) ?? GECKO_FRAME.exec(line))?.groups;

  if (Predicate.isUndefined(groups)) {
    return Option.none();
  }

  const filename = groups.filename ?? '';

  const frame: SentryStackFrame = {
    colno: positionOf(groups.colno),
    filename,
    inApp: isInApp(filename),
    lineno: positionOf(groups.lineno),
  };

  const name = groups.name;

  if (Predicate.isUndefined(name) || String.isEmpty(name)) {
    return Option.some(frame);
  }

  return Option.some({
    ...frame,
    function: functionNameOf(name),
  });
};

/**
 * The frames of a V8, Gecko or WebKit stack, the oldest first as Sentry reads them, at most the {@link MAX_FRAMES}
 * nearest the throw.
 */
export const stackFramesOf = (stack: string): readonly SentryStackFrame[] => {
  return pipe(String.split(stack, '\n'), Array.map(frameOf), Array.getSomes, Array.take(MAX_FRAMES), Array.reverse);
};

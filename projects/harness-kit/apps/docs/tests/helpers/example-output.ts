import { Array, Function, Option, pipe, Schema, String } from 'effect';

/**
 * How the pages name the repository of a session.
 */
const SHOWN_ROOT = '/work/acme';

/**
 * How the pages name the home folder of the person who works in it.
 */
export const SHOWN_HOME = '/home/ada';

/**
 * The folders of a session: the repository and the home folder of the person.
 */
export interface Workspace {
  readonly home: string;
  readonly root: string;
}

/**
 * The parts of a hook's JSON answer that a reader sees: the
 * objection, the question, the context and the message to the person.
 */
const HookAnswerSchema = Schema.Struct({
  hookSpecificOutput: Schema.optionalKey(
    Schema.Struct({
      additionalContext: Schema.optionalKey(Schema.String),
      permissionDecisionReason: Schema.optionalKey(Schema.String),
    }),
  ),
  reason: Schema.optionalKey(Schema.String),
  systemMessage: Schema.optionalKey(Schema.String),
});

/**
 * Reads a hook's JSON answer.
 */
const decodeHookAnswer = Schema.decodeUnknownOption(Schema.fromJsonString(HookAnswerSchema));

/**
 * What the reader sees of a hook's standard output: the texts of a JSON answer, or the output as it is.
 */
export const answerText = (stdout: string): string => {
  return Option.match(decodeHookAnswer(stdout), {
    onNone: Function.constant(stdout),
    onSome: ({ hookSpecificOutput, reason, systemMessage }) => {
      const texts = Array.map([reason, hookSpecificOutput?.permissionDecisionReason, hookSpecificOutput?.additionalContext, systemMessage], Option.fromUndefinedOr);

      return Array.join(Array.getSomes(texts), '\n\n');
    },
  });
};

/**
 * What differs between two runs of the same step, and what the pages show in its place: a measured time,
 * the time and process of a gate's run, a time of the clock, the fiber of a log line and a process id.
 */
const VARYING: readonly (readonly [RegExp, string])[] = [
  [/\(\d+(?:\.\d+)? ms\)/gu, '(12.5 ms)'],
  [/duration_ms=[\d.]+/gu, 'duration_ms=12.5'],
  [/\d{8}T\d{9}\.\d+/gu, '20261201T100929364.27212'],
  [/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/gu, '2026-12-01T10:17:05.617Z'],
  [/fiber=#\d+/gu, 'fiber=#10'],
  [/\(node:\d+\)/gu, '(node:4711)'],
  [/(?<=current UTC time, )\d{14}/gu, '20261201100000'],
];

/**
 * An output as the pages show it: the repository and the home folder by the
 * names the pages give them, what varies replaced, and no blank line at either end.
 */
export const shownText = ({ home, root }: Workspace, output: string): string => {
  const placed = pipe(output, String.replaceAll(root, SHOWN_ROOT), String.replaceAll(home, SHOWN_HOME));

  const steady = Array.reduce(VARYING, placed, (text, [pattern, replacement]) => {
    return pipe(text, String.replaceAll(pattern, replacement));
  });

  return `${pipe(steady, String.replace(/^\n+/u, ''), String.trimEnd)}\n`;
};

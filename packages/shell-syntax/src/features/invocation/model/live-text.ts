import { Array, Option, Order, pipe, Predicate, String } from 'effect';

import { unwrap, unwrappedProgram } from '#src/features/invocation/model/wrappers.ts';
import type { ParseResult } from '#src/features/syntax/model/parse-result.ts';
import type { Span } from '#src/features/syntax/model/span.ts';
import type { AnyRedirection, Command, Pipeline } from '#src/features/syntax/model/syntax-tree.ts';
import { allPipelines } from '#src/features/syntax/model/traverse.ts';
import { wordText } from '#src/features/syntax/model/word-text.ts';

/**
 * The programs that run what they read as code: shells, remote shells and language interpreters, and the wrappers that
 * run their input as commands.
 */
const INTERPRETERS: readonly string[] = ['sh', 'bash', 'zsh', 'dash', 'ksh', 'ash', 'mksh', 'ssh', 'python', 'python3', 'ruby', 'node', 'perl', 'source', '.', 'xargs', 'eval'];

/**
 * Whether a command is an interpreter once its wrappers are taken off.
 */
const isInterpreter = (command: Command) => {
  if (!Predicate.isTagged(command, 'SimpleCommand')) {
    return false;
  }

  const unwrapped = unwrap(Array.map(command.words, wordText));

  return unwrapped.runs !== 'command' || Array.contains(INTERPRETERS, unwrappedProgram(unwrapped));
};

/**
 * The span of a heredoc's body, when it has one.
 */
const heredocBody = (redirection: AnyRedirection) => {
  if (Predicate.isTagged(redirection, 'Heredoc')) {
    return Option.toArray(redirection.bodySpan);
  }

  return [];
};

/**
 * The heredoc body spans of a pipeline's commands that feed no interpreter, directly or through the rest of the pipe.
 */
const inertBodies = (pipeline: Pipeline): readonly Span[] => {
  return Array.flatMap(pipeline.commands, (command, index) => {
    if (!Predicate.isTagged(command, 'SimpleCommand') || Array.some(Array.drop(pipeline.commands, index), isInterpreter)) {
      return [];
    }

    return Array.flatMap(command.redirections, heredocBody);
  });
};

/**
 * The order of spans from the last to the first, so that cutting one leaves the offsets of the others valid.
 */
const LAST_FIRST = Order.flip(
  Order.mapInput(Order.Number, ({ start }: Span) => {
    return start;
  }),
);

/**
 * The text a command line runs as code: the parsed text with the bodies of its heredocs dropped, unless a heredoc
 * feeds an interpreter (`sh`, `bash`, `python`, `ssh`, …) directly or through a pipe. A here-string opens no body, and
 * a heredoc whose delimiter never arrives keeps its lines, which the parser read as commands.
 */
export const liveText = (result: ParseResult) => {
  const bodies = pipe(Array.flatMap(allPipelines(result.script), inertBodies), Array.sort(LAST_FIRST));

  return Array.reduce(bodies, result.source, (text, { end, start }) => {
    return pipe(text, String.slice(0, start), String.concat(pipe(text, String.slice(end))));
  });
};

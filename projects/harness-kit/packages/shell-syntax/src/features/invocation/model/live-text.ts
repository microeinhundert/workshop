import { Array, Function, Match, Option, Order, pipe, Predicate, Result, String } from 'effect';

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
 * A heredoc body that feeds no interpreter: its span with its closing line, and the text that stays live in its place,
 * the substitutions and expansions of an unquoted body (which the shell runs as it expands the body), one per line.
 */
interface InertBody {
  readonly live: string;
  readonly span: Span;
}

/**
 * A heredoc's body, when it has one, with the substitutions and expansions that stay live in its place.
 */
const heredocBody = (redirection: AnyRedirection): readonly InertBody[] => {
  if (!Predicate.isTagged(redirection, 'Heredoc')) {
    return [];
  }

  const live = Array.filterMap(redirection.parts, (part) => {
    return Match.value(part).pipe(
      Match.tag('Escaped', 'Literal', Function.constant(Result.failVoid)),
      Match.tag('Arithmetic', 'CommandSubstitution', 'Parameter', ({ text }) => {
        return Result.succeed(String.concat(text, '\n'));
      }),
      Match.exhaustive,
    );
  });

  return Array.map(Option.toArray(redirection.bodySpan), (span) => {
    return {
      live: Array.join(live, ''),
      span,
    };
  });
};

/**
 * The heredoc bodies of a pipeline's commands that feed no interpreter, directly or through the rest of the pipe.
 */
const inertBodies = (pipeline: Pipeline): readonly InertBody[] => {
  return Array.flatMap(pipeline.commands, (command, index) => {
    if (!Predicate.isTagged(command, 'SimpleCommand') || Array.some(Array.drop(pipeline.commands, index), isInterpreter)) {
      return [];
    }

    return Array.flatMap(command.redirections, heredocBody);
  });
};

/**
 * The order of bodies from the last to the first, so that replacing one leaves the offsets of the others valid.
 */
const LAST_FIRST = Order.flip(
  Order.mapInput(Order.Number, ({ span }: InertBody) => {
    return span.start;
  }),
);

/**
 * The text a command line runs as code: the parsed text with the bodies of its heredocs dropped, unless a heredoc feeds
 * an interpreter (`sh`, `bash`, `python`, `ssh`, …) directly or through a pipe; the substitutions and expansions of an
 * unquoted body stay, one per line, since the shell runs them as it expands the body. A here-string opens no body, and
 * a heredoc whose delimiter never arrives keeps its lines, which the parser read as commands.
 */
export const liveText = (result: ParseResult) => {
  const bodies = pipe(Array.flatMap(allPipelines(result.script), inertBodies), Array.sort(LAST_FIRST));

  return Array.reduce(bodies, result.source, (text, { live, span }) => {
    return pipe(text, String.slice(0, span.start), String.concat(live), String.concat(pipe(text, String.slice(span.end))));
  });
};

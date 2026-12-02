import type { Script, SimpleCommand, Span, Statement } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Boolean, Function, Option, pipe, Predicate, String } from 'effect';

/**
 * What joins a command of a line's top level to the one before it: `&&`, `||`, `;`, a newline, or `&` after a command
 * sent to the background.
 */
export type Connector = '&&' | '&' | ';' | 'newline' | '||';

/**
 * A pipeline of a line's top level, in the order the line runs them: what joins it to the one before (none for the
 * first), its span, and its command when it is one simple command, not negated.
 */
export interface ChainLink {
  readonly command: Option.Option<SimpleCommand>;
  readonly connector: Option.Option<Connector>;
  readonly span: Span;
}

/**
 * The connectors that run the next command only after the one before it ran, without branching on how it ended.
 */
const PLAIN_CONNECTORS: readonly Connector[] = ['&&', ';'];

/**
 * What joins a statement to the one before it: `&` when that one runs in the background, `;` when one ends it, else
 * the newline between them.
 */
const statementConnector = (source: string, previous: Statement, statement: Statement): Connector => {
  if (previous.background) {
    return '&';
  }

  if (pipe(source, String.slice(previous.body.span.end, statement.body.span.start), String.includes(';'))) {
    return ';';
  }

  return 'newline';
};

/**
 * The links of one statement: its pipelines, the first joined to the statement before it.
 */
const statementLinks = (source: string, statements: readonly Statement[]) => {
  return (statement: Statement, index: number) => {
    const before = Option.map(Array.get(statements, index - 1), (previous) => {
      return statementConnector(source, previous, statement);
    });

    return Array.map(statement.body.pipelines, (pipeline, position): ChainLink => {
      const single = Option.filter(Array.head(pipeline.commands), () => {
        return pipeline.commands.length === 1 && !pipeline.negated;
      });

      return {
        command: Option.flatMap(single, (command) => {
          if (Predicate.isTagged(command, 'SimpleCommand')) {
            return Option.some(command);
          }

          return Option.none();
        }),
        connector: position === 0 ? before : Array.get(statement.body.operators, position - 1),
        span: pipeline.span,
      };
    });
  };
};

/**
 * The pipelines of a line's top level in the order it runs them, each with what joins it to the one before.
 */
export const topLevelLinks = (script: Script, source: string) => {
  return Array.flatMap(script.statements, statementLinks(source, script.statements));
};

/**
 * Whether two spans cover the same text.
 */
export const sameSpan = (first: Span, second: Span) => {
  return first.start === second.start && first.end === second.end;
};

/**
 * Whether a simple command is a plain `cd <folder>`: one folder, no assignment and no redirection.
 */
export const isPlainCd = (command: SimpleCommand, source: string) => {
  const runsCd = Option.exists(Array.head(command.words), (word) => {
    return pipe(source, String.slice(word.span.start, word.span.end)) === 'cd';
  });

  return Boolean.every([command.words.length === 2, Array.isReadonlyArrayEmpty(command.assignments), Array.isReadonlyArrayEmpty(command.redirections), runsCd]);
};

/**
 * Whether the simple command at the given span runs on the line's top level after nothing but links that `passes`
 * accepts, each joined to the next by `&&` or `;`, so the folder it runs in follows from them alone.
 */
export const runsAfterPlainChain = (links: readonly ChainLink[], target: Span, passes: Predicate.Predicate<ChainLink>) => {
  const index = Array.findFirstIndex(links, (link) => {
    return Option.exists(link.command, (command) => {
      return sameSpan(command.span, target);
    });
  });

  return Option.match(index, {
    onNone: Function.constant(false),
    onSome: (position) => {
      const before = Array.take(links, position);
      const joined = Array.drop(Array.take(links, position + 1), 1);

      return (
        Array.every(before, passes) &&
        Array.every(joined, (link) => {
          return Option.exists(link.connector, (connector) => {
            return Array.contains(PLAIN_CONNECTORS, connector);
          });
        })
      );
    },
  });
};

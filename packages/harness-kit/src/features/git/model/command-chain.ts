import { parse, type Span } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Function, Option } from 'effect';

/**
 * Whether a segment lies within a span.
 */
const within = (span: Span, segment: Span) => {
  return span.start <= segment.start && segment.end <= span.end;
};

/**
 * Whether the earlier segment runs before the later one in one unbroken `&&` chain of a statement that runs in the
 * foreground: every operator from the chain's start up to the later segment is `&&`, so the later command runs only
 * when the earlier one, and everything before it, succeeded. Only the line's own statements count, not those of a
 * wrapped script.
 */
export const chainedBefore = (commandLine: string, earlier: Span, later: Span) => {
  const statements = parse(commandLine, {
    backticks: 'text',
  }).script.statements;

  return Array.some(statements, (statement) => {
    const pipelines = statement.body.pipelines;

    const earlierIndex = Array.findFirstIndex(pipelines, ({ span }) => {
      return within(span, earlier);
    });

    const laterIndex = Array.findFirstIndex(pipelines, ({ span }) => {
      return within(span, later);
    });

    return Option.match(Option.all([earlierIndex, laterIndex]), {
      onNone: Function.constFalse,
      onSome: ([first, second]) => {
        if (statement.background || first >= second) {
          return false;
        }

        return Array.every(Array.take(statement.body.operators, second), (operator) => {
          return operator === '&&';
        });
      },
    });
  });
};

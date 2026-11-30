import { parse, type Span } from '@studio/shell-syntax';
import { Array, Option } from 'effect';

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
      onNone: () => {
        return false;
      },
      onSome: ([first, second]) => {
        const operators = Array.take(statement.body.operators, second);

        return !statement.background && first < second && Array.every(operators, (operator) => {
          return operator === '&&';
        });
      },
    });
  });
};

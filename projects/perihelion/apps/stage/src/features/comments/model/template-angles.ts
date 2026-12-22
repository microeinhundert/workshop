import { Array, Function, HashMap, Match, Option, pipe, Tuple } from 'effect';

import type { SourceToken } from '#src/features/comments/model/source-tokens.ts';

/**
 * A `<` that is open at a place of the code, by its index, with those open around it.
 */
interface OpenAngle {
  readonly index: number;
  readonly outer: Option.Option<OpenAngle>;
}

/**
 * The `<` open between two brackets, and the brackets around those.
 */
interface Brackets {
  readonly angle: Option.Option<OpenAngle>;
  readonly outer: Option.Option<Brackets>;
}

/**
 * Where nothing is open.
 */
const CLOSED: Brackets = {
  angle: Option.none(),
  outer: Option.none(),
};

/**
 * Whether two tokens are a shift, `<<`, whose halves open nothing.
 */
const areShift = (first: Option.Option<SourceToken>, second: Option.Option<SourceToken>) => {
  return pipe(
    Option.all([first, second]),
    Option.filter(([left, right]) => {
      return left.end === right.start;
    }),
    Option.exists(([left, right]) => {
      return left.text === '<' && right.text === '<';
    }),
  );
};

/**
 * What is open after a `<`, which opens another unless it is half of a shift.
 */
const opened = (brackets: Brackets, code: readonly SourceToken[], index: number): Brackets => {
  const token = Array.get(code, index);

  if (areShift(Array.get(code, index - 1), token) || areShift(token, Array.get(code, index + 1))) {
    return brackets;
  }

  return {
    ...brackets,
    angle: Option.some({
      index,
      outer: brackets.angle,
    }),
  };
};

/**
 * What is open once every `<` before a place is left unclosed.
 */
const unclosed = (brackets: Brackets): Brackets => {
  return {
    ...brackets,
    angle: Option.none(),
  };
};

/**
 * What is open inside a bracket that opens.
 */
const inside = (brackets: Brackets): Brackets => {
  return {
    angle: Option.none(),
    outer: Option.some(brackets),
  };
};

/**
 * What is open after a token of the code. A statement's end, and a brace, leave every `<` before them unclosed.
 */
const openAfter = (code: readonly SourceToken[], index: number) => {
  return (brackets: Brackets, text: string): Brackets => {
    return Match.value(text).pipe(
      Match.when('<', () => {
        return opened(brackets, code, index);
      }),
      Match.when('>', () => {
        return {
          ...brackets,
          angle: Option.flatMap(brackets.angle, ({ outer }) => {
            return outer;
          }),
        };
      }),
      Match.when(';', () => {
        return unclosed(brackets);
      }),
      Match.when('{', () => {
        return inside(unclosed(brackets));
      }),
      Match.whenOr('(', '[', () => {
        return inside(brackets);
      }),
      Match.whenOr(')', ']', '}', () => {
        return Option.getOrElse(brackets.outer, Function.constant(CLOSED));
      }),
      Match.orElse(Function.constant(brackets)),
    );
  };
};

/**
 * The index of the `>` that closes each template argument list of the code, by the index of its `<`. A `<` that no `>`
 * closes in its statement, between its brackets, compares or shifts.
 */
export const templateAngles = (code: readonly SourceToken[]): HashMap.HashMap<number, number> => {
  const [, pairs] = Array.mapAccum(code, CLOSED, (brackets, { text }, index) => {
    const closed = Option.filter(brackets.angle, () => {
      return text === '>';
    });

    return Tuple.make(
      openAfter(code, index)(brackets, text),
      Option.map(closed, (angle) => {
        return Tuple.make(angle.index, index);
      }),
    );
  });

  return HashMap.fromIterable(Array.getSomes(pairs));
};

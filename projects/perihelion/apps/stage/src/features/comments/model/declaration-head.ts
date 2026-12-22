import { Array, Function, HashMap, Match, Number, Option, pipe, String, Tuple } from 'effect';

import { type SourceText, tokenAt } from '#src/features/comments/model/source-text.ts';

/**
 * A part of a declaration before its body or value: a name (a keyword, a type, the declared name, an operator's name),
 * a group in brackets of any kind, or a single mark such as `*`, `::` or `:`.
 */
export interface HeadPart {
  /**
   * The index in the code of its first token.
   */
  readonly index: number;
  readonly kind: 'group' | 'mark' | 'name';
  /**
   * The index of the token after it.
   */
  readonly next: number;
  /**
   * The text of a name or mark; the opening bracket of a group.
   */
  readonly text: string;
}

/**
 * A declaration up to its body, its value or its end.
 */
export interface Head {
  /**
   * The index of the token that ends it: `{`, `=`, `=>`, `;`, or the `}` of the scope around it.
   */
  readonly end: number;
  readonly parts: readonly HeadPart[];
}

/**
 * The tokens that end a head.
 */
const HEAD_ENDS = ['', ';', '{', '}', '=', '=>'];

/**
 * The words before a group in round brackets that make it no parameter list.
 */
const NON_PARAMETER_WORDS = ['alignas', 'decltype', 'explicit', 'noexcept', 'requires'];

/**
 * The index after the bracket that closes the one at an index; the end of the code where none closes it.
 */
export const afterGroup = (source: SourceText, index: number): number => {
  return pipe(
    HashMap.get(source.closes, index),
    Option.match({
      onNone: Function.constant(Array.length(source.code)),
      onSome: Number.increment,
    }),
  );
};

/**
 * The index after a token, or after the group in brackets it opens.
 */
const afterElement = (source: SourceText, index: number) => {
  if (Array.contains(['(', '[', '{'], tokenAt(source, index).text)) {
    return afterGroup(source, index);
  }

  return index + 1;
};

/**
 * The first index from one on, passing over groups in brackets, at which one of some tokens stands. The end of the code
 * is the empty token.
 */
const firstOf = (source: SourceText, from: number, texts: readonly string[]): number => {
  const passed = Array.unfold(from, (index) => {
    if (Array.contains(texts, tokenAt(source, index).text)) {
      return Option.none();
    }

    const next = afterElement(source, index);

    return Option.some(Tuple.make(next, next));
  });

  return Option.getOrElse(Array.last(passed), Function.constant(from));
};

/**
 * Where the reading of a template's argument list stands: how many `<` are open, and the next token.
 */
interface AngleReading {
  readonly depth: number;
  readonly index: number;
}

/**
 * The tokens that end a statement before its `<` is closed, so it compares.
 */
const ANGLE_ENDS = ['', ';', '{', '}'];

/**
 * How many more `<` are open after a token than before it.
 */
const angleStep = (text: string) => {
  return Match.value(text).pipe(Match.when('<', Function.constant(1)), Match.when('>', Function.constant(-1)), Match.orElse(Function.constant(0)));
};

/**
 * The index after the template argument list that opens at an index, none where the token there opens none.
 */
export const afterAngle = (source: SourceText, index: number): Option.Option<number> => {
  if (tokenAt(source, index).text !== '<') {
    return Option.none();
  }

  const start: AngleReading = {
    depth: 1,
    index: index + 1,
  };

  const read = Array.unfold(start, (reading): Option.Option<readonly [AngleReading, AngleReading]> => {
    const { text } = tokenAt(source, reading.index);

    if (reading.depth === 0 || Array.contains(ANGLE_ENDS, text)) {
      return Option.none();
    }

    const next: AngleReading = {
      depth: reading.depth + angleStep(text),
      index: afterElement(source, reading.index),
    };

    return Option.some(Tuple.make(next, next));
  });

  return pipe(
    Array.last(read),
    Option.filter(({ depth }) => {
      return depth === 0;
    }),
    Option.map((last) => {
      return last.index;
    }),
  );
};

/**
 * The index after a token, or after the template argument list it opens.
 */
export const afterToken = (source: SourceText, index: number) => {
  return pipe(
    afterAngle(source, index),
    Option.getOrElse(() => {
      return index + 1;
    }),
  );
};

/**
 * Where the initialisers of a constructor go on, none past the last one's value, which no comma follows.
 */
const nextInitialiser = (source: SourceText, index: number, isPastValue: boolean): Option.Option<number> => {
  const { text } = tokenAt(source, index);

  if (String.isEmpty(text) || (isPastValue && text !== ',')) {
    return Option.none();
  }

  return Option.some(index);
};

/**
 * The index after a constructor's initialisers, `: A(1), B{2}`, read from the first one's name.
 */
const afterInitialisers = (source: SourceText, from: number): number => {
  const start: Option.Option<number> = Option.some(from);

  const passed = Array.unfold(
    start,
    Option.map((index) => {
      const isValue = Array.contains(['(', '{'], tokenAt(source, index).text);
      const next = isValue ? afterGroup(source, index) : afterToken(source, index);

      return Tuple.make(next, nextInitialiser(source, next, isValue));
    }),
  );

  return Option.getOrElse(Array.last(passed), Function.constant(from));
};

/**
 * The name of an operator function: `operator` with what follows it up to its parameters (`operator==`, `operator()`).
 */
const operatorPart = (source: SourceText, index: number): HeadPart => {
  const isCall = tokenAt(source, index + 1).text === '(';
  const next = firstOf(source, isCall ? index + 3 : index + 1, ['', '(']);

  const symbol = Array.makeBy(next - index - 1, (offset) => {
    return tokenAt(source, index + 1 + offset).text;
  });

  return {
    index,
    kind: 'name',
    next,
    text: String.concat('operator', Array.join(symbol, '')),
  };
};

/**
 * A group in brackets that opens at an index and ends before another.
 */
const groupPart = (source: SourceText, index: number, next: number): HeadPart => {
  return {
    index,
    kind: 'group',
    next,
    text: tokenAt(source, index).text,
  };
};

/**
 * A single token as a part.
 */
const tokenPart = (source: SourceText, index: number): HeadPart => {
  const { kind, text } = tokenAt(source, index);

  const part: HeadPart = {
    index,
    kind: 'mark',
    next: index + 1,
    text,
  };

  if (kind !== 'word') {
    return part;
  }

  return {
    ...part,
    kind: 'name',
  };
};

/**
 * The part a colon makes. After the parameters of a C++ or C# constructor it takes the initialisers with it, whose
 * braces are no body; elsewhere it stands alone, as before a base class, a bit field's width or an HLSL semantic.
 */
const colonPart = (source: SourceText, index: number, hasParameters: boolean): HeadPart => {
  const alone = tokenPart(source, index);

  if (!hasParameters || source.language === 'hlsl') {
    return alone;
  }

  return {
    ...alone,
    next: afterInitialisers(source, index + 1),
  };
};

/**
 * The part of a head that starts at an index.
 */
const partAt = (source: SourceText, index: number, hasParameters: boolean): HeadPart => {
  return Match.value(tokenAt(source, index).text).pipe(
    Match.when('operator', () => {
      return operatorPart(source, index);
    }),
    Match.whenOr('(', '[', () => {
      return groupPart(source, index, afterGroup(source, index));
    }),
    Match.when('<', () => {
      return Option.match(afterAngle(source, index), {
        onNone: () => {
          return tokenPart(source, index);
        },
        onSome: (next) => {
          return groupPart(source, index, next);
        },
      });
    }),
    Match.when(':', () => {
      return colonPart(source, index, hasParameters);
    }),
    Match.orElse(() => {
      return tokenPart(source, index);
    }),
  );
};

/**
 * Where the reading of a head stands: the next token, the part read last, and whether the parameters are read.
 */
interface PartReading {
  readonly hasParameters: boolean;
  readonly index: number;
  readonly last: Option.Option<HeadPart>;
}

/**
 * Whether a group in round brackets after a part is a parameter list (or a variable's constructor arguments).
 */
const opensParameters = (last: Option.Option<HeadPart>, { kind, text }: HeadPart) => {
  if (kind !== 'group' || text !== '(') {
    return false;
  }

  return Option.exists(last, (before) => {
    return before.kind === 'name' && !Array.contains(NON_PARAMETER_WORDS, before.text);
  });
};

/**
 * The next part of a head and the reading after it, none where the head ends.
 */
const nextPart = (source: SourceText) => {
  return ({ hasParameters, index, last }: PartReading): Option.Option<readonly [HeadPart, PartReading]> => {
    if (Array.contains(HEAD_ENDS, tokenAt(source, index).text)) {
      return Option.none();
    }

    const part = partAt(source, index, hasParameters);

    return Option.some(
      Tuple.make(part, {
        hasParameters: hasParameters || opensParameters(last, part),
        index: part.next,
        last: Option.some(part),
      }),
    );
  };
};

/**
 * Reads the declaration that starts at an index up to its body, its value or its end.
 */
export const headAt = (source: SourceText, from: number): Head => {
  const start: PartReading = {
    hasParameters: false,
    index: from,
    last: Option.none(),
  };

  const parts = Array.unfold(start, nextPart(source));

  return {
    end: Option.match(Array.last(parts), {
      onNone: Function.constant(from),
      onSome: ({ next }) => {
        return next;
      },
    }),
    parts,
  };
};

/**
 * The position in a head of its parameter list, none for a head without one.
 */
export const parametersPosition = ({ parts }: Head): Option.Option<number> => {
  return Array.findFirstIndex(parts, (part, position) => {
    return opensParameters(Array.get(parts, position - 1), part);
  });
};

/**
 * The parameter list of a head, none for a head without one.
 */
export const parametersOf = (head: Head): Option.Option<HeadPart> => {
  return Option.flatMap(parametersPosition(head), (position) => {
    return Array.get(head.parts, position);
  });
};

/**
 * The index after the `;` that ends the statement an index stands in; the index of the `}` of the scope around it where
 * that comes first.
 */
export const afterStatement = (source: SourceText, index: number): number => {
  const end = firstOf(source, index, ['', ';', '}']);

  if (tokenAt(source, end).text !== ';') {
    return end;
  }

  return end + 1;
};

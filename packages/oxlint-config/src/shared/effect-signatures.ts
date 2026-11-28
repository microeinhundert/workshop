import { Array, Match, Number, Option, pipe, Record, String, Tuple } from 'effect';

/**
 * The names a data-first overload may give its subject: the `self` of a helper, the `elements` and `iterable` of a
 * collection, the `left` of a binary stream operator and the `effect` of a wrapper.
 */
const SUBJECT_NAMES: readonly string[] = ['effect', 'elements', 'iterable', 'left', 'self'];

/**
 * The names a unary helper gives its data: the `self` of a helper or the `collection` of a conversion.
 */
const UNARY_NAMES: readonly string[] = ['collection', 'self'];

/**
 * The unary helpers whose argument is data although the declaration does not name it `self` or `collection`:
 * `Effect.fromOption` takes an Option or a thunk that returns one, so its signature is no plain one-argument function.
 */
export const LISTED_BY_HAND: readonly string[] = ['Effect.fromOption'];

/**
 * One parameter of an overload.
 */
interface Parameter {
  readonly name: string;
  readonly required: boolean;
}

/**
 * The parameters of one overload.
 */
type Overload = readonly Parameter[];

/**
 * What a helper's overloads make it: a dual with the required arguments of its data-first form, or a unary step.
 */
export interface Classification {
  readonly arity: Option.Option<number>;
  readonly unary: boolean;
}

/**
 * The signature at an index and the index after it.
 */
interface Signature {
  readonly end: number;
  readonly overload: Overload;
}

/**
 * The character at an index, empty past the end of the text.
 */
const charAt = (text: string, index: number): string => {
  return pipe(
    text,
    String.charAt(index),
    Option.getOrElse(() => {
      return '';
    }),
  );
};

/**
 * How much a character changes the bracket depth.
 */
const depthChange = (char: string): number => {
  return Match.value(char).pipe(
    Match.whenOr('(', '[', '{', '<', () => {
      return 1;
    }),
    Match.whenOr(')', ']', '}', '>', () => {
      return -1;
    }),
    Match.orElse(() => {
      return 0;
    }),
  );
};

/**
 * The index of the next match of a pattern at or after `from`, or the text's length when none follows.
 */
const nextIndex = (text: string, from: number, pattern: RegExp): number => {
  return pipe(
    text,
    String.slice(from),
    String.search(pattern),
    Option.match({
      onNone: () => {
        return text.length;
      },
      onSome: Number.sum(from),
    }),
  );
};

/**
 * The index of the bracket that closes the one at `open`, or the text's length when it never closes.
 */
const closingIndex = (text: string, open: number, depth = 0): number => {
  const next = depth + depthChange(charAt(text, open));

  return Match.value(next).pipe(
    Match.when(0, () => {
      return open;
    }),
    Match.when(Number.isLessThan(0), () => {
      return text.length;
    }),
    Match.orElse(() => {
      return closingIndex(text, nextIndex(text, open + 1, /[()[\]{}<>]/u), next);
    }),
  );
};

/**
 * The index of the first character at or after `from` that is not white space.
 */
const skipSpace = (text: string, from: number): number => {
  return pipe(
    text,
    String.slice(from),
    String.search(/\S|$/u),
    Option.getOrElse(() => {
      return 0;
    }),
    Number.sum(from),
  );
};

/**
 * The source without comments and string literals, and with the arrow `=>` replaced, so that only the brackets of the
 * signatures are left to count.
 */
const clean = (source: string): string => {
  return pipe(source, String.replaceAll(/\/\*[\s\S]*?\*\//gu, ''), String.replaceAll(/^\s*\/\/.*$/gmu, ''), String.replaceAll(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/gu, "''"), String.replaceAll('=>', '→'));
};

/**
 * The parts of a parameter list that sit at its own bracket depth, split at the commas.
 */
const splitParameters = (list: string): readonly string[] => {
  const depths = Array.scan(Array.fromIterable(list), 0, (depth, char) => {
    return depth + depthChange(char);
  });

  const cuts = Array.filter(Array.range(0, list.length - 1), (index) => {
    return charAt(list, index) === ',' && depths[index] === 0;
  });

  return pipe(
    Array.zip([-1, ...cuts], [...cuts, list.length]),
    Array.map(([from, to]) => {
      return pipe(list, String.slice(from + 1, to), String.trim);
    }),
    Array.filter(String.isNonEmpty),
  );
};

/**
 * A parameter's name, and whether it is required: `name?: T`, `name: T = …` and `...name: T` are not.
 */
const parseParameter = (text: string): Parameter => {
  return {
    name: pipe(
      Option.fromNullishOr(/^(?:\.\.\.)?(\w+)/u.exec(text)),
      Option.flatMapNullishOr((match) => {
        return match[1];
      }),
      Option.getOrElse(() => {
        return text;
      }),
    ),
    required: !/^\.\.\.|^\w+\?|^\w+\s*=/u.test(text),
  };
};

/**
 * The signature that starts at `start`, past its type parameters; none when what starts there is no signature.
 */
const signatureAt = (text: string, start: number): Option.Option<Signature> => {
  const afterGenerics = Match.value(charAt(text, start)).pipe(
    Match.when('<', () => {
      return skipSpace(text, closingIndex(text, start) + 1);
    }),
    Match.orElse(() => {
      return start;
    }),
  );

  const close = closingIndex(text, afterGenerics);

  return Option.liftPredicate(
    {
      end: close + 1,
      overload: Array.map(splitParameters(pipe(text, String.slice(afterGenerics + 1, close))), parseParameter),
    },
    () => {
      return charAt(text, afterGenerics) === '(';
    },
  );
};

/**
 * The index where the return type that starts at `from` ends: at a `;`, or at a line break before the next overload.
 */
const returnTypeEnd = (text: string, from: number, depth = 0): number => {
  const stop = nextIndex(text, from, /[()[\]{}<>;\n]/u);
  const char = charAt(text, stop);
  const startsOverload = char === '\n' && /^\s*[<(]/u.test(pipe(text, String.slice(stop + 1)));
  const isEnd = depth === 0 && (char === ';' || startsOverload);

  if (isEnd || stop >= text.length) {
    return stop;
  }

  return returnTypeEnd(text, stop + 1, depth + depthChange(char));
};

/**
 * The signatures an object type of overloads lists, one after the other.
 */
const overloadsOf = (body: string, from = 0): readonly Overload[] => {
  return Option.match(signatureAt(body, skipSpace(body, from)), {
    onNone: () => {
      return [];
    },
    onSome: ({ end, overload }) => {
      return [overload, ...overloadsOf(body, returnTypeEnd(body, end) + 1)];
    },
  });
};

/**
 * The signatures of the declaration whose name ends at `from`: the overloads of a `: { … }` type, the one signature of a
 * function type or of an arrow function, or none.
 */
const signaturesAfter = (text: string, from: number): readonly Overload[] => {
  const at = skipSpace(text, from);
  const afterMark = skipSpace(text, at + 1);
  const isMarked = charAt(text, at) === ':' || charAt(text, at) === '=';

  if (charAt(text, at) === ':' && charAt(text, afterMark) === '{') {
    return overloadsOf(pipe(text, String.slice(afterMark + 1, closingIndex(text, afterMark))));
  }

  return Option.match(signatureAt(text, isMarked ? afterMark : at), {
    onNone: () => {
      return [];
    },
    onSome: ({ overload }) => {
      return [overload];
    },
  });
};

/**
 * How many parameters of an overload a call must pass.
 */
const requiredCount = (overload: Overload): number => {
  return Array.filter(overload, (parameter) => {
    return parameter.required;
  }).length;
};

/**
 * The name of the first parameter of an overload, empty when it takes none.
 */
const firstName = (overload: Overload): string => {
  return pipe(
    Array.head(overload),
    Option.match({
      onNone: () => {
        return '';
      },
      onSome: (parameter) => {
        return parameter.name;
      },
    }),
  );
};

/**
 * Whether an overload takes the helper's data first, with something to apply to it.
 */
const isDataFirst = (overload: Overload): boolean => {
  return Array.contains(SUBJECT_NAMES, firstName(overload)) && requiredCount(overload) >= 2;
};

/**
 * Whether an overload takes exactly the data.
 */
const isUnary = (overload: Overload): boolean => {
  return overload.length === 1 && requiredCount(overload) === 1 && Array.contains(UNARY_NAMES, firstName(overload));
};

/**
 * What one helper's overloads make it. A helper whose data-last form takes as many arguments as its data-first form is
 * neither a dual nor a unary step.
 */
const classify = (overloads: readonly Overload[]): Classification => {
  const dataFirst = Array.filter(overloads, isDataFirst);

  const dataLast = Array.filter(overloads, (overload) => {
    return !isDataFirst(overload);
  });

  const arity = Number.ReducerMin.combineAll(Array.map(dataFirst, requiredCount));

  const widest = Number.ReducerMax.combineAll(
    Array.map(dataLast, (overload) => {
      return overload.length;
    }),
  );

  return {
    arity: Option.liftPredicate(arity, () => {
      return Array.isReadonlyArrayNonEmpty(dataFirst) && Array.isReadonlyArrayNonEmpty(dataLast) && widest < arity;
    }),
    unary: Array.isReadonlyArrayNonEmpty(overloads) && Array.every(overloads, isUnary),
  };
};

/**
 * The classification of every exported helper of an Effect module's source, by `Module.helper`.
 */
export const helpersOf = (module: string, source: string): Record.ReadonlyRecord<string, Classification> => {
  const text = clean(source);

  return pipe(
    text,
    String.matchAll(/^export (?:const|function) (\w+)/gmu),
    Array.fromIterable,
    Array.map((match) => {
      const end = Option.getOrElse(Option.fromNullishOr(match.index), () => {
        return 0;
      });

      return Tuple.make(`${module}.${match[1]}`, classify(signaturesAfter(text, end + match[0].length)));
    }),
    Record.fromEntries,
  );
};

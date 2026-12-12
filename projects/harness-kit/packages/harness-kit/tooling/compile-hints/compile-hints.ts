import { Array, Effect, Function, HashSet, Option, Order, pipe, Record, Schema, String, Struct } from 'effect';
import { type MethodDefinition, type Node, parseSync, type Program } from 'oxc-parser';

import { childNodes, type FunctionRange, rangeKey } from './chunk-syntax.ts';
import { type DeclarationPlacement, type HoistedDeclaration, hoistedDeclarations } from './hoisted-declarations.ts';

/**
 * One range of a function's coverage: where it starts and ends, and how often it ran. A function's first range is the
 * whole function.
 */
const CoverageRangeSchema = Schema.Struct({
  count: Schema.Int,
  endOffset: Schema.Int,
  startOffset: Schema.Int,
});

/**
 * A file's coverage: its URL and the ranges of each of its functions that V8 compiled.
 */
const ScriptCoverageSchema = Schema.Struct({
  functions: Schema.Array(
    Schema.Struct({
      ranges: Schema.NonEmptyArray(CoverageRangeSchema),
    }),
  ),
  url: Schema.String,
});

/**
 * The coverage one Node process writes into the folder `NODE_V8_COVERAGE` names, as JSON.
 */
const ProcessCoverageSchema = Schema.fromJsonString(
  Schema.Struct({
    result: Schema.Array(ScriptCoverageSchema),
  }),
);

/**
 * Reads the coverage file of one Node process.
 */
const decodeCoverage = Schema.decodeEffect(ProcessCoverageSchema);

/**
 * A function that ran, in the file of the bundle it is in.
 */
interface ExecutedFunction {
  readonly file: string;
  readonly range: FunctionRange;
}

/**
 * The functions of a file's coverage that ran, when the file is in the bundle.
 */
const executedIn = (bundle: string, script: typeof ScriptCoverageSchema.Type): readonly ExecutedFunction[] => {
  if (!pipe(script.url, String.startsWith(bundle))) {
    return [];
  }

  const file = pipe(script.url, String.slice(bundle.length));

  return Array.flatMap(script.functions, ({ ranges: [whole] }) => {
    if (whole.count === 0) {
      return [];
    }

    return [
      {
        file,
        range: {
          end: whole.endOffset,
          start: whole.startOffset,
        },
      },
    ];
  });
};

/**
 * Whether two ranges are the same function.
 */
const isSameRange = (self: FunctionRange, that: FunctionRange) => {
  return self.start === that.start && self.end === that.end;
};

/**
 * The functions that ran in the bundle in the given folder (its `file:` URL, ending in a slash), by its files' paths
 * relative to it, each function once, read from the coverage files the processes that ran wrote (`NODE_V8_COVERAGE`).
 */
export const executedFunctions = Effect.fn('executedFunctions')(function* (bundle: string, coverages: readonly string[]) {
  const processes = yield* Effect.forEach(
    coverages,
    (coverage) => {
      return decodeCoverage(coverage);
    },
    {
      concurrency: 'unbounded',
    },
  );

  const executed = Array.flatMap(processes, ({ result }) => {
    return Array.flatMap(result, (script) => {
      return executedIn(bundle, script);
    });
  });

  return pipe(
    Array.groupBy(executed, Struct.get('file')),
    Record.map((functions) => {
      return Array.dedupeWith(Array.map(functions, Struct.get('range')), isSameRange);
    }),
  );
});

/**
 * A property of an object literal, or of a pattern, whose function's text has no `function` keyword when it is a
 * method, getter or setter.
 */
type PropertyNode = Extract<
  Node,
  {
    readonly type: 'Property';
  }
>;

/**
 * Whether a node is a class's method, getter or setter.
 */
const isMethodDefinition = (node: Node): node is MethodDefinition => {
  return node.type === 'MethodDefinition';
};

/**
 * Whether a node is a property of an object literal or of a pattern.
 */
const isProperty = (node: Node): node is PropertyNode => {
  return node.type === 'Property';
};

/**
 * Whether a property of an object literal is a method, getter or setter.
 */
const isMethodProperty = (property: PropertyNode) => {
  return property.method || property.kind !== 'init';
};

/**
 * Whether the child is the function of a method, getter or setter of the parent, an object literal's property or a
 * class member: its text has no `function` keyword, so parentheses around it would not parse.
 */
const isMethodOf = (parent: Node, child: Node): boolean => {
  if (isMethodDefinition(parent)) {
    return child === parent.value;
  }

  if (!isProperty(parent) || child !== parent.value) {
    return false;
  }

  return isMethodProperty(parent);
};

/**
 * The kinds of function that parentheses leave as they are: an expression already.
 */
const WRAPPABLE_TYPES: readonly Node['type'][] = ['ArrowFunctionExpression', 'FunctionExpression'];

/**
 * Where a node starts and ends, when it is a function expression or an arrow function.
 */
const wrappableRange = (node: Node): readonly FunctionRange[] => {
  if (!Array.contains(WRAPPABLE_TYPES, node.type)) {
    return [];
  }

  return [Struct.pick(node, ['end', 'start'])];
};

/**
 * The function expressions and arrow functions in and below a node, which parentheses leave as they are; a function
 * declaration, which parentheses would turn into an expression, and a method are not among them, though the functions
 * in their bodies are.
 */
const wrappableFunctions = (node: Node): readonly FunctionRange[] => {
  const below = Array.flatMap(childNodes(node), (child) => {
    if (isMethodOf(node, child)) {
      return Array.flatMap(childNodes(child), wrappableFunctions);
    }

    return wrappableFunctions(child);
  });

  return [...wrappableRange(node), ...below];
};

/**
 * A parenthesis inserted into a chunk's text, at an offset of the original text.
 */
interface Insertion {
  readonly at: number;
  readonly text: '(' | ')';
}

/**
 * The insertions in the order they go into the text: by offset, and at the same offset every closing parenthesis, which
 * ends a function that ends there, before an opening one (`)` sorts after `(`, so the text's order is flipped).
 */
const BY_OFFSET: Order.Order<Insertion> = Order.combine(Order.mapInput(Order.Number, Struct.get('at')), Order.mapInput(Order.flip(Order.String), Struct.get('text')));

/**
 * The function expressions and arrow functions of a chunk that ran, by {@link rangeKey}.
 */
const hintedRanges = (program: Program, executed: HashSet.HashSet<string>): readonly FunctionRange[] => {
  return Array.filter(wrappableFunctions(program), (range) => {
    return HashSet.has(executed, rangeKey(range));
  });
};

/**
 * The parentheses around the given functions, in the order they go into the text.
 */
const insertionsAround = (ranges: readonly FunctionRange[]): readonly Insertion[] => {
  const insertions = Array.flatMap(ranges, ({ end, start }): readonly Insertion[] => {
    return [
      {
        at: start,
        text: '(',
      },
      {
        at: end,
        text: ')',
      },
    ];
  });

  return Array.sort(insertions, BY_OFFSET);
};

/**
 * The text with the insertions made, each at its offset of the original text.
 */
const inserted = (source: string, insertions: readonly Insertion[]) => {
  const pieces = Array.map(insertions, (insertion, index) => {
    const from = Option.match(Array.get(insertions, index - 1), {
      onNone: Function.constant(0),
      onSome: Struct.get('at'),
    });

    return pipe(source, String.slice(from, insertion.at), String.concat(insertion.text));
  });

  const rest = Option.match(Array.last(insertions), {
    onNone: Function.constant(source),
    onSome: ({ at }) => {
      return pipe(source, String.slice(at));
    },
  });

  return pipe(Array.join(pieces, ''), String.concat(rest));
};

/**
 * How a chunk's text changes: the parentheses inserted, in the order they go into the text, and the declarations
 * hoisted.
 */
interface ChunkEdits {
  readonly hoisted: readonly HoistedDeclaration[];
  readonly insertions: readonly Insertion[];
}

/**
 * The text from one offset of the original text up to another, with the insertions made that fall in it.
 */
const insertedBetween = (source: string, insertions: readonly Insertion[], [from, to]: readonly [number, number]) => {
  const shifted = Array.flatMap(insertions, (insertion): readonly Insertion[] => {
    if (insertion.at < from || insertion.at >= to) {
      return [];
    }

    return [
      {
        ...insertion,
        at: insertion.at - from,
      },
    ];
  });

  return inserted(pipe(source, String.slice(from, to)), shifted);
};

/**
 * The spans of the original text that stay where they are: from the chunk's first statement to the first hoisted
 * declaration, between each hoisted declaration and the next, and from the last one to the end.
 */
const keptSpans = (first: number, hoisted: readonly HoistedDeclaration[]) => {
  const ends = Array.map(hoisted, ({ range }) => {
    return range.end;
  });

  const starts = Array.map(hoisted, ({ range }) => {
    return range.start;
  });

  return Array.zip([first, ...ends], [...starts, Number.POSITIVE_INFINITY]);
};

/**
 * The chunk's text with the edits made: the text before its first statement (a hashbang, comments), each hoisted
 * declaration as the same function, with the insertions made in it, in parentheses (which V8 compiles eagerly)
 * assigned to a `var` of its name, then the rest of the text, with a semicolon in place of each of them.
 */
const rewritten = (source: string, program: Program, { hoisted, insertions }: ChunkEdits) => {
  const first = Option.match(Array.head(program.body), {
    onNone: Function.constant(source.length),
    onSome: Struct.get('start'),
  });

  const moved = Array.map(hoisted, ({ name, range }) => {
    return `var ${name}=(${insertedBetween(source, insertions, [range.start, range.end])});`;
  });

  const rest = Array.map(keptSpans(first, hoisted), (span) => {
    return insertedBetween(source, insertions, span);
  });

  // A semicolon where each hoisted declaration was keeps the statements around it apart: without one, a statement that
  // ends at a line break could run on into the next (`x` then `(y)()` reads as `x(y)()`).
  return Array.join([insertedBetween(source, insertions, [0, first]), ...moved, Array.join(rest, ';')], '');
};

/**
 * A chunk of the bundle with the given functions, which ran when a hook was answered, made to compile with the chunk: a
 * function expression or an arrow function is wrapped in parentheses, which leaves the code as it is, and a function
 * declaration of the chunk's top level, which parentheses would turn into an expression, is hoisted unless the
 * placement keeps it (`DeclarationPlacement`, hoisted-declarations.ts). V8 compiles a function in parentheses as the
 * chunk is compiled instead of when it is first called, so the code cache Node's compile cache writes for the chunk
 * then holds it and a warm hook no longer compiles it
 * (projects/harness-kit/packages/harness-kit/docs/bin.md#a-warm-hook-answers-within-200-ms-of-cpu-time). Methods,
 * accessors and declarations below the top level stay as they are.
 */
export const withCompileHints = (source: string, executed: readonly FunctionRange[], placement: DeclarationPlacement): string => {
  if (Array.isReadonlyArrayEmpty(executed)) {
    return source;
  }

  const keys = HashSet.fromIterable(Array.map(executed, rangeKey));

  const { program } = parseSync('chunk.mjs', source, {
    sourceType: 'module',
  });

  return rewritten(source, program, {
    hoisted: hoistedDeclarations(program, keys, placement),
    insertions: insertionsAround(hintedRanges(program, keys)),
  });
};

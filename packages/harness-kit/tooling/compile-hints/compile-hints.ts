import { Array, Effect, Function, HashSet, Option, Order, pipe, Predicate, Record, Schema, String, Struct } from 'effect';
import { type MethodDefinition, type Node, parseSync, visitorKeys } from 'oxc-parser';

/**
 * Where a function's text starts and ends in its file, as Node's coverage and the syntax tree count: UTF-16 code units
 * from the file's start.
 */
export interface FunctionRange {
  readonly end: number;
  readonly start: number;
}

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
 * Whether a value is a node of the syntax tree.
 */
const isNode = (value: unknown): value is Node => {
  return Predicate.hasProperty(value, 'type') && Predicate.isString(value.type);
};

/**
 * The nodes one field of a node holds: the node itself, or the nodes among the elements of a list.
 */
const nodesInField = (node: Node, key: string): readonly Node[] => {
  if (!Predicate.hasProperty(node, key)) {
    return [];
  }

  return Array.filter(Array.ensure(node[key]), isNode);
};

/**
 * The nodes right below a node, in source order, read through the visitor keys of its type.
 */
const childNodes = (node: Node): readonly Node[] => {
  const keys = Option.getOrElse(Record.get(visitorKeys, node.type), Function.constant([]));

  return Array.flatMap(keys, (key) => {
    return nodesInField(node, key);
  });
};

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
 * The key of a range, by which a set finds it.
 */
const rangeKey = (range: FunctionRange) => {
  return `${range.start}:${range.end}`;
};

/**
 * The function expressions and arrow functions of a chunk that ran.
 */
const hintedRanges = (source: string, executed: readonly FunctionRange[]): readonly FunctionRange[] => {
  const keys = HashSet.fromIterable(Array.map(executed, rangeKey));

  const { program } = parseSync('chunk.mjs', source, {
    sourceType: 'module',
  });

  return Array.filter(wrappableFunctions(program), (range) => {
    return HashSet.has(keys, rangeKey(range));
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
 * A chunk of the bundle with the given functions, which ran when a hook was answered, wrapped in parentheses where that
 * leaves the code as it is (a function expression or an arrow function): V8 compiles a function in parentheses as the
 * chunk is compiled instead of when it is first called, so the code cache Node's compile cache writes for the chunk
 * then holds it and a warm hook no longer compiles it (docs/bin.md, "A warm hook answers within 200 ms of CPU time").
 */
export const withCompileHints = (source: string, executed: readonly FunctionRange[]): string => {
  if (Array.isReadonlyArrayEmpty(executed)) {
    return source;
  }

  return inserted(source, insertionsAround(hintedRanges(source, executed)));
};

import { Array, Function, Option, pipe, Predicate, Record, Result, Schema, SchemaTransformation } from 'effect';

/**
 * A marker of a stack: a file a folder holds, such as `Gemfile`, or that a folder up to `depth` levels below it holds
 * (`depth` 0, the default, is the folder alone).
 */
export const DetectRuleSchema = Schema.Struct({
  depth: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
    .annotate({
      description: 'How many folder levels below the folder the file may be; 0, the folder alone, when absent.',
      examples: [1],
    })
    .pipe(Schema.optionalKey),
  file: Schema.NonEmptyString.annotate({
    description: 'The name of a file the folder holds, such as `package.json`, that marks the stack.',
    examples: ['package.json'],
  }),
});

/**
 * A marker of a stack.
 */
export type DetectRule = typeof DetectRuleSchema.Type;

/**
 * A stack as the configuration declares it: the markers that detect it, any of which is enough.
 */
export const StackSchema = Schema.Struct({
  detect: Schema.NonEmptyArray(DetectRuleSchema).annotate({
    description: 'The markers that detect the stack, any of which is enough.',
  }),
});

/**
 * A declared stack.
 */
export type Stack = typeof StackSchema.Type;

/**
 * The stacks by name, in the order they are detected in.
 */
const StackRecordSchema = Schema.Record(Schema.String, StackSchema).annotate({
  examples: [
    {
      web: {
        detect: [
          {
            file: 'package.json',
          },
        ],
      },
    },
  ],
});

/**
 * The stacks of a configuration by name.
 */
export type Stacks = typeof StackRecordSchema.Type;

/**
 * A stack of the list form, its name beside its markers.
 */
const NamedStackSchema = Schema.Struct({
  ...StackSchema.fields,
  name: Schema.NonEmptyString.annotate({
    description: "The stack's name, such as `web`, unique in the list.",
    examples: ['web'],
  }),
});

/**
 * A stack of the list form.
 */
type NamedStack = typeof NamedStackSchema.Type;

/**
 * The stacks as a list, each name once: the form whose order no formatter or key-sorting lint changes.
 */
const StackListSchema = Schema.Array(NamedStackSchema).check(
  Schema.makeFilter((stacks) => {
    const names = Array.map(stacks, ({ name }) => {
      return name;
    });

    return pipe(
      Array.findFirst(names, (name, index) => {
        return Array.contains(Array.take(names, index), name);
      }),
      Option.match({
        onNone: Function.constant(true),
        onSome: (name) => {
          return `the stack ${name} is listed twice`;
        },
      }),
    );
  }),
);

/**
 * The stacks of a configuration in the order they are detected in, the first one whose marker a folder holds being
 * the folder's stack: a list of `{ name, detect }` (`[{ name: 'ruby', detect: [...] }, { name: 'node', ... }]`), whose
 * order nothing reorders, or a map of `stacks.<name>.detect`, read in the order its keys are written (so a file whose
 * keys a lint sorts says `Key order matters.` above it, or uses the list). Both decode to the map.
 */
export const StacksSchema = Schema.Union([
  StackRecordSchema,
  StackListSchema.pipe(
    Schema.decodeTo(
      StackRecordSchema,
      SchemaTransformation.transform({
        decode: (stacks: readonly NamedStack[]): Stacks => {
          return Record.fromEntries(
            Array.map(stacks, ({ detect, name }) => {
              return [
                name,
                {
                  detect,
                },
              ];
            }),
          );
        },
        encode: (stacks: Stacks): readonly NamedStack[] => {
          return Array.map(Record.toEntries(stacks), ([name, { detect }]) => {
            return {
              detect,
              name,
            };
          });
        },
      }),
    ),
  ),
]);

/**
 * The stacks a configuration without `stacks` detects, in the reference harness's order: a `Gemfile`, then a
 * `package.json` or `pnpm-lock.yaml`, then a `kustomization.yaml` in the folder or up to two levels below it.
 */
const DEFAULT_STACK_ENTRIES: readonly (readonly [string, Stack])[] = [
  [
    'ruby',
    {
      detect: [
        {
          file: 'Gemfile',
        },
      ],
    },
  ],
  [
    'node',
    {
      detect: [
        {
          file: 'package.json',
        },
        {
          file: 'pnpm-lock.yaml',
        },
      ],
    },
  ],
  [
    'kustomize',
    {
      detect: [
        {
          depth: 2,
          file: 'kustomization.yaml',
        },
      ],
    },
  ],
];

/**
 * The stacks a configuration without `stacks` detects: {@link DEFAULT_STACK_ENTRIES} by name, in their order.
 */
export const DEFAULT_STACKS: Stacks = Record.fromEntries(DEFAULT_STACK_ENTRIES);

/**
 * Where a Policy entry runs, from its `stack` or `whenFile`: the markers that find its root, and how messages name it
 * (`stack node`, `file pnpm-lock.yaml`).
 */
export interface PolicyScope {
  readonly detect: readonly DetectRule[];
  readonly label: string;
}

/**
 * The scope of an entry's `whenFile`: the folder that holds the file.
 */
export const fileScope = (file: string): PolicyScope => {
  return {
    detect: [
      {
        file,
      },
    ],
    label: `file ${file}`,
  };
};

/**
 * The scope of an entry's `stack`, from the configuration's stacks; none when no stack has that name.
 */
export const stackScope = (stacks: Stacks, stack: string) => {
  return Option.map(Record.get(stacks, stack), (declared): PolicyScope => {
    return {
      detect: declared.detect,
      label: `stack ${stack}`,
    };
  });
};

/**
 * The names of the given stacks, for messages.
 */
export const stackNames = (stacks: Stacks) => {
  return pipe(Record.keys(stacks), Array.join(', '));
};

/**
 * Where an entry says it runs: in a stack or where a marker file is found, at most one of them.
 */
export interface ScopeFields {
  /**
   * The name of a stack of the configuration the entry runs in.
   */
  readonly stack?: string;
  /**
   * A marker file: the entry runs where it is found.
   */
  readonly whenFile?: string;
}

/**
 * The scope an entry's `stack` or `whenFile` gives it, against the configuration's stacks: none without either, the
 * problem when it gives both or names a stack the configuration does not have.
 */
export const requireScope = (stacks: Stacks, fields: ScopeFields): Result.Result<Option.Option<PolicyScope>, string> => {
  const { stack, whenFile } = fields;

  if (Predicate.isNotUndefined(stack) && Predicate.isNotUndefined(whenFile)) {
    return Result.fail('it gives both `stack` and `whenFile`; give one of them');
  }

  if (Predicate.isNotUndefined(whenFile)) {
    return Result.succeed(Option.some(fileScope(whenFile)));
  }

  if (Predicate.isUndefined(stack)) {
    return Result.succeed(Option.none());
  }

  return Result.map(
    Result.fromOption(stackScope(stacks, stack), () => {
      return `its stack ${stack} is not a configured stack (${stackNames(stacks)})`;
    }),
    Option.some,
  );
};

import { Array, Option, pipe, Predicate, Record, Result, Schema } from 'effect';

/**
 * A marker of a stack: a file a folder holds, such as `Gemfile`, or that a folder up to `depth` levels below it holds
 * (`depth` 0, the default, is the folder alone).
 */
export const DetectRuleSchema = Schema.Struct({
  depth: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
  file: Schema.NonEmptyString,
});

/**
 * A marker of a stack.
 */
export type DetectRule = typeof DetectRuleSchema.Type;

/**
 * A stack as the configuration declares it: the markers that detect it, any of which is enough.
 */
export const StackSchema = Schema.Struct({
  detect: Schema.NonEmptyArray(DetectRuleSchema),
});

/**
 * A declared stack.
 */
export type Stack = typeof StackSchema.Type;

/**
 * The stacks of a configuration by name, `stacks.<name>.detect`, in the order they are detected in: the first one
 * written whose marker a folder holds is the folder's stack.
 */
export const StacksSchema = Schema.Record(Schema.String, StackSchema);

/**
 * The stacks of a configuration by name.
 */
export type Stacks = typeof StacksSchema.Type;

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
 * Where an entry says it runs: its `stack` or `whenFile`, at most one of them.
 */
export interface ScopeFields {
  readonly stack?: string;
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

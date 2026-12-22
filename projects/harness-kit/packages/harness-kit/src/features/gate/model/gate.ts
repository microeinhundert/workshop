import { DigitsNumberSchema } from '@microeinhundert/effect-kit';
import { Array, Option, pipe, Predicate, Record, Schema, String } from 'effect';

/**
 * A gate's name, which names its runs and records: letters, digits, `.`, `_` and `-`.
 */
export const GateNameSchema = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9._-]+$/u))
  .annotate({
    description: "The gate's name, which names its runs and records: letters, digits, `.`, `_` and `-`.",
    examples: ['lint'],
  })
  .pipe(Schema.brand('GateName'));

/**
 * A gate's name.
 */
export type GateName = typeof GateNameSchema.Type;

/**
 * A text with something besides whitespace in it: a gate's command.
 */
const CommandTextSchema = Schema.String.check(Schema.isPattern(/\S/u)).annotate({
  description: 'The command line the gate runs.',
  examples: ['npm run lint'],
});

/**
 * A gate as a catalog or a derived rule writes it: a command line, or `{ name, run, exclusive?, timeout? }`, its name,
 * its command line, whether it runs alone in its repository (`gate run --exclusive`), and its time limit in seconds.
 */
export const GateEntrySchema = Schema.Union([
  CommandTextSchema,
  Schema.Struct({
    exclusive: Schema.Boolean.annotate({
      description: 'Whether the gate runs alone in its repository (`gate run --exclusive`); false when absent.',
    }).pipe(Schema.optionalKey),
    name: GateNameSchema,
    run: CommandTextSchema,
    timeout: Schema.Int.check(Schema.isGreaterThan(0))
      .annotate({
        description: "The gate's time limit in seconds; the runner's default when absent.",
        examples: [300],
      })
      .pipe(Schema.optionalKey),
  }),
]);

/**
 * A gate as it is written.
 */
type GateEntry = typeof GateEntrySchema.Type;

/**
 * A gate: its name, the command line it runs, whether it runs alone in its repository, and its time limit in seconds,
 * if it sets one.
 */
export interface Gate {
  readonly exclusive: boolean;
  readonly name: GateName;
  readonly run: string;
  readonly timeout: Option.Option<number>;
}

/**
 * The name of a gate written as a bare command line: the line with every run of other characters than a name allows
 * turned into one `-` and every run of `-` into one (`bin/rspec --fail-fast` → `bin-rspec-fail-fast`); `gate` for a
 * line that keeps nothing.
 */
const nameOfCommand = (run: string) => {
  const name = pipe(run, String.replaceAll(/[^A-Za-z0-9._-]+/gu, '-'), String.replaceAll(/-{2,}/gu, '-'), String.replace(/^-+/u, ''), String.replace(/-+$/u, ''));

  return GateNameSchema.make(String.isNonEmpty(name) ? name : 'gate');
};

/**
 * A gate as it is written, with its defaults: a bare command line is named after itself, runs beside other runs and
 * takes the runner's default time limit.
 */
export const gateOf = (entry: GateEntry): Gate => {
  if (Predicate.isString(entry)) {
    return {
      exclusive: false,
      name: nameOfCommand(entry),
      run: entry,
      timeout: Option.none(),
    };
  }

  return {
    exclusive: entry.exclusive ?? false,
    name: entry.name,
    run: entry.run,
    timeout: Option.fromUndefinedOr(entry.timeout),
  };
};

/**
 * A gate the working copy itself calls for: `gate` is added when the JSON file `when.file` of the repository root holds
 * a value at `when.path` (keys, from the top) that is neither `null` nor `false`, as a `jq` query reads it.
 */
const DerivedGateSchema = Schema.Struct({
  gate: GateEntrySchema.annotate({
    description: 'The gate to add: a command line, or an object with its name, command line, exclusivity and time limit.',
  }),
  when: Schema.Struct({
    file: Schema.NonEmptyString.annotate({
      description: 'The JSON file of the repository root to read.',
      examples: ['package.json'],
    }),
    path: Schema.NonEmptyArray(
      Schema.String.annotate({
        examples: ['scripts'],
      }),
    ).annotate({
      description: 'The keys, from the top, of the value to look for; the gate is added when it is neither `null` nor `false`, as a `jq` query reads it.',
    }),
  }).annotate({
    description: 'The condition under which the gate is added.',
  }),
});

/**
 * A derived gate as it is decoded.
 */
export type DerivedGate = typeof DerivedGateSchema.Type;

/**
 * A configuration's `gates`: `derived`, the gates the working copy calls for, added after the project's own or its
 * kind's, in order.
 */
export const GatesConfigSchema = Schema.Struct({
  derived: DerivedGateSchema.pipe(Schema.Array)
    .annotate({
      description: "The gates the working copy calls for, added after the project's own or its kind's, in order.",
    })
    .pipe(Schema.optionalKey),
});

/**
 * A configuration's `gates` as it is decoded.
 */
export type GatesConfig = typeof GatesConfigSchema.Type;

/**
 * Whether a JSON value is an array.
 */
const isJsonArray = Schema.is(Schema.Array(Schema.Json));

/**
 * A JSON value as an object; none for any other value.
 */
const asJsonObject = Schema.decodeUnknownOption(Schema.JsonObject);

/**
 * Reads the index of an array's element from the key of a path; none for any other key.
 */
const decodeIndex = Schema.decodeOption(DigitsNumberSchema);

/**
 * The value at one key of a JSON value: a field of an object, an element of an array by its index; none elsewhere.
 */
const childAt = (value: Schema.Json, key: string): Option.Option<Schema.Json> => {
  if (isJsonArray(value)) {
    return Option.flatMap(decodeIndex(key), (index) => {
      return Array.get(value, index);
    });
  }

  return Option.flatMap(asJsonObject(value), (object) => {
    return Record.get(object, key);
  });
};

/**
 * Whether a JSON value holds, at the given keys, a value that is neither `null` nor `false`.
 */
export const holdsValueAt = (value: Schema.Json, path: readonly string[]) => {
  const found = Array.reduce(path, Option.some(value), (current, key) => {
    return Option.flatMap(current, (json) => {
      return childAt(json, key);
    });
  });

  return Option.exists(found, (json) => {
    return Predicate.isNotNull(json) && json !== false;
  });
};

/**
 * The project's gates followed by the derived ones that apply, each derived gate left out when a gate before it runs
 * the same command line.
 */
export const withDerived = (gates: readonly Gate[], derived: readonly Gate[]) => {
  /**
   * Whether two gates run the same command line.
   */
  const sameRun = (first: Gate, second: Gate) => {
    return first.run === second.run;
  };

  const added = Array.filter(Array.dedupeWith(derived, sameRun), (gate) => {
    return !Array.containsWith(sameRun)(gates, gate);
  });

  return Array.appendAll(gates, added);
};

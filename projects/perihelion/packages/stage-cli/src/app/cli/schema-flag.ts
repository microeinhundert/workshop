import { LookupTable } from '@microeinhundert/effect-kit';
import { NO_SUCH_FIELD } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Effect, Function, Match, Option, pipe, Predicate, Schema, type SchemaAST, SchemaIssue } from 'effect';
import { CliError, type Command, Flag, Param, Primitive } from 'effect/cli';
import type { StandardSchemaV1 } from 'effect/StandardSchema';

/**
 * What a person is asked for where the text of a flag is not of its kind, by the kind's type name.
 */
const KIND_EXPECTED = LookupTable.make({
  file: 'the path of a file that can be read',
  integer: 'a whole number',
  number: 'a number',
  path: 'the path of a folder that is there',
});

/**
 * What a person is asked for by an issue without parts: a field left out and one the
 * value does not take as the help speaks of them, any other in Effect's own words.
 */
const leafSentence: SchemaIssue.LeafHook = (issue) => {
  return Match.value(issue).pipe(Match.tag('MissingKey', Function.constant('Expected a value')), Match.tag('UnexpectedKey', Function.constant(NO_SUCH_FIELD)), Match.orElse(SchemaIssue.defaultLeafHook));
};

/**
 * The refusals of an issue, each as its sentence and the part of the value it is about, in Effect's own
 * words but for a leaf's ({@link leafSentence}): the `message` a check states, else `Expected <what>` by
 * the `expected` annotation it states (`Expected 0 to 1`,
 * `Expected a name of letters, digits, _, . and - alone`), which every check a flag decodes with states, a
 * text form its own (`refusedAsForm`). It reports at least one refusal, each at a path of the value's keys.
 */
const formatRefusals = SchemaIssue.makeFormatterStandardSchemaV1({
  leafHook: leafSentence,
});

/**
 * One refusal as a person reads it: its sentence, with the part of the value it is about named in
 * words after it (`Expected 0 to 1 for red`), never as a path. The keys are the path's property
 * keys, all of it as Effect's formatter reports it (the Standard Schema type also allows a
 * refusal without a path and segments that hold their key, which the formatter never reports).
 */
const sentenceOf = ({ message, path = [] }: StandardSchemaV1.Issue) => {
  const keys = Array.filter(path, Predicate.isPropertyKey);

  if (Array.isReadonlyArrayEmpty(keys)) {
    return message;
  }

  return `${message} for ${Array.join(Array.map(keys, String), ' ')}`;
};

/**
 * The refusals a person reads of an issue. Decoding stops at the first, so there are several only where a value fits
 * no member of a union, such as a colour: a member that has none of the value's fields then refuses a field another
 * member takes, which says nothing while any other refusal does.
 */
const tellingRefusals = (issue: SchemaIssue.Issue) => {
  const refusals = formatRefusals(issue).issues;

  const telling = Array.filter(refusals, ({ message }) => {
    return message !== NO_SUCH_FIELD;
  });

  if (Array.isReadonlyArrayEmpty(telling)) {
    return refusals;
  }

  return telling;
};

/**
 * The sentences of the refusals of an issue, each once also where several members of a union refuse the same, which the
 * refusal's `InvalidValue` carries as `expected`. The command line prints it after the flag and its text unchanged
 * where it starts with `Expected `, and with `Expected: ` before it otherwise: a check that states `expected` reads the
 * first way, one that states only a `message`, such as a channel with nothing in it, the second. The printed-line tests
 * of `schema-flag.test.ts` and `schema-flag.sentence.test.ts` pin each kind.
 */
export const refusalOf = (issue: SchemaIssue.Issue) => {
  return pipe(tellingRefusals(issue), Array.map(sentenceOf), Array.dedupe, Array.join('; '));
};

/**
 * What a person reads where the text of a flag is not of its kind: the kind
 * in words ({@link KIND_EXPECTED}), else the primitive's own sentence.
 */
const kindRefusal = (typeName: string, problem: string) => {
  return Option.match(KIND_EXPECTED.lookup(typeName), {
    onNone: Function.constant(problem),
    onSome: (expected) => {
      return `Expected ${expected}`;
    },
  });
};

/**
 * The refusal of a flag's value: `InvalidValue` naming the flag and the text as the person typed it.
 */
const refused = (name: string, raw: string, expected: string) => {
  return CliError.InvalidValue.make({
    expected,
    kind: 'flag',
    option: name,
    value: raw,
  });
};

/**
 * Reads a text with the primitive and decodes it with the schema, by the
 * parser's options where it needs any, failing with the sentence a person reads.
 */
export const textReader = <Value, Parsed>(primitive: Primitive.Primitive<Parsed>, schema: Schema.Codec<Value, Parsed>, options?: SchemaAST.ParseOptions) => {
  const typeName = Primitive.getTypeName(primitive);
  const decode = Schema.decodeEffect(schema, options);

  return Effect.fnUntraced(function* (text: string) {
    const parsed = yield* primitive.parse(text).pipe(
      Effect.mapError((problem) => {
        return kindRefusal(typeName, problem);
      }),
    );

    return yield* decode(parsed).pipe(
      Effect.mapError((error) => {
        return refusalOf(error.issue);
      }),
    );
  });
};

/**
 * A flag that gives its text as typed, read by a reader ({@link readFlag}).
 */
const readFrom = <Value>(typed: Flag.Flag<string>, name: string, read: (text: string) => Effect.Effect<Value, string, Command.Environment>) => {
  return Flag.mapEffect(typed, (raw) => {
    return Effect.mapError(read(raw), (expected) => {
      return refused(name, raw, expected);
    });
  });
};

/**
 * The flag of the given name whose text a reader reads. A text it refuses fails as every refused flag does, with
 * `InvalidValue` naming the flag and the text as typed, and reads to a person as one sentence for every kind of check:
 * `Invalid value for flag --dimmer: "2.0". Expected 0 to 1`, `… Expected a number`, `… Expected 0 to 1 for red`.
 */
export const readFlag = <Value>(name: string, read: (text: string) => Effect.Effect<Value, string, Command.Environment>) => {
  return readFrom(Flag.String(name), name, read);
};

/**
 * The flag of the given name whose text the primitive reads (`Primitive.Finite`, `'dimmer'`), decoded with the schema.
 */
export const schemaFlag = <Value, Parsed>(primitive: Primitive.Primitive<Parsed>, name: string, schema: Schema.Codec<Value, Parsed>) => {
  return readFlag(name, textReader(primitive, schema)).pipe(Flag.withMetavar(Primitive.getTypeName(primitive)));
};

/**
 * Effect's kind for a path, by which the shell completions offer the names of files, of
 * folders or of both, but which gives the path as typed, where that kind makes it absolute:
 * a refusal echoes the text, and a name may be one from the repository's root.
 */
const typedPath = (pathType: Primitive.PathType) => {
  return {
    ...Primitive.Path(pathType),
    parse: Effect.succeed<string>,
  };
};

/**
 * The argument of the given name that takes the path of a file or a folder, as typed.
 */
export const pathArgument = (name: string) => {
  return Param.makeSingle({
    kind: Param.argumentKind,
    name,
    primitiveType: typedPath('either'),
  });
};

/**
 * A flag of the given name that gives the path of a file or of a folder as typed.
 */
const typedPathFlag = (name: string, pathType: 'directory' | 'file') => {
  return Param.makeSingle({
    kind: Param.flagKind,
    name,
    primitiveType: typedPath(pathType),
    typeName: pathType,
  });
};

/**
 * The flag of the given name that takes the path of a file, such as one to write, decoded with the schema.
 */
export const fileNameFlag = <Value>(name: string, schema: Schema.Codec<Value, string>) => {
  return readFrom(typedPathFlag(name, 'file'), name, textReader(Primitive.String, schema));
};

/**
 * The flag of the given name that takes a file, whose text is decoded with the schema.
 */
export const fileFlag = <Value>(name: string, schema: Schema.Codec<Value, string>, options?: SchemaAST.ParseOptions) => {
  return readFrom(typedPathFlag(name, 'file'), name, textReader(Primitive.FileText, schema, options));
};

/**
 * The flag of the given name that takes a folder that is there, and gives its absolute path.
 */
export const folderFlag = (name: string) => {
  return readFrom(typedPathFlag(name, 'directory'), name, textReader(Primitive.Path('directory', true), Schema.String));
};

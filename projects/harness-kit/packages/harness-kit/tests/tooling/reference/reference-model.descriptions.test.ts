import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Function, Match, Option, Path, pipe, Predicate, Schema, type SchemaAST, String, Tuple } from 'effect';

import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { HarnessConfigSchema } from '#src/features/config/model/harness-config.ts';
import { unexpressedCheck } from '#src/shared/model/json-schema-check.ts';
import { standaloneSchema } from '#src/shared/model/protocol-schema.ts';

/**
 * The `description` of annotations, if they hold one.
 */
const descriptionOf = (annotations: SchemaAST.AST['annotations']): readonly string[] => {
  return pipe(Option.fromUndefinedOr(annotations?.description), Option.filter(Predicate.isString), Option.toArray);
};

/**
 * The descriptions of a check and of the checks of a group.
 */
const checkDescriptions = (check: SchemaAST.Check<unknown>): readonly string[] => {
  return Match.value(check).pipe(
    Match.tag('FilterGroup', (group) => {
      return [...descriptionOf(group.annotations), ...Array.flatMap(group.checks, checkDescriptions)];
    }),
    Match.tag('Filter', (filter) => {
      return descriptionOf(filter.annotations);
    }),
    Match.exhaustive,
  );
};

/**
 * The Schemas a node holds: an object's property and index types, an array's elements, a union's members and a
 * declaration's type parameters. A suspended Schema is not followed, so a recursive one ends.
 */
const childrenOf = (ast: SchemaAST.AST): readonly SchemaAST.AST[] => {
  return Match.value(ast).pipe(
    Match.tag('Objects', (objects) => {
      return [
        ...Array.map(objects.propertySignatures, (signature) => {
          return signature.type;
        }),
        ...Array.flatMap(objects.indexSignatures, (signature) => {
          return [signature.parameter, signature.type];
        }),
      ];
    }),
    Match.tag('Arrays', (arrays) => {
      return [...arrays.elements, ...arrays.rest];
    }),
    Match.tag('Union', (union) => {
      return union.types;
    }),
    Match.tag('Declaration', (declaration) => {
      return declaration.typeParameters;
    }),
    Match.orElse(Function.constant([])),
  );
};

/**
 * Every description a Schema carries, wherever it is put: on the Schema, its key, its checks, the Schemas it is
 * encoded through, and the Schemas it holds.
 */
const astDescriptions = (ast: SchemaAST.AST): readonly string[] => {
  return [
    ...descriptionOf(ast.annotations),
    ...descriptionOf(ast.context?.annotations),
    ...Array.flatMap(ast.checks ?? [], checkDescriptions),
    ...Array.flatMap(ast.encoding ?? [], (link) => {
      return astDescriptions(link.to);
    }),
    ...Array.flatMap(childrenOf(ast), astDescriptions),
  ];
};

/**
 * Writes a value as JSON text.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * The descriptions a Schema carries that its JSON Schema leaves out: those whose JSON text it does not hold as
 * `"description":<text>`.
 */
const lostDescriptions = Effect.fnUntraced(function* (schema: Schema.Top) {
  const document = yield* schema.pipe(standaloneSchema, encodeJson);

  return yield* Effect.filter(
    astDescriptions(schema.ast),
    (description) => {
      return Effect.map(encodeJson(description), (text) => {
        return !pipe(document, String.includes(`"description":${text}`));
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Each built-in Policy's options Schema by the constructor's name, and the configuration's Schema.
 */
const DESCRIBED_SCHEMAS = [
  ...Array.map(BUILT_IN_CONSTRUCTORS, ({ name, options }) => {
    return Tuple.make(name, options);
  }),
  Tuple.make('configuration', HarnessConfigSchema),
];

/**
 * An options Schema's JSDoc and the Schema's name, right before its declaration.
 */
const OPTIONS_SCHEMA_DOC = /\/\*\*((?:(?!\*\/)[\s\S])*)\*\/\n(?:export )?const (\w+OptionsSchema)\b/gu;

/**
 * A line of a JSDoc list that names an option, such as ` * - \`forgeRemote\`: …`.
 */
const OPTION_LIST_LINE = /^ \* - `/mu;

/**
 * What the JSDoc of an options Schema whose options carry descriptions names instead of listing them: the annotation.
 */
const ANNOTATION_POINTER = '`description`';

/**
 * The problems of the options Schemas a module declares: a JSDoc that lists the options, or one that does not point at
 * the annotations when the module annotates them.
 */
const jsdocProblems = (file: string, text: string): readonly string[] => {
  const annotated = pipe(text, String.includes('description:'));

  return pipe(
    text,
    String.matchAll(OPTIONS_SCHEMA_DOC),
    Array.fromIterable,
    Array.flatMap((match) => {
      const doc = match[1] ?? '';
      const name = match[2] ?? '';

      return [
        ...Array.filter([`${file}: the JSDoc of ${name} lists its options`], () => {
          return OPTION_LIST_LINE.test(doc);
        }),
        ...Array.filter([`${file}: the JSDoc of ${name} does not point at its annotations`], () => {
          return annotated && !pipe(doc, String.includes(ANNOTATION_POINTER));
        }),
      ];
    }),
  );
};

layer(NodeServices.layer)('The descriptions of the reference', (it) => {
  it.effect('keeps every description an options Schema or the configuration carries in its JSON Schema', () => {
    return Effect.gen(function* () {
      const lost = yield* Effect.forEach(
        DESCRIBED_SCHEMAS,
        Effect.fnUntraced(function* ([name, schema]: readonly [string, Schema.Top]) {
          const descriptions = yield* lostDescriptions(schema);

          return Array.map(descriptions, (description) => {
            return `${name}: ${description}`;
          });
        }),
        {
          concurrency: 1,
        },
      );

      const undescribed = Array.filter(BUILT_IN_CONSTRUCTORS, ({ options }) => {
        return Array.isReadonlyArrayEmpty(astDescriptions(options.ast));
      });

      assert.deepStrictEqual(Array.flatten(lost), []);
      assert.deepStrictEqual(
        Array.map(undescribed, ({ name }) => {
          return name;
        }),
        [],
      );
    });
  });

  it.effect('notices a description put after a decoding default, on a check JSON Schema cannot express, after a transformation or on a defaulted key', () => {
    return Effect.gen(function* () {
      const plainCheck = Schema.makeFilter((text: string) => {
        return text.length > 0;
      });

      const lost = yield* lostDescriptions(
        Schema.Struct({
          afterCheck: Schema.String.check(plainCheck).annotate({
            description: 'after a check',
          }),
          afterDefault: Schema.String.pipe(Schema.withDecodingDefaultKey(Effect.succeed('a'))).annotate({
            description: 'after a default',
          }),
          afterTransformation: Schema.FiniteFromString.annotate({
            description: 'after a transformation',
          }),
          kept: Schema.String.annotate({
            description: 'before a default',
          }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('a'))),
          keyOfDefault: Schema.String.pipe(Schema.withDecodingDefaultKey(Effect.succeed('a'))).annotateKey({
            description: 'on a defaulted key',
          }),
        }),
      );

      assert.deepStrictEqual(lost, ['after a check', 'after a default', 'after a transformation', 'on a defaulted key']);
    });
  });

  it.effect('keeps a description on either side of optionalKey, after a built-in check, before a custom check, on a custom check with toJsonSchema, and on a plain or optional key', () => {
    return Effect.gen(function* () {
      const plainCheck = Schema.makeFilter((text: string) => {
        return text.length > 0;
      });

      const expressedCheck = Schema.makeFilter(
        (text: string) => {
          return text.length > 0;
        },
        {
          description: 'on a check with toJsonSchema',
          toJsonSchema: unexpressedCheck,
        },
      );

      const schema = Schema.Struct({
        afterBuiltInCheck: Schema.String.check(Schema.isMinLength(1)).annotate({
          description: 'after a built-in check',
        }),
        afterOptionalKey: Schema.optionalKey(Schema.String).annotate({
          description: 'after optionalKey',
        }),
        beforeCustomCheck: Schema.String.annotate({
          description: 'before a custom check',
        }).check(plainCheck),
        beforeOptionalKey: Schema.optionalKey(
          Schema.String.annotate({
            description: 'before optionalKey',
          }),
        ),
        expressedCheck: Schema.String.check(expressedCheck),
        keyOfOptional: Schema.optionalKey(Schema.String).annotateKey({
          description: 'on an optional key',
        }),
        keyOfPlain: Schema.String.annotateKey({
          description: 'on a plain key',
        }),
      });

      const lost = yield* lostDescriptions(schema);
      const document = yield* schema.pipe(standaloneSchema, encodeJson);

      assert.deepStrictEqual(lost, []);
      assert.include(document, '"allOf":[{"description":"on an optional key"}]');
      assert.include(document, '"allOf":[{"description":"on a plain key"}]');
    });
  });

  it.effect('loses a description where the canonical JSON codec adds a transformation, as on Number, Unknown, BigInt and Date, but not on Finite or Int', () => {
    return Effect.gen(function* () {
      const lost = yield* lostDescriptions(
        Schema.Struct({
          bigInt: Schema.BigInt.annotate({
            description: 'on BigInt',
          }),
          date: Schema.Date.annotate({
            description: 'on Date',
          }),
          finite: Schema.Finite.annotate({
            description: 'on Finite',
          }),
          int: Schema.Int.annotate({
            description: 'on Int',
          }),
          // The case is `Schema.Number` itself, whose canonical JSON codec adds the transformation that drops it.
          // @effect-diagnostics-next-line schemaNumber:off
          number: Schema.Number.annotate({
            description: 'on Number',
          }),
          unknown: Schema.Unknown.annotate({
            description: 'on Unknown',
          }),
        }),
      );

      assert.deepStrictEqual(lost, ['on BigInt', 'on Date', 'on Number', 'on Unknown']);
    });
  });

  it.effect('points at the description annotations instead of repeating them in a list', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const source = path.join(import.meta.dirname, '..', '..', '..', 'src');

      const files = yield* fileSystem.readDirectory(source, {
        recursive: true,
      });

      const problems = yield* Effect.forEach(
        Array.filter(files, String.endsWith('.ts')),
        (file) => {
          return Effect.map(fileSystem.readFileString(path.join(source, file)), (text) => {
            return jsdocProblems(file, text);
          });
        },
        {
          concurrency: 'unbounded',
        },
      );

      assert.deepStrictEqual(Array.flatten(problems), []);
    });
  });
});

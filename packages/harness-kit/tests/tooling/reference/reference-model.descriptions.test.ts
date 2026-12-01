import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Function, Match, Option, pipe, Predicate, Schema, type SchemaAST, String, Tuple } from 'effect';

import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { HarnessConfigSchema } from '#src/features/config/model/harness-config.ts';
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

  return yield* Effect.filter(astDescriptions(schema.ast), (description) => {
    return Effect.map(encodeJson(description), (text) => {
      return !pipe(document, String.includes(`"description":${text}`));
    });
  });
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

describe('The descriptions of the reference', () => {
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
});

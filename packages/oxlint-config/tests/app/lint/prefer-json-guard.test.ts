import { preferJsonGuard } from '#src/app/lint/prefer-json-guard.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a copy of `isJsonArray`.
 */
const ARRAY_ERROR = {
  data: {
    guard: 'isJsonArray',
  },
  messageId: 'jsonGuard',
};

/**
 * The diagnostic of a copy of `isJsonObject`.
 */
const OBJECT_ERROR = {
  data: {
    guard: 'isJsonObject',
  },
  messageId: 'jsonGuard',
};

ruleTester.run('house/prefer-json-guard', preferJsonGuard, {
  invalid: [
    {
      code: 'const isList = (value: Schema.Json): value is Schema.JsonArray => { return Array.isArray(value); };',
      errors: [ARRAY_ERROR],
      name: 'a type predicate for an array',
    },
    {
      code: 'const isRecord = (value: Schema.Json | undefined): value is Schema.JsonObject => { return Predicate.isObject(value); };',
      errors: [OBJECT_ERROR],
      name: 'a type predicate for an object, of a value that may be absent',
    },
    {
      code: 'const isRecord = (value: Schema.Json): value is Schema.JsonObject => { return Predicate.isObject(value) && !Array.isArray(value); };',
      errors: [OBJECT_ERROR],
      name: 'a type predicate that checks more than it has to',
    },
    {
      code: 'function isList(value: Schema.Json): value is readonly Schema.Json[] { return Array.isArray(value); }',
      errors: [ARRAY_ERROR],
      name: 'a function declaration that spells the array type out',
    },
    {
      code: 'const isList = (value: Schema.Json) => { return Array.isArray<Schema.Json>(value); };',
      errors: [ARRAY_ERROR],
      name: 'a guard whose type is inferred',
    },
    {
      code: 'const isRecord = (value: Schema.Json) => Predicate.isObject(value);',
      errors: [OBJECT_ERROR],
      name: 'a guard with an expression body',
    },
    {
      code: "import { Predicate, type Schema } from 'effect'; const isRecord = (value: Schema.Json) => Predicate.isObject(value);",
      errors: [OBJECT_ERROR],
      name: 'a type-only import of Schema',
    },
    {
      code: 'const isRecord = Schema.is(Schema.JsonObject);',
      errors: [OBJECT_ERROR],
      name: 'a guard built from the schema of an object',
    },
    {
      code: 'const isList = Schema.is(Schema.Array(Schema.Json));',
      errors: [ARRAY_ERROR],
      name: 'a guard built from the schema of an array',
    },
  ],
  valid: [
    "import { isJsonObject } from '@microeinhundert/effect-kit'; const found = Option.liftPredicate(value, isJsonObject);",
    // The guards of effect-kit take a JSON value, and an unknown one is decoded.
    'const isRecord = (value: unknown): value is Schema.JsonObject => { return Predicate.isObject(value); };',
    'const decodeObject = Schema.decodeUnknownOption(Schema.JsonObject);',
    // A guard that asks more of the value than its kind.
    'const isTexts = (value: Schema.Json): value is readonly string[] => { return Array.isArray(value) && Array.every(value, Predicate.isString); };',
    'const isTagged = (value: Schema.Json): value is Schema.JsonObject => { return isJsonObject(value) && Predicate.hasProperty(value, "type"); };',
    'const isTagged = (value: Schema.Json): value is Schema.JsonObject => { return Predicate.hasProperty(value, "type"); };',
    'const isNamed = (value: Schema.Json): value is Schema.JsonObject => { return Predicate.isObject(value) && hasName(value); };',
    'const isTagged = (value: Schema.Json): value is Schema.JsonObject => { if (!Predicate.isObject(value)) { return false; } return "type" in value; };',
    'const isPair =(value: Schema.Json): value is Schema.JsonArray => { return Array.isArray(value) && value.length === 2; };',
    'const isTexts = Schema.is(Schema.Array(Schema.String));',
    'const isAbsent = (value: Schema.Json) => { return Predicate.isNull(value); };',
    'const holdsList = (value: Schema.Json, other: Schema.Json) => { return Array.isArray(other); };',
    'const isLeaf = (value: Schema.Json) => { return !Array.isArray(value); };',
    'const isList = (value: Tree): value is readonly Tree[] => { return Array.isArray(value); };',
    'const kindOf = (value: Schema.Json) => { if (Array.isArray(value)) { return "array"; } return "other"; };',
    "import { Schema } from 'other'; const isList = (value: Schema.Json): value is Schema.JsonArray => { return Array.isArray(value); };",
  ],
});

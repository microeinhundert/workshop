import { preferSchemaJsonObject } from '#src/app/lint/prefer-schema-json-object.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A rejected record of JSON values, fixed to the given code.
 */
const fixed = (code: string, output: string) => {
  return {
    code,
    errors: [
      {
        messageId: 'jsonObject',
      },
    ],
    output,
  };
};

ruleTester.run('house/prefer-schema-json-object', preferSchemaJsonObject, {
  invalid: [
    fixed("import { Schema } from 'effect';\nconst Fields = Schema.Record(Schema.String, Schema.Json);", "import { Schema } from 'effect';\nconst Fields = Schema.JsonObject;"),
    fixed("import { Schema as S } from 'effect';\nconst Fields = S.optionalKey(S.Record(S.String, S.Json));", "import { Schema as S } from 'effect';\nconst Fields = S.optionalKey(S.JsonObject);"),
    fixed("import { Schema } from 'effect';\nconst Nested = Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Json));", "import { Schema } from 'effect';\nconst Nested = Schema.Record(Schema.String, Schema.JsonObject);"),
    fixed('const Fields = Schema.Record(Schema.String, Schema.Json).pipe(Schema.optionalKey);', 'const Fields = Schema.JsonObject.pipe(Schema.optionalKey);'),
  ],
  valid: [
    "import { Schema } from 'effect';\nconst Fields = Schema.JsonObject;",
    "import { Schema } from 'effect';\nconst Counts = Schema.Record(Schema.String, Schema.Number);",
    "import { Schema } from 'effect';\nconst Keyed = Schema.Record(Schema.Literals(['a', 'b']), Schema.Json);",
    "import { Schema } from 'effect';\nconst Mutable = Schema.Record(Schema.String, Schema.MutableJson);",
    "import { Schema } from 'other';\nconst Fields = Schema.Record(Schema.String, Schema.Json);",
  ],
});

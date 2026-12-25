import { noCopiedCheckId } from '#src/app/lint/no-copied-check-id.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'copiedCheckId',
};

ruleTester.run('house/no-copied-check-id', noCopiedCheckId, {
  invalid: [
    {
      code: "const isWhole = check.id === 'effect/schema/isInt';",
      errors: [
        {
          message: 'This copies the id of a check of `effect/Schema` by hand, which no type ties to the check, so a renamed id fails in silence. Read it from the check’s reviver: `SchemaRepresentation.isIntReviver.id` of `effect`.',
        },
      ],
      name: 'an id compared with',
    },
    {
      code: 'const isWhole = check.id === `effect/schema/isInt`;',
      errors: [ERROR],
      name: 'an id in a template without interpolation',
    },
    {
      code: "const LIMITS = { 'effect/schema/isLessThan': 'at most' };",
      errors: [ERROR],
      name: 'an id as a key',
    },
  ],
  valid: [
    {
      code: "import { SchemaRepresentation } from 'effect'; const isWhole = check.id === SchemaRepresentation.isIntReviver.id;",
      name: 'the id of the reviver',
    },
    {
      code: "import { Schema } from 'effect/Schema';",
      name: 'an import of the module',
    },
    {
      code: "const own = 'acme/schema/isInt';",
      name: 'an id of another library',
    },
  ],
});

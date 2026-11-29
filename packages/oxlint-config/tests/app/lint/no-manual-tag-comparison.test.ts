import { noManualTagComparison } from '#src/app/lint/no-manual-tag-comparison.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('no-manual-tag-comparison', noManualTagComparison, {
  invalid: [
    {
      code: 'value._tag === "Ready";',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: '"Ready" !== value["_tag"];',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'value?._tag === "Ready";',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: '"Ready" === (value._tag);',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'switch (value._tag) { case "Ready": handleReady(value); }',
      errors: [
        {
          messageId: 'manualSwitch',
        },
      ],
    },
    {
      code: 'switch (value?._tag) { case "Ready": handleReady(value); }',
      errors: [
        {
          messageId: 'manualSwitch',
        },
      ],
    },
    {
      code: '(value as Tagged)._tag === "Ready";',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'value!._tag === "Ready";',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: '(value._tag satisfies string) === "Ready";',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'value._tag === `Ready`;',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'value._tag === ("Ready" as const);',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'const { _tag } = value; if (_tag === "Ready") handleReady(value);',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'const isReady = ({ _tag: tag }) => { return tag === "Ready"; };',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'switch ((value as Tagged)._tag) { case "Ready": handleReady(value); }',
      errors: [
        {
          messageId: 'manualSwitch',
        },
      ],
    },
    {
      code: 'const { _tag } = value; switch (_tag) { case "Ready": handleReady(value); }',
      errors: [
        {
          messageId: 'manualSwitch',
        },
      ],
    },
    {
      code: '["Ready", "Done"].includes(value._tag);',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: '([`Ready`, "Done"] as const).includes(value?._tag);',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'Array.contains(["Ready", "Done"], value._tag);',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'pipe(["Ready", "Done"], Array.contains(value._tag));',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'Array.contains(value._tag)(["Ready", "Done"]);',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'const TAGS = HashSet.make("Ready", "Done"); TAGS.pipe(HashSet.has(value._tag));',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'HashSet.has(HashSet.make("Ready", "Done"), value._tag);',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: "import { Array as A } from 'effect'; A.contains(['Ready', 'Done'], value._tag);",
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'const TAGS = ["Ready", "Done"]; TAGS.includes(value._tag);',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'const TAGS = HashSet.make("Ready", "Done"); HashSet.has(TAGS, value._tag);',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
    {
      code: 'const TAGS = ["Ready", "Done"] as const; Array.contains(TAGS, value._tag);',
      errors: [
        {
          messageId: 'manualComparison',
        },
      ],
    },
  ],
  valid: [
    'const { status } = value; if (status === "Ready") handleReady(value);',
    'const { _tag } = value; const tag = _tag; if (tag === "Ready") handleReady(value);',
    '["Ready", "Done"].includes(value.status);',
    '[status, "Done"].includes(value._tag);',
    'tags.includes(value._tag);',
    'const tags = loadTags(); tags.includes(value._tag);',
    'let tags = ["Ready", "Done"]; tags = other; tags.includes(value._tag);',
    'const tags = ["Ready", status]; tags.includes(value._tag);',
    'const read = (tags) => tags.includes(value._tag);',
    'Array.contains(tags, value._tag);',
    'HashSet.has(tags, value._tag);',
    'pipe(tags, Array.contains(value._tag));',
    'Array.contains(value._tag)(tags);',
    'pipe(["Ready", "Done"], Array.contains(value.status));',
    'HashSet.has(HashSet.make("Ready", "Done"), value.status);',
    "import { Array } from './local'; Array.contains(['Ready', 'Done'], value._tag);",
    'Effect.catch((error) => ["NotFound", "Gone"].includes(error._tag) ? recover : fail);',
    'Predicate.isTagged("Ready")(value);',
    'Match.value(value).pipe(Match.tag("Ready", handleReady));',
    'if (value.status === "Ready") handleReady(value);',
    'Effect.catch((error) => error._tag === "NotFound" ? recover : fail);',
    'Effect.catch((error) => Effect.sync(() => error._tag === "NotFound"));',
    'const { catch: recoverAll } = Effect; recoverAll((error) => error._tag === "NotFound" ? recover : fail);',
  ],
});

import { noManualTaggedConstruction } from '#src/app/lint/no-manual-tagged-construction.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('no-manual-tagged-construction', noManualTaggedConstruction, {
  invalid: [
    {
      code: 'const value = { _tag: "Ready", payload };',
      errors: [
        {
          messageId: 'manualConstruction',
        },
      ],
    },
    {
      code: 'const value = { ["_tag"]: "Ready" };',
      errors: [
        {
          messageId: 'manualConstruction',
        },
      ],
    },
    {
      code: 'const value = { _tag: "Ready" as const, payload };',
      errors: [
        {
          messageId: 'manualConstruction',
        },
      ],
    },
    {
      code: 'const value = { _tag: "Ready" satisfies Status };',
      errors: [
        {
          messageId: 'manualConstruction',
        },
      ],
    },
    {
      code: 'const value = { _tag: `Ready` };',
      errors: [
        {
          messageId: 'manualConstruction',
        },
      ],
    },
    {
      code: 'const value = { _tag: ("Ready") };',
      errors: [
        {
          messageId: 'manualConstruction',
        },
      ],
    },
    {
      code: 'Match.orElse(() => { return { _tag: "Ready" }; });',
      errors: [
        {
          messageId: 'manualConstruction',
        },
      ],
    },
    {
      code: 'const value = { _tag: tag, payload };',
      errors: [
        {
          messageId: 'manualConstruction',
        },
      ],
    },
    {
      code: 'const value = { _tag, payload };',
      errors: [
        {
          messageId: 'manualConstruction',
        },
      ],
    },
    {
      code: 'const value = { _tag: Tags.ready, payload };',
      errors: [
        {
          messageId: 'manualConstruction',
        },
      ],
    },
    {
      code: 'const value = { _tag: `${prefix}Ready` };',
      errors: [
        {
          messageId: 'manualConstruction',
        },
      ],
    },
    {
      code: 'Struct.renameKeys({ _tag: "Ready" }, { value: "data" });',
      errors: [
        {
          messageId: 'manualConstruction',
        },
      ],
    },
    {
      code: 'handle({ reason: { _tag: "Timeout" } });',
      errors: [
        {
          messageId: 'manualConstruction',
        },
      ],
    },
  ],
  valid: [
    'Match.when({ reason: { _tag: "Timeout" } }, f);',
    'Match.whenOr({ cause: { reason: { _tag: "A" } } }, { _tag: "B" }, f);',
    'Match.when([{ _tag: "A" }, { _tag: "B" }], f);',
    'Match.not({ items: [{ _tag: "A" }] }, f);',
    'Match.when({ _tag: "Ready" }, handleReady);',
    'const M = Match; M.when({ _tag: "Ready" }, handleReady);',
    'Match.not({ "_tag": "Pending" });',
    "Match.whenOr({ _tag: 'A' }, { _tag: 'B' }, f);",
    "Match.whenAnd({ _tag: 'A' }, { value: 1 }, f);",
    'Match.whenOr({ _tag: "Ready" }, { _tag: "Done" }, handleSettled);',
    'Match.whenAnd({ _tag: "Ready" }, { ready: true }, handleReady);',
    'Match.when({ error: { _tag: "NotFound" } }, handleMissing);',
    'Match.when({ _tag: "Ready" } as const, handleReady);',
    "import { Match as M } from 'effect'; M.when({ _tag: 'Ready' }, handleReady);",
    "import * as M from 'effect/Match'; M.whenOr({ _tag: 'Ready' }, handleReady);",
    'const { when } = Match; when({ _tag: "Ready" }, handleReady);',
    'Schema.encodeKeys({ _tag: "hook_event_name", sessionId: "session_id" });',
    "import * as S from 'effect/Schema'; S.encodeKeys({ _tag: 'type' });",
    'Struct.renameKeys(input, { _tag: "kind" });',
    'Struct.renameKeys({ _tag: "kind" })(input);',
    'Ready.make({ value });',
    'new NotFound({ id });',
    "PlatformError.systemError({ _tag: 'NotFound', method: 'spawn', module: 'ChildProcess' });",
    'PlatformError.systemError({ _tag: reason, method, module: "FileSystem" });',
    "import { systemError } from 'effect/PlatformError'; systemError({ _tag: 'PermissionDenied', method, module });",
    'const schema = { properties: { _tag: { enum: ["Deny"], type: "string" } } };',
  ],
});

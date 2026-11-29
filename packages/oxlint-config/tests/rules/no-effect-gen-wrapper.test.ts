import { ruleTester } from '#src/rule-tester.ts';
import { noEffectGenWrapper } from '#src/rules/no-effect-gen-wrapper.ts';

ruleTester.run('studio/no-effect-gen-wrapper', noEffectGenWrapper, {
  invalid: [
    {
      code: 'const open = (index) => { return Effect.gen(function* () { yield* show(index); }); };',
      errors: [
        {
          messageId: 'effectGenWrapper',
        },
      ],
    },
    {
      code: 'const open = (index) => Effect.gen(function* () { yield* show(index); });',
      errors: [
        {
          messageId: 'effectGenWrapper',
        },
      ],
    },
    {
      code: 'function open(index) { return Effect.gen(function* () { yield* show(index); }); }',
      errors: [
        {
          messageId: 'effectGenWrapper',
        },
      ],
    },
    {
      code: 'const migrate = Effect.fnUntraced(function* () { yield* run(); }); const program = run(migrate());',
      errors: [
        {
          messageId: 'oneShotFunction',
        },
      ],
    },
    {
      code: "const migrate = Effect.fn('migrate')(function* () { yield* run(); }); const program = run(migrate());",
      errors: [
        {
          messageId: 'oneShotFunction',
        },
      ],
    },
  ],
  valid: [
    'const migrate = Effect.fnUntraced(function* () { yield* run(); }); const first = migrate(); const second = migrate();',
    'const migrate = Effect.fnUntraced(function* (index) { yield* run(index); }); const program = migrate(1);',
    'const migrate = Effect.fnUntraced(function* () { yield* run(); }); const program = handle(migrate);',
    'export const migrate = Effect.fnUntraced(function* () { yield* run(); });',
    'const migrate = Effect.gen(function* () { yield* run(); }); const program = run(migrate);',
    'const open = Effect.fnUntraced(function* (index) { yield* show(index); });',
    'const open = (index) => { return Effect.gen(function* () { yield* show(index); }).pipe(Effect.ignore); };',
    'const open = (index) => { const shown = at(index); return Effect.gen(function* () { yield* show(shown); }); };',
    'const program = Effect.gen(function* () { yield* show(0); });',
    "it.effect('shows the first image', () => { return Effect.gen(function* () { yield* show(0); }); });",
  ],
});

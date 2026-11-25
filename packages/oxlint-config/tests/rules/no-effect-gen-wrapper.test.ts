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
  ],
  valid: [
    'const open = Effect.fnUntraced(function* (index) { yield* show(index); });',
    'const open = (index) => { return Effect.gen(function* () { yield* show(index); }).pipe(Effect.ignore); };',
    'const open = (index) => { const shown = at(index); return Effect.gen(function* () { yield* show(shown); }); };',
    'const program = Effect.gen(function* () { yield* show(0); });',
    "it.effect('shows the first image', () => { return Effect.gen(function* () { yield* show(0); }); });",
  ],
});

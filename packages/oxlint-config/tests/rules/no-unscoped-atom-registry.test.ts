import { ruleTester } from '#src/rule-tester.ts';
import { noUnscopedAtomRegistry } from '#src/rules/no-unscoped-atom-registry.ts';

ruleTester.run('studio/no-unscoped-atom-registry', noUnscopedAtomRegistry, {
  invalid: [
    {
      code: 'const provided = program.pipe(Effect.provideService(AtomRegistry.AtomRegistry, AtomRegistry.make()));',
      errors: [
        {
          messageId: 'unscopedRegistry',
        },
      ],
    },
    {
      code: 'const registry = AtomRegistry.make({ defaultIdleTTL: 400 });',
      errors: [
        {
          messageId: 'unscopedRegistry',
        },
      ],
    },
  ],
  valid: ['const provided = Effect.provide(program, AtomRegistry.layer);', 'const registry = AtomRegistry.AtomRegistry;', 'const atom = Atom.make(1);'],
});

import { noEffectGenWrapper } from '#src/app/lint/no-effect-gen-wrapper.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('house/no-effect-gen-wrapper', noEffectGenWrapper, {
  invalid: [
    {
      code: "import { Command } from 'effect/cli'; const status = Command.make('status', { root }, ({ root }) => { return Effect.gen(function* () { yield* show(root); }); });",
      errors: [
        {
          message: "This command handler only wraps `Effect.gen`, so the command opens no span. Write it as `Effect.fn('<name>Command')(function* (input) { … }, …pipeArguments)`, and bind any constants inside the generator.",
        },
      ],
      name: 'a command handler with a block body',
    },
    {
      code: "import { Command } from 'effect/cli'; const status = Command.make('status', { root }).pipe(Command.withHandler(({ root }) => Effect.gen(function* () { yield* show(root); })));",
      errors: [
        {
          messageId: 'commandHandler',
        },
      ],
      name: 'a command handler given after the command is made',
    },
    {
      code: "import { Command } from 'effect/cli'; const status = Command.make('status', {}, () => Effect.gen(function* () { yield* show(); }).pipe(Effect.scoped));",
      errors: [
        {
          messageId: 'commandHandler',
        },
      ],
      name: 'a command handler whose effect is piped',
    },
    {
      code: "import { Effect as Fx } from 'effect'; const members = Fx.fn(function* (group) { const memberships = yield* GroupMemberships; return yield* memberships.members(group.ref); });",
      errors: [
        {
          messageId: 'serviceUseFn',
        },
      ],
      name: 'an aliased import',
    },
    {
      code: 'const members = Effect.fn(function* (group) { const memberships = yield* GroupMemberships; return yield* memberships.members(group.ref); });',
      errors: [
        {
          messageId: 'serviceUseFn',
        },
      ],
    },
    {
      code: 'const members = Effect.fnUntraced(function* (group) { const memberships = yield* GroupMemberships; return yield* memberships.members(group.ref); }, Effect.orDie);',
      errors: [
        {
          messageId: 'serviceUsePiped',
        },
      ],
    },
    {
      code: 'const digest = Effect.fnUntraced(function* (token) { const hasher = yield* Digest.Digest; return yield* hasher.digest(token); });',
      errors: [
        {
          messageId: 'serviceUse',
        },
      ],
    },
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
      code: 'const members = Effect.fn("members")(function* (group) { const memberships = yield* GroupMemberships; return yield* memberships.members(group.ref); });',
      errors: [
        {
          messageId: 'serviceUseFn',
        },
      ],
    },
    {
      code: 'const open = (index) => { return Effect.gen(function* () { yield* show(index); }).pipe(Effect.ignore); };',
      errors: [
        {
          messageId: 'effectGenWrapper',
        },
      ],
      name: 'a piped Effect.gen',
    },
    {
      code: 'const open = (index) => Effect.gen(function* () { yield* show(index); }).pipe(Effect.ignore);',
      errors: [
        {
          messageId: 'effectGenWrapper',
        },
      ],
      name: 'an expression body that pipes Effect.gen',
    },
    {
      code: 'const open = (index) => { const shown = rows[index]; return Effect.gen(function* () { yield* show(shown); }); };',
      errors: [
        {
          messageId: 'effectGenWrapper',
        },
      ],
      name: 'a const binding before Effect.gen',
    },
    {
      code: `function get(ref) { const found = rows.byRef; const label = \`row \${found.name}\`; const check = () => found; return Effect.gen(function* () { return yield* found; }).pipe(Effect.mapError(failure)); }`,
      errors: [
        {
          messageId: 'effectGenWrapper',
        },
      ],
      name: 'const bindings before a piped Effect.gen',
    },
    {
      code: 'const get = (ref) => pipe(Effect.gen(function* () { return yield* load(ref); }), Effect.mapError(failure));',
      errors: [
        {
          messageId: 'effectGenWrapper',
        },
      ],
      name: 'an Effect.gen in a pipe function',
    },
  ],
  valid: [
    {
      code: "import { Command } from 'effect/cli'; const status = Command.make('status', { root }, Effect.fn('statusCommand')(function* ({ root }) { yield* show(root); }));",
      name: 'a command handler written as Effect.fn',
    },
    {
      code: "import { Command } from 'effect/cli'; const status = Command.make('status', { root }, ({ root }) => { return Effect.flatMap(load(root), show); });",
      name: 'a command handler that wraps another effect',
    },
    {
      code: "import { Command } from './command.ts'; const status = Command.make('status', {}, () => Effect.gen(function* () { yield* show(); }));",
      name: 'a make of another module',
    },
    'function get(ref) { const found = findRow(ref); const now = clock(); return Effect.gen(function* () { return yield* found; }).pipe(Effect.mapError(failure)); }',
    'const open = (index) => { const shown = at(index); return Effect.gen(function* () { yield* show(shown); }); };',
    'const worker = new Worker(() => Effect.gen(function* () { return yield* job; }));',
    'const run = Effect.fnUntraced(function* (x) { const steps = yield* STEPS; return yield* steps.run(x); });',
    'const respond = Effect.fnUntraced(function* (input) { const caller = yield* currentCaller; return yield* caller.provide(input); });',
    'const members = Effect.fnUntraced(function* (group) { const memberships = yield* GroupMemberships; return yield* memberships.members(memberships.of(group)); });',
    'const members = Effect.fnUntraced(function* (group) { const memberships = yield* GroupMemberships; yield* memberships.touch(group); return yield* memberships.members(group); });',
    'const members = Effect.fnUntraced(function* (group) { const memberships = yield* load(group); return yield* memberships.members(group); });',
    'const members = Effect.fnUntraced(function* (group) { const memberships = yield* GroupMemberships; return memberships.members(group); });',
    'const members = Effect.fnUntraced(function* (group) { const memberships = yield* GroupMemberships; return yield* members(group); });',

    "const migrate = Effect.fn('migrate')(function* () { yield* run(); }); const program = run(migrate());",
    'const migrate = Effect.fnUntraced(function* () { yield* run(); }); const first = migrate(); const second = migrate();',
    'const migrate = Effect.fnUntraced(function* (index) { yield* run(index); }); const program = migrate(1);',
    'const migrate = Effect.fnUntraced(function* () { yield* run(); }); const program = handle(migrate);',
    'export const migrate = Effect.fnUntraced(function* () { yield* run(); });',
    'const migrate = Effect.gen(function* () { yield* run(); }); const program = run(migrate);',
    'const open = Effect.fnUntraced(function* (index) { yield* show(index); });',
    'const program = Effect.gen(function* () { yield* show(0); });',
    'const open = (index) => { let shown = at(index); return Effect.gen(function* () { yield* show(shown); }); };',
    'const close = (reason) => { return Effect.gen(function* () { yield* stop(reason); }).pipe(Effect.runPromise); };',
    'const open = (index) => { log(index); return Effect.gen(function* () { yield* show(index); }); };',
    'const open = (index) => { return Effect.gen(function* () { yield* show(index); }).map(Effect.ignore); };',
    'const open = (index) => { return run(Effect.gen(function* () { yield* show(index); })).pipe(Effect.ignore); };',
    "it.effect('shows the first image', () => { return Effect.gen(function* () { yield* show(0); }); });",
  ],
});

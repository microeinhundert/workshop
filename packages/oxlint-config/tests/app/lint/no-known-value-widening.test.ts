import { assert, describe, it } from '@effect/vitest';

import { noKnownValueWidening } from '#src/app/lint/no-known-value-widening.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The diagnostic of a known value flowing into a broad type.
 */
const WIDENING = {
  messageId: 'widening',
};

/**
 * The diagnostic of a widening `Record` call.
 */
const RECORD = {
  messageId: 'recordWidening',
};

/**
 * The diagnostic of a `Schema.Literals` call with a widened array.
 */
const LITERALS = {
  messageId: 'literalsWidening',
};

/**
 * Declarations the cases build on: a command type and a command value.
 */
const PRELUDE = 'type Command = () => void; const startCommand = () => {};';

ruleTester.run('house/no-known-value-widening', noKnownValueWidening, {
  invalid: [
    {
      code: 'const value: unknown = {};',
      errors: [WIDENING],
    },
    {
      code: 'const value: object = [];',
      errors: [WIDENING],
    },
    {
      code: 'function create(): unknown { return {}; }',
      errors: [WIDENING],
    },
    {
      code: 'const create = (): object => ({ a: 1 });',
      errors: [WIDENING],
    },
    {
      code: `${PRELUDE} const commands: Record<string, Command> = { start: startCommand };`,
      errors: [WIDENING],
    },
    {
      code: `${PRELUDE} const commands: Record<PropertyKey, Command> = { start: startCommand };`,
      errors: [WIDENING],
    },
    {
      code: `${PRELUDE} const commands: { [key: string]: Command } = { start: startCommand };`,
      errors: [WIDENING],
    },
    {
      code: `${PRELUDE} const commands: { [K in string]: Command } = { start: startCommand };`,
      errors: [WIDENING],
    },
    {
      code: `${PRELUDE} const commands: { start: Command } = { start: startCommand };`,
      errors: [WIDENING],
    },
    {
      code: `${PRELUDE} const commands = { start: startCommand } as Record<string, Command>;`,
      errors: [WIDENING],
    },
    {
      code: `${PRELUDE} class Registry { commands: Record<string, Command> = { start: startCommand }; }`,
      errors: [WIDENING],
    },
    {
      code: `${PRELUDE} function create(): Record<string, Command> { return { start: startCommand }; }`,
      errors: [WIDENING],
    },
    {
      code: `${PRELUDE} const source = { start: startCommand }; const commands: Record<string, Command> = source;`,
      errors: [WIDENING],
      name: 'a stable const',
    },
    {
      code: `import { Record } from 'effect'; const TABLE = { png: 1 } as const; Record.get<string, number>(TABLE, key);`,
      errors: [RECORD],
    },
    {
      code: `import { Record as R } from 'effect'; const TABLE = { png: 1 } as const; R.has<string, number>(TABLE, key);`,
      errors: [RECORD],
      name: 'under an alias',
    },
    {
      code: `import { Record } from 'effect'; Record.get<string, number>({ png: 1 }, key);`,
      errors: [RECORD],
      name: 'an inline table',
    },
    {
      code: `import { Schema, Struct } from 'effect'; const Id = Schema.Literals(Struct.keys(TABLE));`,
      errors: [LITERALS],
    },
    {
      code: `import { Schema } from 'effect'; const NAMES = ['a', 'b']; const Id = Schema.Literals(NAMES);`,
      errors: [LITERALS],
    },
  ],
  valid: [
    `${PRELUDE} const commands: Record<string, Command> = {};`,
    `${PRELUDE} class Registry { commands: Record<string, Command> = {}; }`,
    `${PRELUDE} function create(): Record<string, Command> { return {}; }`,
    `${PRELUDE} const commands = {} as Record<string, Command>;`,
    `${PRELUDE} const commands = { start: startCommand };`,
    `${PRELUDE} const commands = { start: startCommand } as const;`,
    `${PRELUDE} const commands = { start: startCommand } satisfies Record<string, Command>;`,
    `${PRELUDE} interface Commands { readonly start: Command } const commands: Commands = { start: startCommand };`,
    `${PRELUDE} type Diet = 'vegan' | 'omnivore'; const labels: Record<Diet, string> = { vegan: 'V', omnivore: 'O' };`,
    `${PRELUDE} const labels: { readonly [Name in 'a' | 'b']: number } = { a: 1, b: 2 };`,
    `${PRELUDE} declare function make(): Record<string, Command>; const commands: Record<string, Command> = make();`,
    'declare const input: unknown; const value: unknown = input;',
    `import { Record } from 'effect'; declare const names: { readonly [key: string]: number }; Record.get<string, number>(names, key);`,
    `import { Record } from 'effect'; const TABLE = { png: 1 } as const; Record.get<'png', number>(TABLE, key);`,
    `import { Record } from 'effect'; const TABLE = { png: 1 }; Record.map<string, number, string>(TABLE, (value) => String(value));`,
    `import { Record } from 'effect'; const TABLE = Record.fromEntries(entries); Record.get<string, number>(TABLE, key);`,
    `const Record = { get: <K, V>(table: object, key: K): V => table[key] }; const TABLE = { png: 1 }; Record.get<string, number>(TABLE, key);`,
    `import { LookupTable } from '@microeinhundert/effect-kit'; const TONES = LookupTable.make<'png', number>({ png: 1 });`,
    "import { Schema } from 'effect'; const Id = Schema.Literals(['a', 'b']);",
    "import { Schema } from 'effect'; const Id = Schema.Literals(Failure.discriminants);",
    'const Schema = { Literals: (names) => names }; const Id = Schema.Literals(Struct.keys(TABLE));',
  ],
});

describe('house/no-known-value-widening message', () => {
  it('names the fallback for a package effect-kit depends on', () => {
    const message = messageOf(noKnownValueWidening, 'recordWidening');

    assert.include(message, 'A package that `@microeinhundert/effect-kit` itself depends on');
    assert.include(message, '`WIDENED_LOOKUP_EXEMPTIONS`');
  });
});

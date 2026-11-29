import { noKnownValueWidening } from '#src/app/lint/no-known-value-widening.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'widening',
};

/**
 * The diagnostic a widening Record call reports.
 */
const RECORD_ERROR = {
  messageId: 'recordWidening',
};

/**
 * The diagnostic a `Schema.Literals` call with a widened array reports.
 */
const LITERALS_ERROR = {
  messageId: 'literalsWidening',
};

/**
 * Declarations the cases build on: a command type and a command value.
 */
const PRELUDE = 'type Command = () => void; const startCommand = () => {};';

ruleTester.run('studio/no-known-value-widening', noKnownValueWidening, {
  invalid: [
    {
      code: 'const value: unknown = {};',
      errors: [ERROR],
    },
    {
      code: 'const { value }: Record<string, unknown> = { value: 1 };',
      errors: [ERROR],
      name: 'an object pattern',
    },
    {
      code: 'const [first]: unknown = [1];',
      errors: [ERROR],
      name: 'an array pattern',
    },
    {
      code: 'function open(options: unknown = { index: 0 }) { return options; }',
      errors: [ERROR],
      name: 'a default parameter',
    },
    {
      code: 'const open = ({ index }: object = { index: 0 }) => { return index; };',
      errors: [ERROR],
      name: 'a default of a destructured parameter',
    },
    {
      code: 'const value: object = {};',
      errors: [ERROR],
    },
    {
      code: 'let value: unknown; value = {};',
      errors: [ERROR],
    },
    {
      code: 'function create(): unknown { return {}; }',
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} const commands: Record<string, Command> = { start: startCommand };`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} const commands: { [key: string]: Command } = { start: startCommand };`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} const commands: { [K in string]: Command } = { start: startCommand };`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} const commands: { start: Command } = { start: startCommand };`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} const commands = { start: startCommand } as Record<string, Command>;`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} const commands = ({ start: startCommand } as Record<string, Command>) as object;`,
      errors: 1,
    },
    {
      code: `${PRELUDE} class Registry { commands: Record<string, Command> = { start: startCommand }; }`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} let commands: Record<string, Command>; commands = { start: startCommand };`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} function create(): Record<string, Command> { return { start: startCommand }; }`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} function create(): { start: Command } { return { start: startCommand }; }`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} const source = { start: startCommand }; const commands: Record<string, Command> = source;`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} type Open = Record<string, Command>; const source = { start: startCommand }; const commands: Open = source;`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} type Open = { [key: string]: Command }; const source = { start: startCommand }; const commands: Open = source;`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} type Open = { [key in string]: Command }; const source = { start: startCommand }; const commands: Open = source;`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} type Open = Readonly<Record<string, Command>>; const source = { start: startCommand }; const commands: Open = source;`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} function outer() { type Open = Record<string, Command>; const commands: Open = { start: startCommand }; }`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} type Index<T> = Record<string, T>; const commands: Index<Command> = { start: startCommand };`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} type Identity<T> = T; const commands: Identity<Record<string, Command>> = { start: startCommand };`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} type Index<T> = Record<string, T>; type CommandsByName = Index<Command>; const commands: CommandsByName = { start: startCommand };`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} type Index<T = Command> = Record<string, T>; const commands: Index = { start: startCommand };`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} type Key = string; const commands: Record<Key, Command> = { start: startCommand };`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} const commands: Record<PropertyKey, Command> = { start: startCommand };`,
      errors: [ERROR],
    },
    {
      code: `${PRELUDE} const commands: Record<string | 'start', Command> = { start: startCommand };`,
      errors: [ERROR],
    },
    {
      code: 'const value: unknown = 1;',
      errors: [ERROR],
    },
    {
      code: 'const value: object = [];',
      errors: [ERROR],
    },
    {
      code: "function isString(value: unknown): value is string { return true; } isString('known');",
      errors: [ERROR],
    },
    {
      code: "function isString(value: unknown): value is string { return true; } const known = 'known'; isString(known);",
      errors: [ERROR],
    },
    {
      code: "function isString(value: string | unknown): value is string { return true; } isString('known');",
      errors: [ERROR],
    },
    {
      code: 'function isString(value: unknown): value is string { return true; } function check(known: string): boolean { return isString(known); }',
      errors: [ERROR],
    },
    {
      code: 'const isString = (value: unknown): value is string => true; const known: string = getValue(); isString(known);',
      errors: [ERROR],
    },
    {
      code: "type User = { readonly id: string }; function isUser(value: unknown): value is User { return true; } function parse(): User { return { id: 'known' }; } const user = parse(); isUser(user);",
      errors: [ERROR],
    },
    {
      code: `import { Record } from 'effect'; const TABLE = { png: 1 } satisfies { readonly [Key in 'png']: number }; Record.get<string, number>(TABLE, key);`,
      errors: [RECORD_ERROR],
      name: 'explicit type arguments on Record.get of a known table',
    },
    {
      code: `import { Record as R } from 'effect'; const TABLE = { png: 1 } as const; R.has<string, number>(TABLE, key);`,
      errors: [RECORD_ERROR],
      name: 'explicit type arguments on Record.has under an alias',
    },
    {
      code: `import { Record } from 'effect'; Record.get<string, number>({ png: 1 }, key);`,
      errors: [RECORD_ERROR],
      name: 'explicit type arguments on an inline table',
    },
    {
      code: `import { Record } from 'effect'; const TABLE = { png: 1 }; const a = Record.get(TABLE as { readonly [key: string]: number }, key);`,
      errors: [ERROR],
      name: 'a known table asserted as a dictionary at the call',
    },
    {
      code: "import { Schema, Struct } from 'effect'; const Id = Schema.Literals(Struct.keys(TABLE));",
      errors: [LITERALS_ERROR],
      name: 'a call result passed to Schema.Literals',
    },
    {
      code: "import { Schema } from 'effect'; const NAMES = ['a', 'b']; const Id = Schema.Literals(NAMES);",
      errors: [LITERALS_ERROR],
      name: 'a name passed to Schema.Literals',
    },
  ],
  valid: [
    "import { Schema } from 'effect'; const Id = Schema.Literals(['a', 'b']);",
    "import { Schema } from 'effect'; const Id = Schema.Literals(Failure.discriminants);",
    "import { Schema } from 'effect'; const Id = Schema.Literals(Other.literals);",
    'const Schema = { Literals: (names) => names }; const Id = Schema.Literals(Struct.keys(TABLE));',
    `import { Record } from 'effect'; const TABLE = { png: 1 } satisfies { readonly [Key in 'png']: number }; const a = isKey(key) ? Record.get(TABLE, key) : undefined;`,
    `import { LookupTable } from '@studio/effect-kit'; const TONES = LookupTable.make<'png', number>({ png: 1 });`,
    `import { Record } from 'effect'; declare const names: { readonly [key: string]: number }; Record.get<string, number>(names, key);`,
    `import { Record } from 'effect'; declare const input: Parameters<typeof Record.get>[0]; Record.get<string, number>(input, key);`,
    `import { Record } from 'effect'; const TABLE = Record.fromEntries(entries); Record.get<string, number>(TABLE, key);`,
    `const Record = { get: <K, V>(table: object, key: K): V => table[key] }; const TABLE = { png: 1 }; Record.get<string, number>(TABLE, key);`,
    `${PRELUDE} const commands: Record<string, Command> = {};`,
    `${PRELUDE} type Index<T> = Record<string, T>; const commands: Index<Command> = {};`,
    `${PRELUDE} class Registry { commands: Record<string, Command> = {}; }`,
    `${PRELUDE} class Registry { accessor commands: Record<string, Command> = {}; }`,
    `${PRELUDE} let commands: Record<string, Command>; commands = {};`,
    `${PRELUDE} function create(): Record<string, Command> { return {}; }`,
    `${PRELUDE} const create = (): Record<string, Command> => ({});`,
    `${PRELUDE} const commands = {} as Record<string, Command>;`,
    `${PRELUDE} const commands = <Record<string, Command>>{};`,
    `${PRELUDE} const commands = { start: startCommand };`,
    `${PRELUDE} const commands = { start: startCommand } as const;`,
    `${PRELUDE} const commands = { start: startCommand } satisfies Record<string, Command>;`,
    `${PRELUDE} type Commands = Record<string, Command>; const commands = { start: startCommand } as const satisfies Commands;`,
    `${PRELUDE} interface Commands { readonly start: Command } const commands: Commands = { start: startCommand };`,
    `${PRELUDE} type Commands = { readonly start: Command }; const commands: Commands = { start: startCommand };`,
    `${PRELUDE} type PermissionLevels = { readonly [Level in Permission]: number }; const levels: PermissionLevels = { admin: 1 };`,
    `${PRELUDE} function create() { return { start: startCommand }; }`,
    `${PRELUDE} interface Commands { readonly start: Command } function create(): Commands { return { start: startCommand }; }`,
    `${PRELUDE} declare function make(): Record<string, Command>; const commands: Record<string, Command> = make();`,
    `${PRELUDE} import { Commands } from './types'; const commands: Commands = { start: startCommand };`,
    `${PRELUDE} type Diet = 'vegan' | 'omnivore'; const labels: Record<Diet, string> = { vegan: 'V', omnivore: 'O' };`,
    `${PRELUDE} type Diet = 'vegan' | 'omnivore'; const labels: { readonly [Name in Diet]: string } = { vegan: 'V', omnivore: 'O' };`,
    `${PRELUDE} type Diet = 'vegan' | 'omnivore'; type Labels = Record<Diet, string>; const labels: Labels = { vegan: 'V', omnivore: 'O' };`,
    `${PRELUDE} type Diet = 'vegan' | 'omnivore'; const labels: Readonly<Record<Diet, string>> = { vegan: 'V', omnivore: 'O' };`,
    `${PRELUDE} const labels: Record<'a' | 'b', number> = { a: 1, b: 2 };`,
    `${PRELUDE} type Index<Key extends PropertyKey, Value> = Record<Key, Value>; const commands: Index<'start', Command> = { start: startCommand };`,
    'function isString(value: unknown): value is string { return true; } declare const input: unknown; isString(input);',
    'function isString(value: string | unknown): value is string { return true; } declare const input: string | unknown; isString(input);',
    'function isString(value: unknown): value is string { return true; } declare function readInput(): unknown; isString(readInput());',
  ],
});

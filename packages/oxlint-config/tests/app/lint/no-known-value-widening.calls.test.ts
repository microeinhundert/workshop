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

ruleTester.run('house/no-known-value-widening (calls)', noKnownValueWidening, {
  invalid: [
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
      code: `import { Record } from 'effect'; const TABLE = { png: 1 } as const; Record.modify<string, number, number>(TABLE, key, (value) => value + 1);`,
      errors: [RECORD_ERROR],
      name: 'explicit type arguments on Record.modify of a known table',
    },
    {
      code: `import { Record } from 'effect'; const TABLE = { png: 1 } as const; Record.get<string, number>(TABLE, key);`,
      errors: [
        {
          message:
            'The explicit type arguments of `Record.get` widen a table of known keys to a dictionary. Make the table a `LookupTable` (`LookupTable.make({ … })`) and read it with `table.lookup(key)` from `@microeinhundert/effect-kit` instead of widening it. Inside @microeinhundert/oxlint-config, which cannot import `LookupTable`, see `LOOKUP_TABLE_EXEMPTIONS` in its vite.config.ts: type the table by annotation (`const TABLE: { readonly [Key in Name]: Value } = { … }`) and list the file in `WIDENED_LOOKUP_EXEMPTIONS`.',
        },
      ],
      name: 'the message names the form that passes inside @microeinhundert/oxlint-config',
    },
    {
      code: `import { Record } from 'effect'; const TABLE = { png: 1 } as const; Record.get<string, number>(key)(TABLE);`,
      errors: [RECORD_ERROR],
      name: 'explicit type arguments on a data-last Record.get of a known table',
    },
    {
      code: `import { pipe, Record } from 'effect'; const TABLE = { png: 1 } as const; pipe(TABLE, Record.get<string, number>(key));`,
      errors: [RECORD_ERROR],
      name: 'explicit type arguments on Record.get piped a known table',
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
    `import { Record } from 'effect'; declare const names: { readonly [key: string]: number }; Record.get<string, number>(key)(names);`,
    `import { pipe, Record } from 'effect'; declare const names: { readonly [key: string]: number }; pipe(names, Record.get<string, number>(key));`,
    `import { Record } from 'effect'; const TABLE = { png: 1 } as const; Record.get<'png', number>(key)(TABLE);`,
    "import { Schema } from 'effect'; const Id = Schema.Literals(['a', 'b']);",
    "import { Schema } from 'effect'; const Id = Schema.Literals(Failure.discriminants);",
    "import { Schema } from 'effect'; const Id = Schema.Literals(Other.literals);",
    'const Schema = { Literals: (names) => names }; const Id = Schema.Literals(Struct.keys(TABLE));',
    `import { Record } from 'effect'; const TABLE = { png: 1 } satisfies { readonly [Key in 'png']: number }; const a = isKey(key) ? Record.get(TABLE, key) : undefined;`,
    `import { LookupTable } from '@microeinhundert/effect-kit'; const TONES = LookupTable.make<'png', number>({ png: 1 });`,
    `import { Record } from 'effect'; declare const names: { readonly [key: string]: number }; Record.get<string, number>(names, key);`,
    `import { Record } from 'effect'; const TABLE = { png: 1 }; Record.map<'png', number, string>(TABLE, (value) => String(value));`,
    `import { Record } from 'effect'; const TABLE = { png: 1 }; Record.map<string, number, string>(TABLE, (value) => String(value));`,
    `import { Record } from 'effect'; const TABLE = { png: 1 } satisfies { readonly [Key in 'png']: number }; Record.get<'png', number>(TABLE, key);`,
    `import { Record } from 'effect'; declare const input: Parameters<typeof Record.get>[0]; Record.get<string, number>(input, key);`,
    `import { Record } from 'effect'; const TABLE = Record.fromEntries(entries); Record.get<string, number>(TABLE, key);`,
    `const Record = { get: <K, V>(table: object, key: K): V => table[key] }; const TABLE = { png: 1 }; Record.get<string, number>(TABLE, key);`,
  ],
});

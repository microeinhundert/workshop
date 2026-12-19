import { assert, describe, it } from '@effect/vitest';

import { preferLookupTable } from '#src/app/lint/prefer-lookup-table.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'lookupTable',
};

/**
 * The diagnostic of a module-scope array searched by a key.
 */
const ARRAY_ERROR = {
  messageId: 'arrayLookupTable',
};

/**
 * The diagnostic of an assertion on the entries of `LookupTable.make`.
 */
const MAKE_ERROR = {
  messageId: 'makeTypeArguments',
};

/**
 * The diagnostic of `as const` on the entries of `LookupTable.make`.
 */
const AS_CONST_ERROR = {
  messageId: 'makeAsConst',
};

/**
 * The diagnostic of entries of `LookupTable.make` that are not an object literal.
 */
const INLINE_ERROR = {
  messageId: 'makeInline',
};

ruleTester.run('house/prefer-lookup-table', preferLookupTable, {
  invalid: [
    {
      code: "export const LABELS: { readonly [Key in Scene]: string } = { a: 'A', b: 'B' };",
      errors: [ERROR],
      name: 'an exported table annotated with a mapped type, never read in its own file',
    },
    {
      code: "export const LABELS = { a: 'A', b: 'B' } satisfies { readonly [key: string]: string };",
      errors: [ERROR],
      name: 'an exported table checked with an index signature',
    },
    {
      code: "import { Record } from 'effect'; const REASONS = { a: 'A', b: 'B' }; const all = Record.toEntries(REASONS);",
      errors: [ERROR],
      name: 'a table iterated with Record.toEntries',
    },
    {
      code: "import { Record } from 'effect'; const REASONS = { a: 'A' }; const all = pipe(REASONS, Record.keys);",
      errors: [ERROR],
      name: 'a table listed as a pipe step',
    },
    {
      code: "const REASONS = { a: 'A' }; const all = Object.values(REASONS);",
      errors: [ERROR],
      name: 'a table listed with Object.values',
    },
    {
      code: "import { Array } from 'effect'; const PRESETS = [{ scene: 'a', label: 'A' }]; const find = (scene) => Array.findFirst(PRESETS, (entry) => entry.scene === scene);",
      errors: [ARRAY_ERROR],
      name: 'an array constant searched by a key, data-first',
    },
    {
      code: "import { Array, pipe } from 'effect'; export const PRESETS = [{ scene: 'a' }] as const; const find = (scene) => pipe(PRESETS, Array.findFirst((entry) => { return scene === entry.scene; }));",
      errors: [ARRAY_ERROR],
      name: 'an exported array constant searched by a key, as a pipe step',
    },
    {
      code: 'const TONES = { error: 1 }; const read = (key) => TONES[key];',
      errors: [ERROR],
      name: 'a computed read by a variable key',
    },
    {
      code: 'const TONES = { error: 1 } as const; const read = (key) => TONES[String(key)];',
      errors: [ERROR],
      name: 'an as const table read by a computed call key',
    },
    {
      code: "const TONES = { error: 1 } satisfies { readonly [Key in 'error']: number }; const read = (key) => TONES[key];",
      errors: [ERROR],
      name: 'a satisfies table',
    },
    {
      code: "import { Record } from 'effect'; const TONES = { error: 1 }; const read = (key) => Record.get(TONES, key);",
      errors: [ERROR],
      name: 'passed to Record.get',
    },
    {
      code: "import { Record as R } from 'effect'; const TONES = { error: 1 }; const read = (key) => R.has(TONES, key);",
      errors: [ERROR],
      name: 'passed to Record.has under an alias',
    },
    {
      code: 'const TONES = { error: 1 }; const read = (key) => Object.hasOwn(TONES, key);',
      errors: [ERROR],
      name: 'passed to Object.hasOwn',
    },
    {
      code: 'const TONES = { error: 1 }; const read = (key) => key in TONES;',
      errors: [ERROR],
      name: 'tested with in',
    },
    {
      code: "import { Record, pipe } from 'effect'; const TONES = { error: 1 }; const read = (key) => pipe(TONES, Record.get(key));",
      errors: [ERROR],
      name: 'piped to Record.get',
    },
    {
      code: "import { Record } from 'effect'; const TONES = { error: 1 }; const read = (key) => Record.get(key)(TONES);",
      errors: [ERROR],
      name: 'passed to the function Record.get(key) returns',
    },
    {
      code: "import { Struct, pipe } from 'effect'; const TONES = { error: 1 }; const read = (key) => pipe(TONES, Struct.get(key));",
      errors: [ERROR],
      name: 'piped to Struct.get',
    },
    {
      code: "import { Predicate } from 'effect'; const TONES = { error: 1 }; const read = (key) => Predicate.hasProperty(TONES, key);",
      errors: [ERROR],
      name: 'passed to Predicate.hasProperty',
    },
    {
      code: 'const TONES = { error: 1 }; const read = (key) => { const { [key]: tone } = TONES; return tone; };',
      errors: [ERROR],
      name: 'destructured by a computed key',
    },
    {
      code: "import { LookupTable } from '@microeinhundert/effect-kit'; const TONES = LookupTable.make({ error: 1 } satisfies { readonly [Key in 'error']: number });",
      errors: [MAKE_ERROR],
      name: 'a satisfies on the entries of LookupTable.make',
    },
    {
      code: "import { LookupTable as Table } from '@microeinhundert/effect-kit'; const TONES = Table.make({ error: 1 } as { readonly error: number });",
      errors: [MAKE_ERROR],
      name: 'an as on the entries of LookupTable.make under an alias',
    },
    {
      code: "import { LookupTable } from '@microeinhundert/effect-kit'; const ENTRIES = { error: 1 } satisfies { readonly error: number }; const TONES = LookupTable.make(ENTRIES);",
      errors: [MAKE_ERROR],
      name: 'a satisfies on a const passed to LookupTable.make',
    },
    {
      code: "import { LookupTable } from '@microeinhundert/effect-kit'; const ENTRIES = { error: 1 } as { readonly error: number }; const TONES = LookupTable.make(ENTRIES);",
      errors: [MAKE_ERROR],
      name: 'an as on a const passed to LookupTable.make',
    },
    {
      code: "import { LookupTable } from '@microeinhundert/effect-kit'; const TONES = LookupTable.make({ error: 1 } as const);",
      errors: [AS_CONST_ERROR],
      name: 'as const on the entries of LookupTable.make',
    },
    {
      code: "import { LookupTable } from '@microeinhundert/effect-kit'; const ENTRIES = { error: 1 } as const; const TONES = LookupTable.make(ENTRIES);",
      errors: [AS_CONST_ERROR],
      name: 'as const on a const passed to LookupTable.make',
    },
    {
      code: "import { LookupTable } from '@microeinhundert/effect-kit'; const ENTRIES = { error: 1 }; const TONES = LookupTable.make(ENTRIES);",
      errors: [INLINE_ERROR],
      name: 'a const that is not passed inline to LookupTable.make',
    },
    {
      code: "import { LookupTable } from '@microeinhundert/effect-kit'; const TONES = LookupTable.make(build());",
      errors: [INLINE_ERROR],
      name: 'a call result passed to LookupTable.make',
    },
  ],
  valid: [
    "export const labels: { readonly [Key in Scene]: string } = { a: 'A', b: 'B' };",
    "export const SETTINGS = { a: 'A', b: 'B' } satisfies Settings;",
    "const OPTIONS = { a: 'A' }; const all = Record.toEntries(other);",
    "import { Array } from 'effect'; const PRESETS = [{ scene: 'a' }]; const find = (rows) => Array.findFirst(rows, (entry) => entry.scene === 'a');",
    "import { Array } from 'effect'; const find = (scene) => { const rows = [{ scene: 'a' }]; return Array.findFirst(rows, (entry) => entry.scene === scene); };",
    "import { Array } from 'effect'; const PRESETS = [{ scene: 'a' }]; const find = () => Array.findFirst(PRESETS, (entry) => entry.scene === 'a');",
    "import { Array } from 'effect'; const PRESETS = [{ scene: 'a' }]; const find = (limit) => Array.findFirst(PRESETS, (entry) => entry.size > limit);",
    'const SEEN = {}; const mark = (key) => { SEEN[key] = true; };',
    'const COUNTS = { error: 0 }; const bump = (key) => { COUNTS[key] += 1; COUNTS[key]++; delete COUNTS[key]; };',
    "const TONES = { error: 1 }; const has = () => 'error' in TONES;",
    "const TONES = { error: 1 }; const read = () => { const { error: tone } = TONES; const { ['error']: other } = TONES; return [tone, other]; };",
    "import { Record, pipe } from 'effect'; const TONES = { error: 1 }; const read = (key) => pipe(other, Record.get(key)) ?? TONES.error;",
    "import { LookupTable } from '@microeinhundert/effect-kit'; const ENTRIES = { error: 1 } satisfies { readonly error: number }; const OTHER = other(ENTRIES);",
    "import { LookupTable } from '@microeinhundert/effect-kit'; const TONES = LookupTable.make<'error', number>({ error: 1 });",
    'const TONES = LookupTable.make({ error: 1 } satisfies { readonly error: number });',
    "import { LookupTable } from '@microeinhundert/effect-kit'; const TONES = LookupTable.make({ error: 1 });",
    'const CONFIG = { retries: 3 }; const read = () => CONFIG.retries;',
    "const CONFIG = { retries: 3 }; const read = () => CONFIG['retries'];",
    'const CONFIG = { retries: 3 }; const copy = { ...CONFIG };',
    'let tones = { error: 1 }; const read = (key) => tones[key];',
    'const TONES = makeTable(); const read = (key) => TONES[key];',
    "import { LookupTable } from '@microeinhundert/effect-kit'; const TONES = LookupTable.make({ error: 1 }); const read = (key) => TONES.lookup(key);",
    'const TONES = { error: 1 }; const read = (key) => Record.get(other, key) ?? TONES.error;',
    'const TONES = { error: 1 }; const read = (key) => Object.hasOwn(other, key) && TONES.error;',
  ],
});

describe('house/prefer-lookup-table message', () => {
  it('names the alternative below effect-kit', () => {
    assert.include(messageOf(preferLookupTable, 'lookupTable'), 'A package that `@microeinhundert/effect-kit` itself depends on (this lint configuration, the workspaces package) cannot import `LookupTable`');
  });

  it('names the exemption list', () => {
    assert.include(messageOf(preferLookupTable, 'lookupTable'), '`LOOKUP_TABLE_EXEMPTIONS`');
  });
});

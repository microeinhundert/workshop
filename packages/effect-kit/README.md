# @studio/effect-kit

Primitives the Studio builds from Effect's own parts where Effect has no single one. Each is a module the package's entry names, imported like an Effect module:

```ts
import { LookupTable } from '@studio/effect-kit';
```

The package has no runtime dependency but `effect`, runs in the Worker and in Node.js, and is tagged `config` in Turborepo's boundaries so that every package but `@studio/oxlint-config` can depend on it: the lint configuration lints this package, so it stays below it and keeps its own tables as `satisfies` tables.

## LookupTable

A static table read by a key that is not a literal. `Record.get` infers its key type from the record, so an exact-key table (`as const`, `satisfies`) rejects a `string` key, and a table annotated as a dictionary loses its keys and the value type of each key. `LookupTable` keeps both and reads by any string.

```ts
const Tone = LookupTable.make({ error: 'red', info: 'blue' });

LookupTable.get(Tone, 'info'); // 'blue', total for a key of the table
LookupTable.lookup(Tone, input); // Option of the value, for any string
LookupTable.isKey(Tone)(input); // a refinement of the string to the table's keys (Schema.is)
Tone.keys; // Schema.Literals of the keys, for boundaries
```

- `make(entries)` freezes the entries and keeps the exact keys and the value type of each key; no type argument is written at any call site. The table is pipeable.
- `get` and `lookup` are data-first and data-last (`pipe(Tone, LookupTable.lookup(input))`).
- `isKey(table)` is `Schema.is(table.keys)`, and `lookup` narrows through it before it reads the entries.

`studio/prefer-lookup-table` reports a `const` object literal that is read by a computed key, passed to `Record.get`, `Record.has` or `Object.hasOwn`, or tested with `in`; an object read only by property name stays a plain object.

## Adding a module

1. Write it in `src/shared/lib/<module>.ts`, exporting a single namespace-like value named like the module.
2. Name it once in `src/app/effect-kit.ts`, the package's entry, which the `exports` map points `.` at.
3. Test it in `tests/shared/lib/<module>.test.ts`; the package keeps 90% of its lines and branches (`npm run test:coverage`).

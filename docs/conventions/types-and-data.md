# Types and data

## Schemas at the boundary

- Boundary schemas decode into and encode from domain shapes: a tool input, RPC payload, HTTP body or stored record is decoded by its `Schema` straight into the value the use case takes, and a domain value is encoded straight through its view or record schema. Defaults (`Schema.withDecodingDefaultKey`), subsets (`mapFields(Struct.pick/omit)`) and extensions (`mapFields(Struct.assign)`) live in the schema; no hand-written mapping functions and no interfaces or types that restate a schema. A view keeps the domain's layout (a nested value stays nested), and an absent optional is an absent key, never `null`, unless a foreign contract the value mirrors states something with `null` (a project names such exceptions in its own conventions).
- Untrusted input is parsed into owned types at the boundary where it enters the system. A number in text is read by a schema that checks the text first (`house/no-unchecked-number-text`), and a number among other text is a `Schema.Finite` or `Schema.Int` part of a `Schema.TemplateLiteralParser`, never a `Schema.String` part turned into a number after it.
  - A count, a process id, a time or a record written in digits is read with `DigitsNumberSchema` of `@microeinhundert/effect-kit`.
  - `Number.parse` reads `0x1`, `1e3` and `1.` as `Number()` does, so it is only for text that a pattern has matched as a number already: the group of a regular expression, or a test just before it. No rule sees that, since the match is mostly in another expression, so a review checks every `Number.parse` for it; a test's helper that reads what its own program printed may use it too.

## Types without a schema

- `noPropertyAccessFromIndexSignature` stays off: it would force bracket access on index-signature types such as JSON Schema documents and route params without adding safety.
- A type-level test of an empty object and an open dictionary have one lint-clean form each (checked against `ban-types`, `no-empty-object-type`, `consistent-type-definitions`, `readonly-types` and `no-unsafe-dictionary-type`). `{} extends Held` is reported by `ban-types` and `no-empty-object-type`; write `{ readonly [Key in never]: never } extends Held` for "every member of `Held` is optional" and `keyof Held extends never` for "`Held` has no members". An open dictionary is the alias `type Name = { readonly [Key in string]: V }` with a concrete `V` (not `unknown`, which `no-unsafe-dictionary-type` rejects); `type Name = { readonly [key: string]: V }` fails `consistent-type-definitions`, and an `interface` with an index signature fails `dictionary-type-alias`.

## New values and changing state

- Derive new values with spread syntax, Effect's `Array`, `Record` and `Struct` modules (`Struct.omit` instead of `delete`), or the ECMAScript copying methods (`toSorted`, `toSpliced`, `with`). Copy an array with `Array.copy` of Effect or `[...items]` and a typed array (`Uint8Array`, …) with `data.slice()`: `unicorn/prefer-spread` is off, since its fixer rewrote `data.slice()` of a typed array into `[...data]`, a `number[]` (#1418). Where a dependency's signature demands a mutable array, type the value `Types.Mutable<readonly T[]>` at that boundary.
- State that must change over time lives in an explicit Effect container whose module functions perform the update: `Ref` or `SubscriptionRef` in effectful code, `MutableRef`, `MutableHashMap` or `MutableList` in synchronous callbacks. A class that replaces its snapshot holds it in a `readonly` `MutableRef` field, or returns a new instance.
- Component state is no exception: an Effect UI component's state is its Model, and its `update` returns a new Model for each message instead of changing the old one.

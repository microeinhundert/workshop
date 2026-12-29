# Types and data

## Schemas at the boundary

- Boundary schemas decode into and encode from domain shapes. Defaults (`Schema.withDecodingDefaultKey`), subsets (`mapFields(Struct.pick/omit)`) and extensions (`mapFields(Struct.assign)`) live in the schema; no hand-written mapping functions and no types that restate a schema. A view keeps the domain's layout, and an absent optional is an absent key, never `null`, unless a foreign contract the value mirrors states something with `null`.
- Untrusted input is parsed into owned types where it enters the system. A number in text is read by a schema that checks the text first (`house/no-unchecked-number-text`), and a number among other text is a `Schema.Finite` or `Schema.Int` part of a `Schema.TemplateLiteralParser`.
  - A count, a process id, a time or a record written in digits is read with `DigitsNumberSchema` of `@microeinhundert/effect-kit`.
  - `Number.parse` reads `0x1`, `1e3` and `1.` as `Number()` does, so it is only for text a pattern has just matched as a number. No rule sees that: a review checks every `Number.parse` for it.
- What a person writes by hand says what it is: every key of a configuration's schema and every option of a tool carries a `description` annotation, and every command and flag its `withDescription`. An editor and `--help` show it, and a docs site's reference is generated from it, so this is where such documentation is written.

## Types without a schema

- `noPropertyAccessFromIndexSignature` stays off: it would force bracket access on index-signature types without adding safety.
- A type-level test of an empty object and an open dictionary have one lint-clean form each: `{ readonly [Key in never]: never } extends Held` for "every member of `Held` is optional", `keyof Held extends never` for "`Held` has no members", and the alias `type Name = { readonly [Key in string]: V }` with a concrete `V` for a dictionary.

## New values and changing state

- Copy a typed array (`Uint8Array`, …) with `data.slice()`, never with a spread, which makes a `number[]` of it. Where a dependency's signature demands a mutable array, type the value `Types.Mutable<readonly T[]>` at that boundary.
- State that must change over time lives in an explicit Effect container: `Ref` or `SubscriptionRef` in effectful code, `MutableRef`, `MutableHashMap` or `MutableList` in synchronous callbacks. A class that replaces its snapshot holds it in a `readonly` `MutableRef` field, or returns a new instance.
- An Effect UI component's state is its Model, and its `update` returns a new Model for each message.

# Schema: what the guides leave out

Read or probed on effect 4.2.2. The basics are in `node_modules/effect/ai-docs/src/01_effect/02_schema/` and the JSDoc of `node_modules/effect/dist/Schema.d.ts`.

## Shapes at a boundary

- A value decodes straight into the shape the use case takes and encodes straight from the domain value, through views made with `mapFields(Struct.pick(…))` and its like. Encoding a struct drops keys the schema does not declare and writes the rest in field order.
- Own boundaries share one camelCase name per field ([Naming](../../../../docs/conventions/naming.md#data-fields)). `Schema.encodeKeys` renames keys only at a foreign seam, in the adapter. Its result has no `.fields` (read `.to.fields`), so all renames of one schema go in one mapping, applied last.
- **Absent stays absent**: own schemas use `Schema.optionalKey`. `Schema.toCodecJson` writes a `Schema.optional` key that holds `undefined` as `null`.
- **A value that can be cleared** is an `Option` stored as `Schema.OptionFromOptionalKey(X).pipe(Schema.withConstructorDefault(Effect.succeedNone))`, which omits the key for `None`.
- **A foreign value that may be absent or `null`** is `Schema.OptionFromOptionalNullOr(X)` with the same constructor default, so `null` stops at the adapter and a fake can leave the key out.
- **A constant a foreign wire needs** is `Schema.Literal(x)` with a constructor default; one it omits is `Schema.tagDefaultOmit(x)`.
- **A decoding default** (`withDecodingDefaultKey`) is an `Encoded` value; encode a domain default once at module scope. `withDecodingDefaultTypeKey` takes the decoded type but drops the field's transformation, so it fits only a schema whose two sides agree.
- **A value that inputs extend** is a `Schema.Struct`, not a `Schema.Class`: a struct is structural, so the extended value is the original too, while a class wants an instance and refuses a plain object.
- **Each kind of id is its own brand**, so that ids of two kinds cannot be swapped. `brand` adds the type alone; the checks before it validate.

## Text that holds a number, JSON or a form

- `NumberFromString` and `FiniteFromString` read as `Number(text)` does: blank is 0 and `0x10` is 16. Check the text first (`Schema.isStringFinite`, `Schema.isPattern`), or use `DigitsNumberSchema` of effect-kit for digits alone. `Schema.TemplateLiteralParser` checks its own parts.
- An object of JSON values is `Schema.JsonObject`. Its decoded type is a mapped type that `Record.get` and `Record.remove` accept, while the interface of the same name is not (`Index signature for type 'symbol' is missing`). Where such a value needs an annotation, name the open dictionary of [the conventions](../../../../docs/conventions/types-and-data.md#types-without-a-schema), never `typeof Schema.JsonObject.Type`, which `effecttsgo/unnecessary-typeof-type` rewrites to the interface.
- A query string is `Schema.RecordFromUrlParams` piped through `Schema.decodeTo`, a flat record in which a repeated key is an array. `Schema.fromURLSearchParams` parses bracket paths and takes the platform's class, which lint bans.
- `FormData` is `Schema.fromFormData(Schema.toCodecStringTree(S))`.

## Helpers over a schema

- Take the schema as `<Value, Encoded>(schema: Schema.Codec<Value, Encoded>)` and leave the result to inference. `Schema.Schema<Value>` leaves the encoded side and the services `unknown`, so that decoding fails with `'unknown' is not assignable to type 'never'`; `Schema.Codec<Value>` refuses every schema that transforms. A helper that names neither side takes `<Field extends Schema.Constraint>(schema: Field)`, which keeps the services as well.
- `Schema.Literals` and `Schema.Union` want an inline tuple, or one from `Tuple.make`: a widened array is "unsupported despite being accepted by the signature". A key set known only at run time is a `Schema.declare` with a guard (`LookupTable`'s `keys`), which exports as an unconstrained JSON Schema.

## Recursive schemas

- A class field that holds its own class, or one of the same cycle, is a `Schema.suspend` whose thunk is annotated `(): Schema.Codec<Node, unknown> => { return Node; }`.
  - Without the annotation the type is circular (TS2506, TS7024).
  - `Schema.Codec<Node>` fails TS2322 once the class has a getter or a method.
  - Naming the services `unknown` too makes every decode require them (TS377004).
- The type the thunk names is a class or a hand-written interface, never one derived from a constant of the cycle (TS2577, TS7022). A union of the cycle therefore sits in a field of a class: `statements: Schema.Array(Statement)` of `Script`.
- A recursive struct names its type with an interface and annotates the constant, `AdfNodeSchema: Schema.Codec<AdfNode>`.
- A cycle of several classes reads a later one inside a thunk, which `eslint/no-use-before-define` reports although the thunk runs later; exempt the module with that reason.

## JSON Schema

`Schema.toJsonSchemaDocument` describes the encoded side of `Schema.toCodecJson(S)`, not the schema's own, so a `description`, `title` or `examples` annotation survives only where that side carries it. `reference-model.descriptions.test.ts` pins each case:

- **Kept** on a plain schema, before a transformation or a default: `Schema.String.annotate(d).pipe(Schema.withDecodingDefaultKey(…))`. `optionalKey` keeps it on either side.
- **Lost** after a transformation or a decoding default (`decodeTo`, `withDecodingDefaultKey`, `FiniteFromString`), where it lands on the decoded side. An `identifier` there still names the definition, as `<identifier>Encoded` (implementation behaviour).
- **Lost** where the JSON codec adds a transformation of its own: `Schema.Number`, `Schema.Unknown`, `Schema.BigInt`, `Schema.Date`. Annotate `Schema.Finite`, `Schema.Int` or `Schema.Json` instead.
- **Lost** after a custom filter: the annotation goes to the last check, and one without `toJsonSchema` compiles to nothing. Annotate before the check, or give it a `toJsonSchema`. A built-in check has one.
- **Lost** with `annotateKey` on a key that has a default or a transformation. Prefer `.annotate` on the value.

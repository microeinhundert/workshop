# Schema v4 (effect 4.2.2), from official sources

All names verified against `node_modules/effect` 4.2.2 (runtime exports and `dist/Schema.d.ts`); behaviours marked "probed" were checked by running them in Node against the installed package.

Sources: `node_modules/effect/ai-docs/src/01_effect/02_schema/10_schema-basics.ts`, `node_modules/effect/dist/Schema.d.ts` (JSDoc examples), https://effect.website/docs/v4/schema/introduction (and siblings: filters, transformations, classes, json-schema, arbitrary), https://github.com/Effect-TS/effect/blob/main/migration/schema.md, full guide https://github.com/Effect-TS/effect/blob/main/packages/effect/SCHEMA.md (read in chunks).

## Principles

- Schema is the single source of truth: derive types with `typeof S.Type` / `typeof S.Encoded` (or the class itself), never duplicate an interface.
- Decode untrusted input once, where it enters (HTTP body, stored object, provider response, form data); pass owned types inward.
- Build decoders once at module scope (`const decodeUser = Schema.decodeUnknownEffect(User)`), not per call.
- Inside effects use `*Effect` decoders (typed `SchemaError`); in pure `require*` code use `*Result`; `*Sync` only in tests or at foreign boundaries that already throw.

## Primitives and composites

- Primitives: `Schema.String`, `Number`, `Finite`, `Int`, `Natural`, `Boolean`, `BigInt`, `Null`, `Undefined`, `Void`, `Unknown`, `Never`, `NonEmptyString`, `Trimmed`, `Uint8Array`, `URL`, `Date`, `DateTimeUtc`, `Duration`, `Json`, `JsonObject`.
- `Schema.Literal('a')`, `Schema.Literals(['a', 'b'])` (array form; `.pick([...])` available), `Schema.Enum`, `Schema.TemplateLiteral([...])`.
- `Schema.Struct({ … })`, `Schema.Array(S)`, `Schema.NonEmptyArray(S)`, `Schema.Tuple([A, B])`, `Schema.Record(Key, Value)`, `Schema.Union([A, B])`, `Schema.NullOr(S)`, `Schema.UndefinedOr(S)`, `Schema.NullishOr(S)`, `Schema.Option(S)`, `Schema.suspend(() => S)` for recursion.
- Struct keys: `Schema.optionalKey(S)` (key may be absent, exact), `Schema.optional(S)` (absent or `undefined`), `Schema.mutableKey`, `Schema.requiredKey`.
- Struct helpers (probed): `.fields`, `.mapFields(f)`, `.make(input)` (throws on invalid), `.makeOption`, `.makeEffect`, `.annotate`, `.check`. Reshape with `S.mapFields(Struct.pick([...]))` / `Struct.omit` / `Struct.assign`, or `Schema.fieldsAssign`.
- Mutability: `Schema.mutable(S)` for arrays/records you must mutate (rare; prefer immutable).

## Classes and opaque types

- `class User extends Schema.Class<User>('App/User')({ id: UserId, name: Schema.NonEmptyString }) {}`: decoded values are `User` instances; add getters/methods in the body. Statics (probed): `make`, `makeOption`, `makeEffect`, `extend`, `mapFields`, `fields`, `annotate`, `check`.
- `Schema.TaggedClass<Self>()('Tag', fields)`: class with automatic `_tag`.
- Recursive classes (a syntax tree whose nodes hold nodes; checked with a scratch type check and run against 4.2.2): a field that holds the class itself, or a class of the same cycle, is a `Schema.suspend` whose thunk is annotated `(): Schema.Codec<Node, unknown> => { return Node; }`, the class's type with the encoded side `unknown` and the services left at their default `never`.
  - The annotation is what breaks the cycle:
    - without it the thunk's type is inferred from the class being declared (TS2506, TS7024, and its services become `any`);
    - `Schema.Codec<Node>` claims the encoded side is the instance and fails TS2322 once the class has a getter or a method (a class of fields only passes, since its encoded side is structurally the instance);
    - `Schema.Codec<Node, unknown, unknown, unknown>` makes every `decodeUnknownEffect`/`encodeEffect` of the tree require `unknown` services (TS377004).
  - With `Codec<Node, unknown>` the tree decodes to class instances and encodes back.
  - A recursive `Schema.Struct` names the type with an interface and annotates the constant (`AdfNodeSchema: Schema.Codec<AdfNode>`), as `Schema.suspend`'s own example does (`node_modules/effect/src/Schema.ts`).
  - Declaration order: a class that only refers to itself needs nothing more, but a cycle of several classes reads a later class inside the first's thunk, which `eslint/no-use-before-define` (`classes: true`) reports though the thunk runs later; such a module is exempted from that rule with the reason.
  - The type a thunk names is a class (or a hand-written interface), never one derived from a constant of the cycle: a thunk annotated `Schema.Codec<Tree, unknown>` where `type Tree = typeof Tree.Type` of a `Schema.Union([Leaf, Branch])` makes the union, the alias and the class circular (TS2577, TS7022, TS2456), so a union of the cycle sits in a field of a class (`statements: Schema.Array(Statement)` of `Script`) and the thunks return that class.
- `Schema.Opaque<Self>()(Schema.Struct({ … }))`: nominal type without class instances (plain objects at runtime).
- `Schema.TaggedError<Self>()('Tag', fields)` / `Schema.Error<Self>('Id')(fields)`: yieldable error classes (probed: instances are `Error`s with `_tag`; `Schema.is(E)` works). A failure carries a foreign cause by spreading `FAILURE_FIELDS`, not with `cause: Schema.Defect()` (`house/no-encoded-failure-cause`, which also reports a string or template-literal `cause` in `X.make({…})` or `new X({…})`).

## Tagged unions

```ts
export const Job = Schema.TaggedUnion({
  Pending: { submittedAt: Schema.DateTimeUtc },
  Ready: { url: Schema.String },
});

const label = Job.match(job, {
  Pending: () => {
    return 'waiting';
  },
  Ready: (ready) => {
    return ready.url;
  },
});
```

- `Schema.TaggedUnion({ Tag: fields })` builds `TaggedStruct`s; the result exposes (probed) `tag`, `cases`, `guards`, `isAnyOf([...])`, `match`, `matchOrElse`.
- Existing union: `Schema.Union([A, B]).pipe(Schema.toTaggedUnion('_tag'))` (works with any discriminant key).
- Single variant: `Schema.TaggedStruct('Tag', fields)`; `Schema.tag('Tag')` for a literal `_tag` field; `Schema.tagDefaultOmit`.
- Gotcha (JSDoc): members must be fixed-length tuples; duplicate discriminants throw.
- `Union.match` is exhaustive by construction; it satisfies the project rule "branching over a tagged union is exhaustive" as well as `Match.exhaustive`.

## Brands

- `const DraftId = Schema.String.pipe(Schema.check(Schema.isUUID()), Schema.brand('DraftId'))`; type `typeof DraftId.Type`.
- `brand` only adds the nominal type; runtime validation comes from the checks before it (JSDoc gotcha). `DraftId.make(raw)` runs those checks and throws (probed); `DraftId.makeOption(raw)` returns `Option`.
- `Schema.fromBrand(id, ctor)` applies a `Brand.Constructor`'s checks (`Brand.make`, `Brand.check`, `Brand.nominal` in `effect/Brand`).
- Annotate brands for tools/JSON Schema: `.annotate({ description: '…' })`.

## Checks (filters)

- Attach: `S.pipe(Schema.check(Schema.isGreaterThanOrEqualTo(0), Schema.isLessThanOrEqualTo(120)))` or `S.check(...)`; checks keep the type.
- Built-ins (all `is*`): strings `isMinLength`, `isMaxLength`, `isBetweenLength`, `isPattern(re)`, `isNonEmpty`, `isTrimmed`, `isUUID`, `isULID`, `isStartingWith`, `isEndingWith`, `isIncluding`, `isLowercased`, `isBase64`; numbers `isInt`, `isFinite`, `isGreaterThan`, `isLessThan`, `isBetween`, `isMultipleOf`, `isUint32`; arrays `isMinSize`, `isMaxSize`, `isUnique`; dates `isGreaterThanDate`, `isBetweenDate`.
- Custom: `Schema.makeFilter((value) => …)`; return `true`/`undefined` to pass, a message string, `{ path, issue }`, or an array of issues to fail. Group with `Schema.makeFilterGroup`. Third argument `abort` stops further checks.
- Narrowing refinement: `Schema.refine((value): value is T => …)`.
- v3 → v4: `filter` → `check(makeFilter)`, `int()` → `isInt()`, `positive`/`nonNegative` removed (use `isGreaterThan(0)` / `isGreaterThanOrEqualTo(0)`), `pattern` → `isPattern`.

## Transformations

- Compose codecs: `From.pipe(Schema.decodeTo(To, { decode: SchemaGetter.transform(f), encode: SchemaGetter.transform(g) }))`; `decode` maps `From.Type → To.Encoded`.
- Fallible/effectful steps: `SchemaGetter.transformEffect`, `SchemaGetter.checkEffect`, `SchemaGetter.fail`; optional keys: `SchemaGetter.transformOptional`, `SchemaGetter.withDefault`.
- Ready-made transformations in `SchemaTransformation` (`trim`, `toLowerCase`, `numberFromString`, `snakeToCamel`, `passthrough`, …) and codecs in `Schema` (`NumberFromString`, `FiniteFromString`, `BooleanFromBit`, `DateTimeUtcFromString`, `DurationFromMillis`, `StringFromBase64`, `Uint8ArrayFromBase64`, `Uint8ArrayFromHex`, `URLFromString`, `OptionFromNullOr`, `OptionFromOptionalKey`, `Trim`).
  - `NumberFromString`, `FiniteFromString` and `numberFromString` read text as `Number(text)` does (blank text is 0, `0x10` is 16), so the text is checked first: `Schema.String.check(Schema.isStringFinite()).pipe(Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString))`, or `Schema.isPattern(…)` for a narrower form (`house/no-unchecked-number-text`). A number inside other text is a `Schema.Finite` or `Schema.Int` part of a `Schema.TemplateLiteralParser`, which checks its text itself.
- `Schema.encodeTo(To, …)` is the mirror of `decodeTo`; `Schema.flip(S)` swaps directions.
- Defaults: `Schema.withDecodingDefaultKey(Effect.succeed(v))` (absent key in input), `Schema.withDecodingDefault` (absent or `undefined`), `Schema.withConstructorDefault` (only for `make`). Probed: `withDecodingDefaultKey` fills missing keys on decode.
- Error recovery: `Schema.catchDecoding`, `Schema.catchEncoding`.
- Inspect the sides: `Schema.toType(S)`, `Schema.toEncoded(S)`, `Schema.revealCodec(S)`.

## JSON, URL params and form data

- JSON text: `Schema.fromJsonString(S)` decodes a string straight into `S.Type` (probed). Replaces `JSON.parse` + cast. Encoding produces the JSON string.
- Generic JSON values: `Schema.Json`, `Schema.JsonObject`, `Schema.MutableJson`. An object of JSON values is `Schema.JsonObject`, never `Schema.Record(Schema.String, Schema.Json)` (`house/prefer-schema-json-object`, which fixes it); its decoded type is a mapped type that keyed `Record` functions accept, while the `Schema.JsonObject` interface is not (`Index signature for type 'symbol' is missing`), so a value that goes through `Record.remove` or `Record.get` keeps the type the decode infers rather than naming the interface. Whether a `Schema.Json` value is an array or an object is asked with `isJsonArray` and `isJsonObject` of `@microeinhundert/effect-kit`, never a guard of the module's own (`house/prefer-json-guard`).
  - Where such a value needs an annotation (a parameter, a field), name the open dictionary of [the conventions](../../../../docs/conventions/types-and-data.md#types-without-a-schema), `type JsonFields = { readonly [Key in string]: Schema.Json }` (or `Record.ReadonlyRecord<string, Schema.Json>`), which a decoded `Schema.JsonObject` is assigned to and the keyed functions accept; never `typeof Schema.JsonObject.Type`, which effect-tsgo's `unnecessaryTypeofType` suggestion (an error of the type check and of lint, as `effecttsgo/unnecessary-typeof-type`) rewrites to the interface, which breaks those calls.
  - The diagnostic stays on for every other `typeof X.Type`, where the named type is the same type.
- JSON-safe codec for non-JSON types (Dates, BigInts, Uint8Arrays): `Schema.toCodecJson(S)`.
- Form data: `Schema.fromFormData(Schema.toCodecStringTree(S))` turns `FormData` (with bracket paths like `b[c]`) into typed values (probed with `Schema.Int`). Prefer it over `HttpServerRequest.schemaBodyForm`, which needs `FileSystem`/`Path` (a browser and Workers have neither).
- URL search params: `Schema.RecordFromUrlParams.pipe(Schema.decodeTo(S))` decodes `UrlParams` (from `Url.urlParams(url)` of `effect/http`) into a flat record, a repeated key as a non-empty array and every key literal; it is what `HttpIncomingMessage.schemaBodyUrlParams` uses, and `HttpServerRequest.schemaSearchParams` decodes the same flat record for a request's query, bounding `S`'s Encoded to `Record<string, string | ReadonlyArray<string> | undefined>`. It is `@stability unstable`. `Schema.fromURLSearchParams(S)` (stable) instead parses bracket and dot paths (`b[c]`, `b[]`) into nested values and takes the platform's `URLSearchParams`, which `no-restricted-globals` bans in favour of `UrlParams`; flat query schemas use `RecordFromUrlParams`. `Schema.JsonFromUrlParamsField` reads one JSON field.
- Bytes/text: `Schema.StringFromBase64`, `Schema.StringFromBase64Url`, `Schema.StringFromHex`, `Schema.StringFromUriComponent`.

## Decoding and encoding API

| Context           | Decode                                                                                               | Encode                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Effect code       | `Schema.decodeEffect(S)` for input typed as `Encoded`, `Schema.decodeUnknownEffect(S)` for `unknown` | `Schema.encodeEffect(S)`, `encodeUnknownEffect` |
| Pure (`Result`)   | `Schema.decodeResult(S)` (typed input), `Schema.decodeUnknownResult(S)` (`unknown`)                  | `Schema.encodeResult(S)`                        |
| `Exit` / `Option` | `decodeExit`, `decodeOption` (typed input); `decodeUnknownExit`, `decodeUnknownOption` (`unknown`)   | `encodeExit`, `encodeOption`                    |
| Sync (throws)     | `Schema.decodeSync(S)` (typed input), `Schema.decodeUnknownSync(S)` (`unknown`)                      | `Schema.encodeSync(S)`                          |
| Promise           | `decodePromise` (typed input), `decodeUnknownPromise` (`unknown`)                                    | `encodePromise`                                 |
| Guard / assertion | `Schema.is(S)(u)`, `Schema.asserts(S, u)`                                                            |                                                 |

- Failures are `Schema.SchemaError` with `.message` (formatted) and `.issue` (a `SchemaIssue.Issue` tree). Probed: `decodeUnknownResult` returns `Result.Failure` with a `SchemaError`.
- Custom formatting: `SchemaIssue.makeFormatterStandardSchemaV1()`, `SchemaIssue.makeFormatterDefault()`.
- Parse options (`SchemaAST.ParseOptions`) can be given when the decoder is created or per call, and call options override creation options: `{ errors: 'first' | 'all', onExcessProperty: 'ignore' | 'error', disableChecks }`; excess keys are ignored by default.
- Map to a domain error at the boundary: `.pipe(Effect.mapError((error) => new ValidationError({ message: error.message })))`.
- Interop: `Schema.toStandardSchemaV1(S)`, `Schema.toStandardJSONSchemaV1(S)`.

## JSON Schema

- `Schema.toJsonSchemaDocument(S, options?)` → `{ dialect: 'draft-2020-12', schema, definitions }` (probed). Descriptions come from `.annotate({ description, title, examples })`.
- Where a `description`, `title` or `examples` annotation survives into the JSON Schema (probed on 4.2.2; a test pins each case below). The document describes the encoded side of **`Schema.toCodecJson(S)`**, the canonical JSON codec (`toJsonSchemaDocument` in `Schema.ts` builds it from `toCodecJsonAST(schema.ast)`), not the Schema's own encoded side, so an annotation survives only where that side carries it:
  - **Not where the canonical JSON codec adds a transformation**: the Gotcha of `toJsonSchemaDocument` (`node_modules/effect/src/Schema.ts`) says that when canonical JSON derivation adds an artificial transformation, the checks and annotations of its source node are not copied to the JSON target. A description is therefore lost on `Schema.Number` without `isFinite` or `isInt`, `Schema.Unknown`, `Schema.BigInt` and `Schema.Date`, and kept on `Schema.Int`. Annotate a finite or integer Schema (`Schema.Finite`, `Schema.Int`), `Schema.Json` for a value that may be any JSON (`Schema.Json.annotate(d)` keeps it), or the Schema a codec encodes to, before its transformation (`Schema.String.annotate(d).pipe(Schema.decodeTo(…))`).
  - **On a plain Schema, before a transformation or a decoding default**: `Schema.String.annotate(d).pipe(Schema.withDecodingDefaultKey(…))` keeps it; `withDecodingDefaultKey` is `optionalKey(toEncoded(self)).pipe(decodeTo(self, …))` (`Schema.ts`, `withDecodingDefaultKey`), and `toEncoded` keeps the annotations of a Schema without an encoding.
  - **Not after a transformation or a decoding default** (`decodeTo`, `withDecodingDefaultKey`, `FiniteFromString`, `ByteSizeFromString`): `.annotate` lands on the decoded side, and the representation follows `encoding` to its last `to` (`getCandidate` in `internal/schema/toRepresentation.ts`). Annotate the Schema the transformation decodes from instead. This holds for `description`, `title` and `examples` only: an `identifier` on the decoded side still names the definition, as `<identifier>Encoded` (the fallback in `getCandidate`; implementation behaviour, not a documented guarantee, pinned by a test).
  - **`optionalKey` keeps it either way**: it changes only the key's context, not the encoding, so `Schema.optionalKey(S).annotate(d)` and `Schema.optionalKey(S.annotate(d))` both survive.
  - **Not on a check JSON Schema cannot express**: `SchemaAST.annotate` puts an annotation on the **last check** when the Schema has checks (`annotate` in `SchemaAST.ts`), and a `Filter` without a `toJsonSchema` annotation compiles to nothing, its annotations with it (`compileCheck` in `internal/schema/toJsonSchemaDocument.ts`). A built-in check (`Schema.isMinLength`, `Schema.NonEmptyString`) has one, so an annotation after it survives; give a custom filter `toJsonSchema` (a helper of the package that renders the schema), or annotate before the check.
  - **`annotateKey` only on a key without an encoding**: key annotations are read from `getLastEncoding(property.type).context` (`internal/schema/toRepresentation.ts`, the `Objects` case), so `annotateKey` on a defaulted or transformed key, whose context sits on the decoded side, is dropped; on a plain or `optionalKey` key it survives, rendered as `allOf: [{ description }]`. Prefer `.annotate` on the value Schema.
- Other dialects/OpenAPI via `effect/JsonSchema` (`JsonSchema.toDocumentDraft07`, `toMultiDocumentOpenApi3_1`, `fromSchemaDraft2020_12`).
- `effect/ai` `Tool.getJsonSchema(tool)` derives MCP/LLM tool schemas from the same Schema; annotate parameters instead of writing JSON Schema by hand.
- v3 `JSONSchema.make` → `Schema.toJsonSchemaDocument`.

## Testing schemas

Sources: `node_modules/effect/dist/testing/TestSchema.d.ts`, `node_modules/@effect/vitest/dist/index.d.ts`, `ai-docs/src/09_testing/10_effect-tests.ts`

```ts
import { TestSchema } from 'effect/testing';

it.effect('decodes a draft id', () => {
  return Effect.gen(function* () {
    const asserts = new TestSchema.Asserts(DraftId);

    yield* asserts.decoding().succeedEffect('0198…');
    yield* asserts.decoding().failEffect('x', 'Expected a UUID…');
    yield* asserts.verifyRoundTripEffect();
  });
});
```

- `new TestSchema.Asserts(S)`: `.decoding()` and `.encoding()` with `succeed`/`fail` (Promise) and `succeedEffect`/`failEffect`; `.make()`; `.verifyRoundTripEffect()` (property-based decode∘encode); `.arbitrary().verifyGeneration()`. Marked `@stability unstable`. Failure message strings must match exactly; copy them from a first failing run.
- Property tests: `it.prop('name', [Schema.String], ([value]) => { … })` (sync, return `false` or throw to falsify) and `it.effect.prop('name', [Schema.Int], ([n]) => Effect.gen(…))`. Arbitraries derive from schemas (checks respected); a check the generator cannot build towards (a sparse `Schema.isPattern`, a rare predicate) stays a filter, and `Arbitrary.filter` discards every rejected sample against `maxDiscards`, so a sparse one ends in `Property exhausted after N run(s) and M discard(s)`, which does not name the filter (`diagnostics` lists only an unsupported pattern: `node_modules/effect/dist/Arbitrary.d.ts`).
  - Build valid values directly: `Schema.Literals([…])` for a closed set, a narrower base schema (`Schema.Int` narrowed with `Schema.isBetween`) mapped into shape with `Arbitrary.map`, or `Arbitrary.all({ … })` of the parts, which `it.prop` takes beside schemas; raise `{ arbitrary: { maxDiscards } }` only for a filter that is merely slow.
  - Configure with `{ arbitrary: { runs, size } }` in the timeout/options argument (`Arbitrary.CheckOptions`, which also takes `maxDiscards`, `maxShrinks`, `seed` and `replay`).
  - `size`, 10 by default, bounds how long an array or a string grows: up to the larger of its `isMinLength` and the run's size, and never past its `isMaxLength`, so a schema of 30 to 60 elements makes only ones of 30 until `size` is above 30. The runs start at size 0 and reach `size` at the last one.
- Direct arbitraries: `Arbitrary.schema(S)`, `Arbitrary.sampleEffect` (`effect/Arbitrary`; v3 `Schema.Arbitrary`/`FastCheck` removed).

## v3 → v4 quick map

`Literal('a','b')` → `Literals(['a','b'])`; `Union(A,B)` → `Union([A,B])`; `Record({ key, value })` → `Record(key, value)`; `parseJson` → `fromJsonString`; `compose` → `decodeTo`; `transform`/`transformOrFail` → `decodeTo` + `SchemaGetter.transform`/`transformEffect`; `filter` → `check(makeFilter)`; `annotations` → `annotate`; `decodeUnknown` → `decodeUnknownEffect`; `decodeUnknownEither` → `decodeUnknownResult` (or `…Exit`); `optionalWith({ exact })` → `optionalKey`; `optionalWith({ default })` → `withDecodingDefault*`; `*FromSelf` → suffix dropped (`DateFromSelf` → `Date`); `Date` (string) → `DateFromString`; `ParseError` → `SchemaError` + `SchemaIssue`; `JSONSchema.make` → `toJsonSchemaDocument`; `Schema.Data`, `withDefaults`, `keyof` removed.

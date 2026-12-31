# Code conventions

The conventions below are the ones no automated check enforces in every workspace package; reviewers enforce them. A project's own conventions add to them in its folder (its `CONVENTIONS.md`). What a check can see is enforced by lint and is not restated here: a lint error names its fix, and the configuration of [`@microeinhundert/oxlint-config`](../packages/oxlint-config/README.md) gives the reason for every rule that is off or exempted.

## What always holds

- Identifiers are unabbreviated words naming the concept (`configFile`, not `file`; `requestId`, not `rid`).
- Module-scope constants holding data (strings, numbers, lookup tables, lists) use `SCREAMING_SNAKE_CASE`. Functions, effects, schemas and classes use their conventional casing.
- A type alias or interface is declared above the first module-level statement that uses it (function, constant, class or another type), so a module reads top to bottom without forward references to its types. The one exception is types that refer to each other.
- Data is immutable: a value is never changed after construction; a change produces a new value.
- Where order is semantically significant, construct the value from an ordered sequence instead of an object literal, whose keys lint sorts.
- Represent absence with `Option`, and test runtime shapes with `Predicate`, `Match`, `Schema.is` or Schema decoding rather than hand-written checks.
- Branching over a tagged union uses `Match` (ending in `Match.exhaustive`) or an exhaustive `switch`, so that adding a variant is a compile-time error.
- An antipattern that the syntax tree shows gets a house rule instead of a sentence here ([AGENTS.md](../AGENTS.md)).

## Read before you write

What nearly every change needs is below. Four topics have a file of their own, in [`conventions/`](conventions/); read it before the first line of the change it covers.

- **A new or changed test, or a test run that misbehaves**: [Tests](conventions/tests.md).
- **Code that runs effects, raises a failure or builds a codec**: [Effect](conventions/effect.md), with the `effect` skill.
- **A dependency, a `package.json`, an export or a package's build**: [Packages](conventions/packages.md); a change to a published package or the documentation site also [Releases](conventions/releases.md).
- **Any Markdown**: [Documentation](conventions/documentation.md), whether it is needed at all, and the parts of a README.

## Modules

### Where a module sits

- `house/package-layout` holds the folders. A slice, `src/features/<slice>/`, has `model/` (schemas, pure decisions), `lib/` (effects, use cases) and `api/` (processes, files, HTTP), and in an application `ui/` and `client/`; `src/shared/` has the same folders for what several slices share, and `src/app/` composes them.
- A module sits where its role is, not where its caller is: a pure function is domain code in `model/` even when only `lib/` calls it. A concept, port or error that one slice owns lives in that slice, in the lowest one that uses it; an application's `src/shared/` holds what no single slice owns, its shell included.
- Code a tool runs as configuration sits with the adapter it plugs into: a Vite plugin or configuration factory in `src/app/vite/`, a command in `src/app/cli/` ([the form of a command line](../.agents/skills/effect/references/node-programs.md#the-entry-point)), a lint rule in `src/app/lint/`. The `*.config.ts` files at the package root only call them.
- File names that no rule holds: a second Vitest suite of one module is `<module>.<aspect>.test.ts`, a Playwright suite `<flow>.spec.ts`; a TLA+ model is `tooling/models/<Module>.tla` with `<Module>.cfg` and `<Module><Variant>.cfg`, in PascalCase as TLA+ names its modules.

### Generic code apart from one vendor's or case's

- Generic code and the code of one vendor or one case live in separate modules, and the second kind says whose it is in its file name or a folder's. `house/vendor-module-name` reports a module that names a vendor in an export or a string where its path does not. Review looks for what no rule sees:
  - a helper that works for any caller and stayed in the file of its first one;
  - a name too vague to say what the module is for, or one that promises more than the module does;
  - a module that serves one kind under a general name in a package about that vendor (a release tool and npm);
  - one case among several of the code's own (a device, a kind of asset) mixed into the code for all of them, in C++ and shaders too.
- A Vite plugin factory returns `Plugin`, or `readonly Plugin[]` when it combines several, and an `Effect` of either only where building the plugin must run effects. Its module holds only what that plugin needs: an option several modules share gets a module of its own.

### The order inside a module

- Mutually recursive helpers: lint allows neither hoisted functions nor use before definition. Extract the non-recursive step into its own arrow declared first, pass the recursive step in as a parameter, or fold the pair into one function that matches on the node; do not disable the rule.
- Class members are sorted by `lint --fix`. A member whose initializer reads another through `this` goes after it, which overrides the alphabetical order.
- A data table is an array of one-line objects of literal values or of tuples: `house/require-multiline-objects` exempts such a row, and a row with any other value (a name, a call) takes one member per line.

## Naming

### Predicates and boolean values

- The name says what holds of the argument, with a verb in the present tense first, so that a condition reads as a sentence (`if (namesFiles(linter))`): `is`, `has`, `can`, `may` or `should` (`are` or `have` where it asks about several things at once), or another verb in the third person where it says more (`misplacesFiles`, `startsWithSlash`).
- No other word comes first: not a past tense (`wasEnded` is `hasEnded`), an adjective or adverb (`sameLine` is `isSameLine`, `onlyFails` is `failsOnly`), a noun (`listContainsNode` is `listsNode`) or the base form of a verb (`holdOnOne` is `holdsOnOne`).
- A hook says it after the `use`: `useIsNear`, not `useNear`.
- A named function that says yes only for one case of a value is a type guard, so that its callers need not test the case again. A function that says nothing more leaves the return type out, and the compiler infers the guard (`house/no-hidden-guard`); one with a further condition writes it: `(record): record is IssueRecord`. A test of this kind in a constant (`const isTaken = …`) becomes such a function.
  - The no of a guard with a further condition does not rule the case out, but the compiler takes it to. So where a caller goes on with the value after a no (an `else`, `isA(node) || isB(node)`, `Predicate.not(isA)`), the function returns `boolean`.
- `house/predicate-name` reports what the file shows to be a predicate. Review looks for what the rule cannot see: a boolean value, a function whose result only the type checker knows, and a plural noun before the verb (`manifestsMatch`).
- Left out: an `Equivalence` (`sameTexts`), which is a relation handed to other functions; an effect that answers with a boolean; and the key of an object that other code or a stored shape fixes.

### Data fields

- Data fields are camelCase on the domain and on every wire and storage shape the code owns (Schema fields, tool parameters, payloads, query and route parameters, form fields, stored records, log annotations), with one name on both sides, so an own boundary maps no keys.
- Foreign contracts keep the names their owner defines (Sentry's `trace_id`, `_meta` and `openai/*` keys, protocol and HTTP standard names) and are mapped only in their adapter, the one place for `Schema.encodeKeys`.

### Type parameters

- Type parameters are words: the parameters of an effect are `Value`, `Failure` and `Requirements`, and any other names the role it plays (`Item`, `Key`, `Owner`).

### Names that clash

- Modules that must export one name (every React Router route module exports `loader`) are handed out through a barrel as one named wrapper function per module (`llmsFullLoader` in `apps/docs/tests/helpers/loaders/llms-full.ts`), since lint bars renamed exports and namespace imports.
- A wrapper of a kit component whose natural name clashes with the kit's own keeps its module's head and adds a word for its role.

## Types and data

### Schemas at the boundary

- Boundary schemas decode into and encode from domain shapes. Defaults (`Schema.withDecodingDefaultKey`), subsets (`mapFields(Struct.pick/omit)`) and extensions (`mapFields(Struct.assign)`) live in the schema; no hand-written mapping functions and no types that restate a schema. A view keeps the domain's layout, and an absent optional is an absent key, never `null`, unless a foreign contract the value mirrors states something with `null`.
- Untrusted input is parsed into owned types where it enters the system. A number in text is read by a schema that checks the text first (`house/no-unchecked-number-text`), and a number among other text is a `Schema.Finite` or `Schema.Int` part of a `Schema.TemplateLiteralParser`.
  - A count, a process id, a time or a record written in digits is read with `DigitsNumberSchema` of `@microeinhundert/effect-kit`.
  - `Number.parse` reads `0x1`, `1e3` and `1.` as `Number()` does, so it is only for text a pattern has just matched as a number. No rule sees that: a review checks every `Number.parse` for it.
- What a person writes by hand says what it is: every key of a configuration's schema and every option of a tool carries a `description` annotation, and every command and flag its `withDescription`. An editor and `--help` show it, and a docs site's reference is generated from it, so this is where such documentation is written.

### Types without a schema

- `noPropertyAccessFromIndexSignature` stays off: it would force bracket access on index-signature types without adding safety.
- A type-level test of an empty object and an open dictionary have one lint-clean form each: `{ readonly [Key in never]: never } extends Held` for "every member of `Held` is optional", `keyof Held extends never` for "`Held` has no members", and the alias `type Name = { readonly [Key in string]: V }` with a concrete `V` for a dictionary.

### New values and changing state

- Copy a typed array (`Uint8Array`, …) with `data.slice()`, never with a spread, which makes a `number[]` of it. Where a dependency's signature demands a mutable array, type the value `Types.Mutable<readonly T[]>` at that boundary.
- State that must change over time lives in an explicit Effect container: `Ref` or `SubscriptionRef` in effectful code, `MutableRef`, `MutableHashMap` or `MutableList` in synchronous callbacks. A class that replaces its snapshot holds it in a `readonly` `MutableRef` field, or returns a new instance.

## Comments and citations

### What a comment says

- A comment says why, where the code cannot: a quirk, a workaround, a constraint, a measurement, a choice that looks wrong without its reason. It stands at the code it explains and is as short as the reason allows. Where a better name or type would say it, change the code instead.
- It says what the thing is now, never what it was or is yet to be, and is not labelled with an issue's number: a number stands only behind a reason that comes from it.
- It states its reason itself, and cites a document only for what is too long to say there.
- The JSDoc of a declaration stays the convention: one or a few lines that say what the thing is and guarantees.

### Comments that silence a tool

- A comment that silences a tool gives its reason, at least two words that say more than its directive and the rules it names, ended with a full stop; first fix what the tool reports. `house/require-suppression-reason` and the `suppression-reasons` Check hold every file to it. An end marker (`oxlint-enable`, `NOLINTEND`) needs none.
  - Oxlint and React Doctor: `// oxlint-disable-next-line <rule> -- <reason>`, `// react-doctor-disable-next-line <rule> -- <reason>`.
  - TypeScript and the Effect diagnostics: `// @ts-expect-error <reason>`, `// @effect-diagnostics-next-line <rule>:off -- <reason>`.
  - Coverage: `/* v8 ignore next -- @preserve <reason> */`.
  - clang-tidy and clang-format: `// NOLINTNEXTLINE(<check>): <reason>`, `// clang-format off: <reason>`.
  - ShellCheck: `# shellcheck disable=<code> # <reason>`.
  - The formatter (`oxfmt-ignore`) and Vite (`@vite-ignore`) take their directive with nothing else in the comment, so the reason stands in a comment of its own right before it, which is no JSDoc.

### The JSDoc of a type's members

- A member of an interface or object type is documented in a JSDoc on the member itself, never in the comment of the type, so an editor shows it where the member is used and it goes when the member goes (`house/member-doc-on-member`).

### Citing a section

- A section is cited, in code and in documents alike, as a path or a Markdown link with its anchor (`docs/conventions/effect.md#codecs` from the repository root in a comment, `[Codecs](docs/conventions/effect.md#codecs)` in a document), never by its heading's text in quotes: the `section-citations` Check fails on both a missing anchor and a quoted heading.

## Lint fixes and key order

### Applying fixes

- `npx effect-tsgo --tsrs-lint vp lint --fix <files>` in the package applies every fixable rule in the files, not only the one being worked on: review the whole diff. A bare `npx vp lint --fix` stops, since only the wrapper loads the `effecttsgo` plugin.
- `npm run lint:fix -- [package...]` in `packages/oxlint-config` applies every fix in one run, drops the imports a fix orphans and formats the result.
- Do not lay out a comment's lines by hand: `lint --fix` breaks each paragraph into lines of about one width within 120 columns, so that none ends in a stray word (`house/comment-wrap`). After a rename that changed the width of comments, `lint:fix` repeats fix and format until nothing changes.

### A rename or rewrite across the workspace

- A scope-aware rename or rewrite across the workspace is a house rule with a fixer, since neither TypeScript's API nor `oxc-parser` offers one: a rule reads the scopes of the file (`resolveVariable` of `packages/oxlint-config/src/shared/lib/scope.ts`). Write it from [the template](../packages/oxlint-config/docs/adding-a-rule.md#the-template-to-copy), apply it, then keep it when it prevents the old form returning or delete it with the sweep.
- Replace only the identifier's name (`fixer.replaceTextRange` over its length): the range of a declaration's identifier includes its type annotation, which replacing the whole node would drop.

### The order of keys

- `perfectionist` removes all white space from a key before it compares keys, so `'update Number.increment'` follows `'updateAndGet Number.increment'`. Do not sort such keys by eye.
- A map read in its key order says `Key order matters.` in the comment right above its declaration, and the rule leaves it as written. A list of entries is still the clearer form where the order is the point.
- The keys of a `FileTree` literal (`@microeinhundert/test-kit`) stay in the order lint demands, since a tree literal is read by path.

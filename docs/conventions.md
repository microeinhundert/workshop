# Code conventions

The conventions below are the ones no automated check enforces in every workspace package; reviewers enforce them. A project's own conventions add to them in its folder (its `CONVENTIONS.md`). Everything a check can see is enforced by lint instead and is not restated here: `vp check` runs Oxfmt, Oxlint with type information (the shared preset `HOUSE_PRESET` and the house rules of [`@microeinhundert/oxlint-config`](../packages/oxlint-config/README.md), a package's own rules, Effect's `effecttsgo/*` rules: its strict preset and the further rules `src/app/preset.ts` enables) and the type check under the compiler options of [`@microeinhundert/typescript-config`](../packages/typescript-config/). A lint error names its fix; the configuration (`packages/oxlint-config/src/app/preset.ts`, `src/app/house-rule-exemptions.ts` (the exemptions; the rules and their levels sit in `src/app/lint/registry/`) and each package's own exemptions) gives the reason for every rule that is off or exempted.

## What always holds

- Identifiers are unabbreviated words naming the concept (`configFile`, not `file`; `requestId`, not `rid`).
- Boolean values and predicates start with a verb in the present tense: `is`, `has`, `can`, `may`, `should`, or another in the third person (`namesFiles`). [Naming](conventions/naming.md#predicates-and-boolean-values) holds the forms.
- Module-scope constants holding data (strings, numbers, lookup tables, lists) use `SCREAMING_SNAKE_CASE`. Functions, effects, schemas and classes use their conventional casing.
- Inline comments only explain a non-obvious reason.
- A type alias or interface is declared above the first module-level statement that uses it (function, constant, class or another type), so a module reads top to bottom without forward references to its types. The one exception is types that refer to each other (`Substitution` and `Substitutions` in `packages/oxlint-config/src/shared/lib/type-alias-resolution.ts`, `WireValue` and `WireArguments` in `packages/test-kit/src/shared/lib/json-text.ts`), where one must come first. This is checked in review, not by a house rule.
- Data is immutable: a value is never changed after construction; a change produces a new value.
- Where order is semantically significant, construct the value from an ordered sequence instead of an object literal, whose keys lint sorts.
- Represent absence with `Option`, and test runtime shapes with `Predicate`, `Match`, `Schema.is` or Schema decoding rather than hand-written checks.
- Branching over a tagged union uses `Match` (ending in `Match.exhaustive`) or an exhaustive `switch`, so that adding a variant is a compile-time error.
- An antipattern that the syntax tree shows gets a house rule instead of a sentence here ([AGENTS.md](../AGENTS.md)).

## Read before you write

Each topic has one reference in [`conventions/`](conventions/), which holds its rules in full; the line says when it is due. Read the reference before the first line of the change it covers.

- **A new, moved, split or renamed module, a class or a Vite plugin, or the question which folder a function belongs in**: [Modules](conventions/modules.md), which also names what a review looks for in a module that mixes generic code with one vendor's.
- **A schema, a type-level test, input from outside the code, or state that changes over time**: [Types and data](conventions/types-and-data.md).
- **A predicate or a boolean value, a field of a stored or sent shape, a type parameter, or a name that clashes with another**: [Naming](conventions/naming.md).
- **A comment that names history or an issue or silences a tool, the JSDoc of a type's members, or a citation of a document's section**: [Comments and citations](conventions/comments.md).
- **Code that runs effects, raises a failure or builds a codec**: [Effect](conventions/effect.md), with the `effect` skill.
- **A dependency, a `package.json`, an export or a package's build**: [Packages](conventions/packages.md).
- **A lint fix, a rename across the workspace, or an object whose key order matters**: [Lint fixes and key order](conventions/lint-fixes.md).
- **A commit, or a pull request's title**: [Commits](conventions/commits.md).
- **A change to a published package or the documentation site, or a version**: [Releases](conventions/releases.md), the changeset each needs.
- **A `README.md`, or a workspace's `AGENTS.md`**: [READMEs](conventions/readmes.md).
- **A new or changed test**: [Tests](conventions/tests.md), and beside it:
  - **a new or split test file, a test helper, or a test of a configuration, a document or a stylesheet**: [Test files and helpers](conventions/test-files.md);
  - **a service, a test double, a browser global, or state that outlives a test**: [Services and doubles in tests](conventions/test-doubles.md);
  - **a clock, a wait, concurrency or a component's outcome**: [Time and waiting in tests](conventions/test-time.md);
  - **the first test run, one whose output is missing or unreadable, that sees old text or an old build, or that times out, or a setting of the test run**: [Running tests](conventions/test-runs.md), the coverage floor and the model checks included.

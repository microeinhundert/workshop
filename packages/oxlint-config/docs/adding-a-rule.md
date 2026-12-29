# Adding a rule

Scaffold it first: `npm run new-rule -- <area> <rule-name>` (`--help` lists the areas; `--level off --note "<who enables it>"` for a rule that only a package or only some files follow). It writes the rule module, a suite that fails until the rule is written, and the entry in the area's table.

A new area is a new module in `src/app/lint/registry/` and one spread in `src/app/house-plugin.ts`. An area that outgrows its registry is split by concern into parts, listed in `AREA_PARTS` of `src/features/rule-scaffold/lib/rule-registry.ts`.

1. Write the rule in `src/app/lint/<rule-name>.ts`.
2. The entry in the area's table is the one place the rule is named and the level the preset enables it at (`'off'` with a `note` for a rule that only a package or only some files follow). A rule that only bans a few members of a module (`Effect.runPromise`, `Reflect.get`) is a row of `BANNED_MEMBERS` in `src/app/lint/registry/banned-member-rules.ts`, tested by the table of `tests/app/lint/registry/banned-member-rules.test.ts`. Each row stays a rule of its own so a package's configuration turns it off file by file: Oxlint replaces a rule's options between overlapping overrides instead of merging them, so one rule with the members in its options could not be.
3. A rule that checks only source or only tests is `'off'` in the table and `'error'` in the override of `HOUSE_RULE_EXEMPTIONS` (`src/app/house-rule-exemptions.ts`) that covers `src/**` or `tests/**`. Exempt files where it legitimately does not apply, with the reason, in `HOUSE_RULE_EXEMPTIONS` or in the configuration of the package the files belong to. A rule is never named in a second list: the preset reads its rules and levels from the table (`HOUSE_PLUGIN.rules`).
4. Test it with `ruleTester` (or `scriptRuleTester` for cases parsed as JavaScript) from `#src/shared/lib/rule-tester.ts`. A rule that reads the package of the file it lints (its manifest, its neighbouring modules) is tested against a fixture package under `tests/fixtures/` ([its README](../tests/fixtures/README.md)). Examples, fixtures, file names and JSDoc use project-neutral names (`site`, `atlas`, `kit`).
5. Fix what it reports across the workspace in the same change. `npm run lint:rule -- <rule...> [package...]`, run in this package's folder, lists the reports ([Scripts](scripts.md), which says how long a sweep takes and how to run one).
6. Document it where the convention it enforces is written: `git grep -n "house/<a neighbouring rule>" -- '*.md'` finds the lines that name sibling rules (`docs/conventions.md` and its references in `docs/conventions/`, the playbooks in `.agents/skills/`, a package's README); name the new rule there, and in `src/app/pre-effect-module.ts` when it asks for an Effect module that modules running before Effect loads cannot import. Where no document names a sibling (most style rules), `meta.docs.description` and the messages are the documentation; a line in [`docs/accepted-gaps.md`](accepted-gaps.md) is needed only for a choice a reader would not guess.

## Where a helper goes

- `src/shared/lib/<module>.ts` holds what a rule reads of any code: syntax, scopes, types, names, comments, package files.
- `src/shared/lib/<library>/<module>.ts` holds what knows one library's API: `effect/`, `effect-ui/` (a view, a command, a message), `vitest/`. A helper about any code with a case for a library stays flat (`module-imports` follows Effect's re-exports, `readonly-wrappers` knows `ReadonlyRecord`).
- `src/features/<slice>/lib/<module>.ts` holds what no rule reads and one command does: `lint-runs` (`house-lint`, `lint:rule`, `lint:fix`), `helper-tables` (`generate:effect-helpers`), `rule-scaffold` (`new-rule`). `spacing` is the policy of one family of rules.
- A module is named for what its exports are about, never `-more` or after the rule that asked for it first; two rules share a helper through it, never by importing each other.

## The template to copy

A package that tests its own rules (not this one) needs a Vitest project of its own with `globals: true`: see the `./rule-tester` entry of the [`README.md`](../README.md).

Read `prefer-record-is-empty`, the smallest rule that passes this package's strict lint (`Option` and `Array` combinators over `if` chains, `unwrapSyntax` and `isReferenceTo`, `defineRule` with `meta.messages`): `src/app/lint/prefer-record-is-empty.ts`, its entry and import in `src/app/lint/registry/effect-prefer-rules.ts`, and `tests/app/lint/prefer-record-is-empty.test.ts`. A rule that reads `pipe` calls goes through `src/shared/lib/effect/pipe-calls.ts`, one that reads Vitest testers through `src/shared/lib/vitest/vitest-testers.ts` and `vitest-scoped-tests.ts`.

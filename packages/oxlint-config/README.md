# @studio/oxlint-config

The Studio's Oxlint configuration: the house rules (the `studio` Oxlint plugin) and the shared preset (`STUDIO_LINT`) that every TypeScript package of the workspace lints with.

`studio/package-layout` finds the package from the file's own path (the nearest ancestor directory holding a `package.json`, read with `node:fs`, since a rule runs synchronously and Effect's `FileSystem` does not), never from the working directory, because Oxlint runs from the repository root, a package or an editor and lints files of several packages in one run.

## Adding a rule

1. Write the rule in `src/app/lint/<rule-name>.ts`.
2. Register it in `src/app/studio-plugin.ts`.
3. Enable it as an error in `HOUSE_RULES` of `src/app/house-rules.ts`, or, for a rule that checks only source or only tests, in the override of `HOUSE_RULE_EXEMPTIONS` that covers those files (`src/**` or `tests/**`), where it does not run on the others; exempt files where it legitimately does not apply, with the reason, in `HOUSE_RULE_EXEMPTIONS` or in the configuration of the package the files belong to.
4. Test it in `tests/app/lint/<rule-name>.test.ts` with `ruleTester` (or `scriptRuleTester` for cases parsed as JavaScript) from `#src/shared/lib/rule-tester.ts`.
5. Fix what it reports across the workspace in the same change; `npm run lint:rule` lists what it reports (below).

## Running one rule over the workspace

`npm run lint:rule -- <rule> [package...]` (in `packages/oxlint-config`) lints every package of `apps/` and `packages/` with its own configuration and prints only the reports of the named rule (`no-throw` or `studio/no-throw`), each as `<package>/<file>:<line>:<column> <message>`, with a count first. The exemptions of `HOUSE_RULE_EXEMPTIONS`, `FILE_EXEMPTIONS` and the package's own configuration apply, so every report is a file the rule really checks. Name the packages by directory (`npm run lint:rule -- no-throw site ui`) to run fewer. The rule has to be enabled in the configuration first (step 3 above). A run of the whole workspace takes about a minute and a half, since each package is linted in full: Oxlint's command line cannot switch on a plugin rule alone.

## After an Effect update

`src/shared/lib/effect-helper-names.ts` is generated from the installed Effect sources. Rewrite it with `npm run generate:effect-helpers`.

## Licenses

`src/app/lint/LICENSE` and `src/features/spacing/lib/LICENSE` keep the MIT notices of the upstream code some rules and the spacing policy derive from. The root `vite.config.ts` leaves every `LICENSE` file out of formatting (`**/LICENSE`).

## Development

Oxlint loads the package's modules before any subpath import resolves, so `src/` imports its neighbours relatively and the plugin is a default export. Vitest runs with `globals: true`, because `RuleTester` reports its cases through the global `describe` and `it`.

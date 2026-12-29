# Packages

## Dependencies

- Every dependency is pinned to an exact version. A tool a package's script runs is a dependency of that package, not reached through another package's hoisted copy.
- A workspace whose bin the root runs is a root `peerDependency`, never a `devDependency`: `turbo boundaries` counts a root `devDependency` as a dependency of every workspace, so a `tooling`-tagged one fails every `config` and `library` package, with issues that never name the root manifest.
- A published package takes the repository's private packages as devDependencies: `vp pack` bundles a devDependency into `dist/`, and `deps.onlyImport` of the package's `vite.config.ts` lists its true dependencies and fails a build that would import anything else. A package that guards its build with `@microeinhundert/bundle-freshness` names what it bundles in `BUNDLE.bundledWorkspaces` too.
- `fumadocs-core`, `playwright` and `typescript` are root `devDependencies` to keep one copy of each: Dependabot raises a package the root does not name workspace by workspace, which nests a second version. Two copies break the type check, and the tests then launch a Playwright whose browser CI did not install. A package that a Dependabot pull request splits that way joins them.

## The manifest and its exports

- A package exports one barrel at `.` (its `src/app/<package>.ts`), and beside it a named entry only for a reason its README or `AGENTS.md` states: bundle size, a server and a client half, test helpers other packages use (`./testing`), or a module a tool loads by path. The `wildcard-exports` and `export-targets` Checks hold the form; that a named entry has its reason is checked in review.
- Every manifest has a `description`, and every package with code declares `engines.node` as the root's `devEngines` does unless it runs on more versions; its `turbo.json` gives `test:coverage` the same `dependsOn`, `env`, `passThroughEnv` and `inputs` as `test`, since CI runs it in its place.

## Built declarations

- A package that builds declarations (`vp pack` with `dts`) emits them from a tsconfig whose program is its `src/` alone (`tsconfig.declarations.json`): the emit writes the declaration of a program file outside the package beside that file. It leaves out a file it resolves through `node_modules`, so that tsconfig reaches the sources of a bundled package through `paths`. A test fails when the emit writes outside its output folder (`declarationsOutside`), and the `typecheck` script also runs that program with `--declaration --noEmit`, so an export whose removal leaves a declaration unable to name a type (TS4023, TS2742) fails before the build.

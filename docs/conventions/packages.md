# Packages

## Dependencies

- Every dependency of every manifest is pinned to an exact version, never a range (`^`, `~`, `>=`); the root `.npmrc` sets `save-exact=true`, so `npm install <package>` writes one, and `fund=false` and `audit=false`, so an install prints no funding notice and sends no audit request (the `npm-audit` workflow runs `npm audit`, which the `audit` setting does not affect). A tool a package's script runs (`vp`, `house-lint`, `effect-tsgo`, `vite-css-modules`) is a dependency of that package, not reached through another package's hoisted copy.
- A workspace whose bin the root runs (in a script, a hook or the root configuration) is a root `peerDependency`, never a `devDependency`, as the root `package.json` lists them: `turbo boundaries` counts a root `devDependency` (or `dependency`) as a dependency of every workspace, so a `tooling`-tagged one fails every `config` and `library` package, with issues that each name that package and never the root manifest.

## The manifest and its exports

- A package exports one barrel at `.` (its `src/app/<package>.ts`), and beside it a named entry only for a reason its README or `AGENTS.md` states: bundle size, a server and a client half, test helpers other packages use (`./testing`), or a module a tool loads by path. Its `exports` never maps source files out by a wildcard (`./*`, `./lib/*.ts`), and every importer uses those entries, never a path into the package. The `wildcard-exports` Check of [`@microeinhundert/repository-checks`](../../packages/repository-checks/README.md) fails on a `*` in any subpath or target, and its `export-targets` Check on a TypeScript target that is not a barrel in `src/app/`, `tests/helpers/testing.ts`, a root `*.config.ts` or a module in `tooling/`; that a named entry has its stated reason is checked in review.
- Every workspace package's `package.json` has a `description`, and every package with code declares `engines.node` as the root's `devEngines` does (`>=26.0.0`) unless it runs on more versions; its `turbo.json` gives `test:coverage` the same `dependsOn`, `env`, `passThroughEnv` and `inputs` as `test`, since CI runs `test:coverage` in its place.

## Built declarations

- A package that builds declarations (`vp pack` with `dts`) emits them from a tsconfig whose program is the package's `src/` alone (`tsconfig.declarations.json`), never from the package's `tsconfig.json`: the emit writes the declaration of a program file outside the package beside that file, outside `dist/`, though it fails with TS6059. A test runs that emit and fails when it writes outside its output folder (`declarationsOutside`). The package's `typecheck` script also runs that program with `--declaration --noEmit`, so an export whose removal leaves a public declaration unable to name a type (TS4023, TS2742) fails the type check before the bundle build.

/**
 * The modules of the package, each by its name: the path of the file `vp pack` writes for it below `dist/`
 * (`<name>.mjs`) and, but for the bin and the core library, the subpath it is published at (`./<name>`).
 */
type PackageEntries = {
  readonly [Name in string]: string;
};

/**
 * Every module the package runs or publishes, built by one `vp pack` run so they share chunks and load one copy of
 * Effect: the bin (`cli`), the core library (`harness-kit`, the package's `.` export), the pinned Effect (`effect`, with
 * the subpaths a policy needs beside the root module) and the testing helpers (`testing`). An adapter adds its entry here
 * and its export to `package.json`, under the adapter's name.
 */
export const PACKAGE_ENTRIES = {
  cli: 'src/app/bin.ts',
  effect: 'src/app/effect.ts',
  'effect/cli': 'src/app/effect-cli.ts',
  'effect/platform-node': 'src/app/effect-platform-node.ts',
  'effect/process': 'src/app/effect-process.ts',
  'effect/testing': 'src/app/effect-testing.ts',
  github: 'src/app/github-adapter.ts',
  'harness-kit': 'src/app/harness-kit.ts',
  jira: 'src/app/jira-adapter.ts',
  testing: 'src/app/testing.ts',
} as const satisfies PackageEntries;

/**
 * The tsconfig `vp pack` emits the entries' declarations from, relative to the package. Its program is `src/` alone: a
 * file of the program outside the package would have its declaration written beside it, outside `dist/`
 * (`declaration-emit.ts`).
 */
export const DECLARATIONS_TSCONFIG = 'tsconfig.declarations.json';

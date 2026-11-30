/**
 * The modules of the package, each by the name of the file `vp pack` writes for it to `dist/` (`<name>.mjs`).
 */
type PackageEntries = {
  readonly [Name in string]: string;
};

/**
 * Every module the package runs or publishes, built by one `vp pack` run so they share chunks and load one copy of
 * Effect: the bin (`cli`), the core library (`harness-kit`, the package's `.` export), the pinned Effect (`effect`) and
 * the testing helpers (`testing`). An adapter adds its entry here and its export to `package.json`, under the adapter's
 * name.
 */
export const PACKAGE_ENTRIES = {
  cli: 'src/app/cli.ts',
  effect: 'src/app/effect.ts',
  'harness-kit': 'src/app/harness-kit.ts',
  testing: 'src/app/testing.ts',
} satisfies PackageEntries;

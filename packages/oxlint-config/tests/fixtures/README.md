# Rule fixtures

This folder contains the fixture packages for the tests of the lint rules. A fixture package is a folder that looks like a small package. A rule needs one if it reads the package of a file: its `package.json`, or the modules next to the file. A rule that reads only the code of the file needs no fixture. Test it with inline cases.

## Layout of a fixture package

- **Folder**: one for each fixture, with the name `<what-it-shows>-package`. A folder of modules without a manifest has the name `<what-it-shows>-directory`.
- **`package.json`** at the root of the fixture:
  - `name` is `@acme/<name>-fixture` for an outside package. It is `@microeinhundert/<name>-fixture` if the rule treats the package as a workspace.
  - `type` is `"module"`.
  - The other fields are only those that the rule reads (`exports`, `imports`, `dependencies`, `devDependencies`, `files`, `scripts`).
- **Modules that a rule opens**: at the paths where the rule looks (`src/shared/lib/`, `scripts/`), with one or two lines of valid code. The rule finds these modules but does not lint them.
- **Modules that a rule never opens**: leave them out, also if the manifest names them (the `exports` of `entry-package/`, a `dist/` build).

A fixture is never a workspace, because the globs of the root `package.json` do not match this folder.

Give each case of a suite a `filename` in the fixture. The rule finds the package from that path. The code of the case can differ from the file on disk.

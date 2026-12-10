# Rule fixtures

A rule that reads the package a file belongs to (its `package.json`, or the modules next to the file) is tested against a fixture package: a folder here that looks like a small package, which a suite points its `filename` into. A rule that reads only the code it is given needs no fixture and is tested with inline cases.

## Layout of a fixture package

- One folder per fixture, named `<what-it-shows>-package` (`<what-it-shows>-directory` for a bare folder of modules without a manifest).
- A `package.json` at its root with a `name` (`@acme/<name>-fixture` for a package of someone else, `@microeinhundert/<name>-fixture` where the rule treats the package as a workspace one), `"type": "module"`, and only the fields the rule reads (`exports`, `imports`, `dependencies`, `devDependencies`, `files`, `scripts`).
- The modules a rule opens, at the paths it looks for them (`src/shared/lib/`, `scripts/`), each holding a line or two of valid code: a rule never lints them here, it only finds them. A module the manifest names but the rule never opens (the `exports` of `entry-package/`, a `dist/` build) stays absent.
- A fixture is never a workspace: the root `package.json` globs do not match `packages/oxlint-config/tests/fixtures/`.

## Using one in a suite

A suite builds the root once (`join(import.meta.dirname, '..', '..', 'fixtures', '<fixture>')`) and gives each case a `filename` under it, since the rule finds the package from the file's own path, the nearest ancestor holding a `package.json`. The code of the case is the module's content; it need not match the file on disk.

## The fixtures and the rules that read them

| Fixture             | Rule                                                                          |
| ------------------- | ----------------------------------------------------------------------------- |
| `bundled-package/`  | `house/declared-dependencies`: a package that publishes only its `dist/`      |
| `entry-package/`    | `house/no-re-export`: the `exports` map names the entry modules it exempts    |
| `issuer-directory/` | `house/command-in-issuer-file`: a component folder beside its commands module |
| `layout-package/`   | `house/package-layout`: a package whose own modules sit in the places allowed |
| `service-package/`  | `house/no-service-constructor-imports`: modules that export a service         |

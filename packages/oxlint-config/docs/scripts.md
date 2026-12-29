# Scripts

`--help` gives the usage of `lint:rule` and `lint:fix`. What it does not say:

- **`lint:rule`** lints every workspace package once, whatever the number of rules, since Oxlint's command line cannot switch on one plugin rule alone. The whole workspace takes about two minutes: name the packages the rule touches (`npm run lint:rule -- house/no-throw @microeinhundert/atlas-site`), or run the sweep [in the background](../../../docs/agents/commands-and-permissions.md) with its output in a file.
  - Exemptions apply, so the rule has to be enabled in the configuration first (step 3 of [Adding a rule](adding-a-rule.md)). A project's rule reports in the packages whose configuration enables it.
  - It exits with 1 for a rule that is not known, and with 2 when a lint could not run, as `lint:fix` does.
- **`lint:fix`** repeats fixes and formatting in each named package until nothing changes, since a comment the formatter rewraps can unlock a fix.
  - It exits with 1 when a problem is left, and with 2 when a lint could not run or a file does not parse, which leaves the packages under way fixed in part.
  - It applies suggested fixes too, which can change behavior: review the diff.
- **`house-rules`** is the command line behind the three scripts (`lint-rule`, `lint-fix`, `new-rule`). `house-lint` is a command of its own, since it hands every argument to Oxlint.
- **`house-lint`** is every package's `lint` script. Oxlint prints nothing on success when it detects a coding agent, so the bin ends with one line itself.
  - On a failure it lists the names and modules TypeScript cannot resolve above that line. Repair those first: one missing import brings dozens of `no-unsafe-*` and `effecttsgo(…)` reports with it.
  - With `--fix` it refuses a package with a file Oxlint cannot parse, since fixes on the recovered tree damage the code.
  - A checkout from before the bin existed needs `npm ci` to link it.

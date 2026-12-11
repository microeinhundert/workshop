# @microeinhundert/workspace-checks

## 0.1.0

### Minor Changes

- 5826731: The first release of workspace-checks on npm: the `workspace-checks` command line, which runs the Checks one `workspace-checks.config.ts` places and compares what they find with the repository's baseline (`check`, `baseline sync`, `baseline check`, `config check`, `explain`), the built-in Checks of a workspaces monorepo's structure, the library to write a repository's own Checks with, and `./testing` to test them.

### Patch Changes

- 5826731: The `mention` Check no longer reports a file for citing the configuration files or the baseline workspace-checks reads, such as `workspace-checks.config.ts` or `workspace-checks.baseline.json`, as a mention of a project of the same name, and a Check written in code finds the baseline's path in the check context as `baselineFile`.
- 1efcc14: The README on npm has the same sections as every README of the repository: usage (requirements, install, quick start), documentation and license.

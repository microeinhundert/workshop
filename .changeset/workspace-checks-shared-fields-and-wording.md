---
'@microeinhundert/workspace-checks': patch
---

A Check that reads a workspace's dependency fields reads them in the order `@microeinhundert/workspaces` lists them (dependencies, devDependencies, optionalDependencies, peerDependencies), so the findings of a manifest that names a package in several fields come in that order; the list is no longer copied into the package. A command of git that did not finish says so in the wording shared with the other kits: "had not finished after <time>", or "was stopped by <signal> before it finished". The supported platforms and Node version are read from one table (`src/app/supported-environment.ts`) that a test holds equal to the manifest's `os` and `engines.node`.

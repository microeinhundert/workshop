---
'@microeinhundert/harness-kit': minor
---

The `github` forge adapter's `repository` is optional: without it each forge call asks `gh` for the repository of the working copy it runs in (once per working copy), so one configuration serves many repositories, and a command's `--repo`, `-R` or `GH_REPO` is judged against the repository it names. `pull-request`'s `body` reads the pull request back from the repository the create command printed.

`whoami` reads the signed-in account without a repository, so `config check` passes for a configuration checked outside a working copy, such as a plugin's.

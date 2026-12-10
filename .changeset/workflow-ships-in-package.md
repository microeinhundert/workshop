---
'@microeinhundert/release-kit': minor
---

The reusable workflow ships in the package (`workflow/release-kit.yml`), and a repository calls its own copy, `uses: ./.github/workflows/release-kit.yml`, instead of release-kit's repository by commit, which a caller could not reach while that repository is private. `release-kit setup` writes the copy where it is missing or differs. Each job refuses to run under a workflow file other than the one the installed release-kit ships, and `release-kit check` fails a pull request whose copy is missing or differs. After updating release-kit, run `release-kit setup` and commit the new copy with the update.

---
'@microeinhundert/release-kit': minor
---

`release-kit check` passes a pull request that only raises versions of dependencies a `package.json` already names, or of actions a workflow already uses, without a changeset, so most pull requests of Dependabot need no work. The update ships with the package's next release, and a release run's notice names it until then. To release a security fix at once, add a changeset by hand.

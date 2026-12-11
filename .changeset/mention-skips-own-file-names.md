---
'@microeinhundert/workspace-checks': patch
---

The `mention` Check no longer reports a file for citing the configuration files or the baseline workspace-checks reads, such as `workspace-checks.config.ts` or `workspace-checks.baseline.json`, as a mention of a project of the same name, and a Check written in code finds the baseline's path in the check context as `baselineFile`.

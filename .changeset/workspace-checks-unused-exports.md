---
'@microeinhundert/workspace-checks': patch
---

Add the built-in Check `unused-exports`, which reports an export that no other module imports, or that only tests import. Configuration files and the stories and settings of Storybook count as used.

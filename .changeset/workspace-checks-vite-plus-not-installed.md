---
'@microeinhundert/workspace-checks': patch
---

`vite-plus-pins` reports a repository whose dependencies are not installed as a Violation that names the install (`npm ci --prefix <root>`). Until now the run ended in a bare `NotFound` for vite-plus's `package.json`.

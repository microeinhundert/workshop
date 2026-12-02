# @microeinhundert/typescript-config

The shared TypeScript configurations, which every TypeScript package of the workspace extends; there is no root `tsconfig.json`.

Code that runs in the Workers runtime or the browser checks with `worker.json` (no ambient types); tooling, configuration and tests check with `node.json` (Node.js types). A package that runs in the Workers runtime or the browser checks its sources with `worker.json` and its tests and tooling with `node.json`; every other TypeScript package extends `node.json` only.

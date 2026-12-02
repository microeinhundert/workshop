# @microeinhundert/typescript-config

The Studio's shared TypeScript configurations, which every TypeScript package of the workspace extends; there is no root `tsconfig.json`.

Code that runs in the Workers runtime or the browser checks with `worker.json` (no ambient types); tooling, configuration and tests check with `node.json` (Node.js types). The Site and `@microeinhundert/studio-ui` check their sources with `worker.json` and their tests and tooling with `node.json`; every other TypeScript package extends `node.json` only.

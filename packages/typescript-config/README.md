# @microeinhundert/typescript-config

The shared TypeScript configurations, to extend from a package's own `tsconfig.json`: `base.json`, `worker.json` and `node.json`. It is private; there is no root `tsconfig.json`.

## Usage

Code that leans on no Node.js type, because it also runs elsewhere (in a browser, on Workers) or reaches Node.js through Effect's services alone, checks with `worker.json` (no ambient types); tooling, configuration and tests check with `node.json` (Node.js types). A package of such code checks its sources with `worker.json` and its tests and tooling with `node.json`; every other package extends `node.json` only.

```json
{ "extends": "@microeinhundert/typescript-config/node.json" }
```

## Limits

An Effect language-service suggestion fails the type check on purpose (`ignoreEffectSuggestionsInTscExitCode: false` in `base.json`, for example `effect(preferTypedSchemaDecoder)`, TS377112). Apply the suggestion, as its message says; do not route around it with an untyped API (`Schema.decodeUnknownSync`) or by silencing it.

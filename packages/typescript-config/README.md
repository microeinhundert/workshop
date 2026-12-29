# @microeinhundert/typescript-config

This package contains the shared TypeScript configurations: `base.json`, `portable.json` and `node.json`. The `tsconfig.json` of a package extends one of them. There is no `tsconfig.json` at the repository root. The package is private.

## Usage

```json
{ "extends": "@microeinhundert/typescript-config/node.json" }
```

- **`node.json`** has the types of Node.js. Use it for tooling, configuration and tests, and for the sources of most packages.
- **`portable.json`** has no ambient types. Use it for the sources of a package that uses no Node.js type: code that also runs in a browser, or that reaches Node.js only through Effect's services. The tests and tooling of such a package still use `node.json`.

## Limits

A suggestion of the Effect language service fails the type check (`ignoreEffectSuggestionsInTscExitCode: false` in `base.json`). This is intended. An example is `effect(preferTypedSchemaDecoder)`, TS377112. Do what the message says. Do not silence it, and do not avoid it with an untyped API (`Schema.decodeUnknownSync`).

# @studio/typescript-config

The Studio's shared TypeScript configurations, which every TypeScript package of the workspace extends; there is no root `tsconfig.json`. The package carries the Turborepo tag `config`.

## Exports

| Export                                  | What it is                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@studio/typescript-config/base.json`   | Strict type checking without emit (`noEmit`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, …), `Bundler` resolution with `.ts` extensions in imports, JSX for `remix/component`, and the Effect language service, with its `unstableApiUsage` and `experimentalApiUsage` diagnostics off (`docs/adr/0006-frontend-on-effect-ui-snapshot.md`). |
| `@studio/typescript-config/worker.json` | `base.json` without ambient types (`types: []`), for code that runs in the Workers runtime or the browser.                                                                                                                                                                                                                                                                        |
| `@studio/typescript-config/node.json`   | `base.json` with Node.js types and the ES2025 library and target that Node.js 26 implements, for tooling, configuration and tests.                                                                                                                                                                                                                                                |

The Site (`tsconfig.app.json`) and `@studio/ui` (`tsconfig.app.json`) check their sources with `worker.json` and their tests and tooling with `node.json`; every other TypeScript package extends `node.json` only. A change to these files reruns every dependent `lint`, `test` and `build` (`^transit` in the root `turbo.json`).

## Development

The package holds JSON only and has no tasks of its own; the packages that extend it type-check it.

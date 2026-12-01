# @studio/effect-kit

Primitives the Studio builds from Effect's own parts where Effect has no single one. Each is a module the package's entry names, imported like an Effect module:

```ts
import { LookupTable } from '@studio/effect-kit';
```

The package has no runtime dependency but `effect`. `LookupTable` runs in the browser, the Worker and Node.js; `gzippedSize` and `platformGzip` run in Node.js (`platformGzip` uses `CompressionStream`), and only through the package's full entry: a build that resolves the `browser` condition, as the Site's Worker build through `@cloudflare/vite-plugin` does, gets the browser entry without them; `runProcess` needs a `ChildProcessSpawner`, which only Node.js provides (`@effect/platform-node`), so a browser build, which resolves the `browser` condition of the `exports` map, gets the browser entry (`src/app/effect-kit-browser.ts`), which leaves `runProcess` and `ProcessSignalled` out. It leaves the gzip measurement out too (`gzippedSize`, `platformGzip`, `GzipCompressor`, `GzipFailed`): only build and test tooling measures what a server sends, and the service class and the layer it defines at the top of their modules stay in a bundle even when nothing reads them, 234 B gzipped in the Site's (#990). The Site's `BROWSER_KEPT_OUT` (`apps/site/tooling/vite/browser-bundle.ts`) fails its page and widget builds when any of them comes back. It is tagged `config` in Turborepo's boundaries so that every package but `@studio/oxlint-config` can depend on it: the lint configuration lints this package, so it stays below it and keeps its own tables as annotated tables.

## LookupTable

A static table read by a key that is not a literal. `Record.get` infers its key type from the record, so an exact-key table (`as const`, `satisfies`) rejects a `string` key, and a table annotated as a dictionary loses its keys and the value type of each key. `LookupTable` keeps both and reads by any string.

```ts
const Tone = LookupTable.make({ error: 'red', info: 'blue' }); // keys and values inferred as literals
const Weight = LookupTable.make<Level, number>({ low: 1, high: 3 }); // exhaustive over `Level`, no `satisfies`

Tone.get('info'); // 'blue', total for a key of the table
Tone.lookup(input); // Option of the value, for any string
Tone.isKey(input); // a refinement of the input to the table's keys (Schema.is)
Weight.toEntries(); // [['low', 1], ['high', 3]], every entry in the order it was made
Tone.keys; // a schema of the keys, to decode and narrow at boundaries
```

- `make(entries)` freezes the entries (the top level only: `Object.freeze` is shallow) and infers every key and value as a literal (`const` inference, so nested values have readonly literal types, for the inline object literal the entries must be).
- `make<Key, Value>(entries)` types the table: the entries must have exactly the keys of `Key`, each a `Value`. A missing key, an extra key and a wrong value are type errors for inline entries (a variable skips the excess-key check), and `get` returns `Value`. Use it for a table that has to cover a union; never write `satisfies` or `as` on the entries.
- `make<Entries>(entries)` takes an entries type instead, for an exhaustive table whose value type differs by key (`make<{ readonly count: number; readonly label: string }>({ … })`, or a mapped type over a union): a missing key, an extra key and a wrong value are type errors, and `get` returns the value type of that key.
- An empty table, a string index signature, a template-literal key, an optional key, a number key and a symbol key are rejected at the type level: `get` would not be total, and `Object.keys` reads a number key back as a string.
- A table reads its own entries: `get`, `lookup`, `isKey` and `toEntries` are methods of the table, never functions that take it. They are bound to the table, so each can be passed as a callback (`Array.filter(names, Tone.isKey)`). The table is pipeable (`Tone.pipe(fn)`).
- `isKey` is `Schema.is(table.keys)`, and `lookup` narrows through it before it reads the entries. `keys` is built from the keys at run time, so it is typed as their union and not as a tuple: decode and narrow with it, do not derive schemas from it that need the keys in order. A failed decoding says `Expected "error" | "weight"`, but `keys` has no JSON Schema (Effect exports an opaque declaration without a structural codec as an unconstrained schema, `{}`; its `toCodecJson` annotation would give it one, but the target would be `Schema.Literals` of the run-time keys, a widened array, which Effect documents as unsupported): do not put it in a schema that is exported as JSON Schema, such as an MCP tool's input or output; use `Schema.Literals([…])` there.

`studio/prefer-lookup-table` reports a `const` object literal that is read by a computed key, passed to `Record.get`, `Record.has` or `Object.hasOwn`, or tested with `in`; an object read only by property name stays a plain object. It also reports a `satisfies` or `as` on the entries passed to `LookupTable.make` (also `as const`, and a wrapper on a `const` passed to it), which takes type arguments instead, and entries that are not an object literal: a variable skips the excess-property check, so an extra key compiles and `isKey` narrows to it; pass the entries inline.

## runProcess

Runs a child process to its end and returns its exit code with what it wrote, without a raw handle: the handle is scoped to the call, so interrupting the call stops the process, and standard output and standard error are read to their end at once, so a child that writes more than a pipe holds to either of them is never blocked. It is the one place that calls `ChildProcessSpawner.spawn`; `studio/no-raw-child-process-spawn` bans it elsewhere, also `yield*` of a command, which spawns it, and a command given to an `Effect` function that runs it; the rule's documentation (`packages/oxlint-config/src/app/lint/no-raw-child-process-spawn.ts`) lists what it counts as run and as only held, and allows `ChildProcessSpawner.make` implementations. Where only the exit code or only the output matters, use the service's own helpers (`exitCode`, `string`, `lines`, `streamString`, `streamLines`), which drain what they do not return; a test uses `runProcess` rather than `string` or `lines`, which drop the standard error and the exit code that explain a failing command (the rule reports them under `tests/`).

```ts
const status = runProcess(ChildProcess.make('git', ['status'], { forceKillAfter, stdin: 'ignore' }));
// Effect<ProcessRun, PlatformError | ProcessSignalled, ChildProcessSpawner>
```

- `ProcessRun` is `{ exitCode, stderr, stdout }`; a stream the command does not pipe (`'ignore'`, `'inherit'`) reads as an empty text. What a non-zero exit code means is the caller's to decide.
- It fails with the platform's error when the command cannot be run, and with `ProcessSignalled`, which names the signal (`signal`, such as `'SIGKILL'`, with the platform's error as `cause`) and carries what the process wrote, when a signal ended it. Any other failure of the exit (a lost child, a failed input stream) stays the platform's error.
- It returns when both pipes have closed. A tool that exits and leaves a descendant holding a pipe keeps the call waiting; bound the call with `Effect.timeout`.

## gzippedSize

`gzippedSize(bytes)` is the size of some bytes once gzipped, as a server compresses them for the wire: the Site's widget budget (`@studio/vite-plugins`, provided in `studio-assets.ts`) and the browser tests' performance budget (`RUNTIME` of `apps/browser-tests/src/features/capture/api/specs/node-runtime.ts`) measure their scripts with it. It compresses with the `GzipCompressor` port in context (`src/shared/model/gzip-compressor.ts`) and fails with its `GzipFailed`. `platformGzip`, the adapter's layer (`src/shared/api/platform-gzip.ts`), is the platform's gzip `CompressionStream`, which fails with `GzipFailed` when the stream rejects, keeping the rejection as its never-encoded cause; `gzipCompressorFrom(read)` beside it runs the compression `read` returns, and a test provides a compressor of its own, one that fails included (`Layer.succeed(GzipCompressor, GzipCompressor.of({ compress }))`).

## unindent

Removes the indentation an inline code snippet takes from the code around it, so a multi-line template literal is indented with that code instead of continuing at column 0.

```ts
const script = unindent`
  #!/bin/sh
  cd '${folder}'
  echo done
`; // "#!/bin/sh\ncd '…'\necho done"
```

- It drops the first line when it is empty and the last line when it holds only spaces and tabs, then removes the indentation the other lines share. Blank lines do not count, nor does a first line with text, which stays as it is. The result has no trailing line break.
- Interpolated values (`UnindentValue`: strings, numbers, booleans, big integers) keep their own lines as they are; a line that opens with a value counts with the indentation before it.
- It reads the template's escapes as a template literal does: `\\n` is a backslash and an `n`, `\`` a backtick.
- `unindent(text)` unindents a text in the same way.

`studio/require-unindent` reports a multi-line template literal with a line at column 0 that is not tagged `unindent`; `@studio/oxlint-config`, which this package lints with and so cannot depend on, indents its snippets where the indentation does not matter.

## The repository's agent resources are checked here

`tooling/agents/` holds two checks of files the repository keeps for its agents, which no other package owns, run with this package's tests:

- `tests/tooling/agents/primitive-map.test.ts` checks the Effect playbook's [primitive map](../../.agents/skills/effect/references/primitive-map.md) that `effect-auditor` searches with: every module it names exists in the installed packages and is exported, and every command it shows is a single read-only `grep`, `find` or `sed -n`, so the map fails when an Effect upgrade renames or removes a module.
- `tests/tooling/agents/mcp-servers.test.ts` checks that `.mcp.json` (Claude Code) and `.codex/config.toml` (Codex) declare the same MCP servers with the same addresses, commands and arguments.

This package's `turbo.json` adds the primitive map, `.mcp.json` and `.codex/config.toml` to the inputs of `test` and `test:coverage`, so the checks rerun when one of them changes.

## Every package's coverage script passes its arguments on

Every workspace package's `test:coverage` script is `STUDIO_COVERAGE=true vp test`, and its `vite.config.ts` turns the coverage on (`coverage.enabled`) with `COVERAGE` of `@studio/oxlint-config/coverage-run`, which reads `STUDIO_COVERAGE`, so the arguments after `npm run test:coverage --` (`run <files>`, `<files>`, `--run`, `--coverage.include=<file>`) read as they would after `vp test`; a script ending in a flag (`vp test --coverage`) takes a trailing `run` as that flag's value or a file filter. `tests/tooling/workspace/coverage-scripts.workspace.test.ts` reads every package manifest the root `package.json`'s `workspaces` name and fails on a script of any other form (`isOpenCoverageScript`, `tooling/workspace/coverage-scripts.ts`). This package's `turbo.json` adds those manifests to the inputs of `test` and `test:coverage`, so the test reruns when one changes.

## ServerOnlyCause

The schema of the `cause` field of a failure class (`Schema.TaggedError`): the underlying error, kept for diagnostics only. It never encodes, so the message of a foreign error a failure wraps cannot reach a client over RPC or MCP, and a decoded failure carries none. The Site's `FAILURE_FIELDS`, the finder's failures and the failures of `@studio/ui` share this one codec.

```ts
class ClipboardRefused extends Schema.TaggedError<ClipboardRefused>()('ClipboardRefused', { cause: ServerOnlyCause }) {}
```

## Adding a module

1. Write it in `src/shared/lib/<module>.ts`, exporting what the module is named for: a namespace-like value (`LookupTable`) or the function and the types it takes and returns (`runProcess`, `ProcessRun`); its failure classes go in a `<concern>-failures.ts` module beside it (`ProcessSignalled` in `process-failures.ts`).
2. Name what it exports once in `src/app/effect-kit.ts`, the package's entry, which the `exports` map points `.` at, and in `src/app/effect-kit-browser.ts` too unless it runs only in Node.js or only in build and test tooling (`tests/app/effect-kit-browser.test.ts` lists what the browser entry leaves out).
3. Test it in `tests/shared/lib/<module>.test.ts`; the package keeps 90% of its lines, branches and functions (`npm run test:coverage`).

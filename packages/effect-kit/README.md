# @microeinhundert/effect-kit

Primitives built from Effect's own parts where Effect has no single one. Each is a module the package's entry names, imported like an Effect module:

```ts
import { LookupTable } from '@microeinhundert/effect-kit';
```

The package has no runtime dependency but `effect`. `LookupTable` runs in the browser, the Worker and Node.js; `runProcess` needs a `ChildProcessSpawner`, which only Node.js provides (`@effect/platform-node`), so a browser build, which resolves the `browser` condition of the `exports` map, gets the browser entry (`src/app/effect-kit-browser.ts`), which leaves `failClosedTeardown`, `ownProcessId`, `runBoundedProcess`, `runProcess`, `signalProcess`, `streamProcessLines`, `PROCESS_GRACE`, `WRITE_GRACE` and the process failures out. A project's build check can fail when either comes back. It is tagged `config` in Turborepo's boundaries so that every package but `@microeinhundert/oxlint-config` can depend on it: the lint configuration lints this package, so it stays below it and keeps its own tables as annotated tables.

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

`house/prefer-lookup-table` reports a `const` object literal that is read by a computed key, passed to `Record.get`, `Record.has` or `Object.hasOwn`, or tested with `in`; an object read only by property name stays a plain object. It also reports a `satisfies` or `as` on the entries passed to `LookupTable.make` (also `as const`, and a wrapper on a `const` passed to it), which takes type arguments instead, and entries that are not an object literal: a variable skips the excess-property check, so an extra key compiles and `isKey` narrows to it; pass the entries inline.

## runProcess

Runs a child process to its end and returns its exit code with what it wrote, without a raw handle: the handle is scoped to the call, so interrupting the call stops the process, and standard output and standard error are read to their end at once, so a child that writes more than a pipe holds to either of them is never blocked. It and `streamProcessLines` are the only places that call `ChildProcessSpawner.spawn`; `house/no-raw-child-process-spawn` bans it elsewhere, also `yield*` of a `ChildProcess.make` command (a call or a tagged template, in place or bound to a `const`), which spawns it; a command given to an `Effect` function that runs it is not followed (`packages/oxlint-config/README.md`, "What the rules leave out on purpose"); the rule allows `ChildProcessSpawner.make` implementations. Where only the exit code or only the output matters, use the service's own helpers (`exitCode`, `string`, `lines`, `streamString`, `streamLines`), which drain what they do not return; a test uses `runProcess` rather than `string` or `lines`, which drop the standard error and the exit code that explain a failing command (the rule reports them under `tests/`).

```ts
const status = runProcess(ChildProcess.make('git', ['status'], { forceKillAfter, stdin: 'ignore' }));
// Effect<ProcessRun, PlatformError | ProcessSignalled, ChildProcessSpawner>
```

- `ProcessRun` is `{ exitCode, pid, stderr, stdout }`; `pid` is the process's id, which is also its process group's id (the spawner starts a command as the leader of its own group, except on Windows), so `kill -- -<pid>` signals what it started; a stream the command does not pipe (`'ignore'`, `'inherit'`) reads as an empty text. What a non-zero exit code means is the caller's to decide.
- It fails with the platform's error when the command cannot be run, and with `ProcessSignalled`, which names the signal (`signal`, such as `'SIGKILL'`, read from the handle's `exitStatus`) and carries what the process wrote, when a signal ended it. A failure to observe the exit (a lost child, a failed input stream) stays the platform's error.
- It returns when both pipes have closed. A tool that exits and leaves a descendant holding a pipe keeps the call waiting; bound the call with `runBoundedProcess`.

## runBoundedProcess

`runProcess` under a deadline, with one closed outcome: the `ProcessRun` when the process exited, or a `ProcessUnfinished` failure whose `reason` is a tagged union, so a caller maps the four ways a command does not finish in one place, with its own error type and wording.

```ts
const run = runBoundedProcess(ChildProcess.make('git', args, { forceKillAfter: PROCESS_GRACE, stdin: 'ignore' }), Duration.seconds(10));
// Effect<ProcessRun, ProcessUnfinished, ChildProcessSpawner>

run.pipe(
  Effect.mapError((error) =>
    Match.value(error.reason).pipe(
      Match.tag('ProcessNotStarted', ({ message }) => …), // the command could not be run
      Match.tag('ProcessLost', ({ message }) => …), // it started, but its end or output could not be observed
      Match.tag('ProcessSignalled', ({ signal }) => …), // a signal ended it; stdout and stderr are kept
      Match.tag('ProcessTimedOut', ({ after }) => …), // still running at the deadline
      Match.exhaustive,
    ),
  ),
);
```

- The unfinished outcome is in the error channel, so the success stays a `ProcessRun` and "what does exit code N mean" stays the caller's `if`; the reason classes are `Schema.TaggedError`s joined in a `Schema.Union`, as the repository's other failures with reasons are, and `ProcessUnfinished.message` words it (`had not ended after 10 seconds`).
- `unfinishedReport(tool, reason)` words the four reasons in plain words as `{ message, output }` (`output` is what a signalled process printed), for a caller that only wraps them in its own failure class; a caller with its own wording (a fix per reason) maps the reasons itself. It runs in the browser too.
- Never bound `runProcess(…)` with `Effect.timeout`, `Effect.timeoutOption` or `Effect.timeoutOrElse` yourself: `house/prefer-run-bounded-process` reports a `runProcess` call piped into or passed to one of them (a process held in a variable first is not followed; write `runBoundedProcess`).
- At the deadline the process is stopped and, if it ignores `SIGTERM`, killed after the command's `forceKillAfter`; the call ends only then. The grace is the command's own option (`house/require-child-process-force-kill` asks for it on every command, and the spawner reads it there); `PROCESS_GRACE` (one second) is the default to give it, and `WRITE_GRACE` (five seconds) the one for a command whose stop must not cut off a write it has begun (a push, a publish, a lockfile, a tool that flushes files); no other value is given (`house/require-process-grace-constant` reports it in `src`, tests, tooling and scripts; `@microeinhundert/oxlint-config` cannot import this package and is exempt), instead of a constant per module.

## streamProcessLines

Starts a command and streams the lines of its standard output and standard error as they are written, handing the started process's id to `onSpawn` before the first line is read: `runProcess` returns `pid` only once the process has ended, which a long-running server never does, so a caller that must record the process (or its group, which it leads) at its start uses this. The process is scoped to the stream, so ending or interrupting the stream stops it, and a failure of `onSpawn` fails the stream and stops the process. Its command is a `ChildProcess.StandardCommand` (a piped command starts its processes apart, so one id is no group's), and one with `detached: false` dies with a defect before it is started, since the id is handed over as the group's. Like `runProcess` it spawns through `ChildProcessSpawner.spawn`, which `house/no-raw-child-process-spawn` allows only here and in `run-process.ts`.

```ts
const lines = streamProcessLines(command, (pid) => record(pid));
// Stream<string, PlatformError | E, ChildProcessSpawner | R>
```

## signalProcess

Signals a process, or the process group it leads (`group: true`, the negative id `kill -- -<id>` takes), with `'SIGKILL'`, `'SIGTERM'` or the `'probe'`, which sends nothing and only finds out whether the target exists, without a `kill` subprocess. It never fails and returns `'delivered'`, `'gone'` (no such process or group, `ESRCH`) or `'refused'` (any other failure, such as a missing permission: the target may be alive, so a caller that must not act on a live target treats it as alive). Like `ownProcessId` it reads the `process` global (`ownProcessId` and this module are the two that do), through a local declaration of the member it needs.

## ownProcessId

The id of this process, as an `Effect<number>`: the id a process it starts reads as its parent's (`$PPID`, `process.ppid`). The `process` global is restricted by `eslint/no-restricted-globals` and no Effect API gives the id, so `src/shared/lib/own-process-id.ts` reads it (as does `signal-process.ts`, for `process.kill`), through a local declaration of the one member it needs (the sources are type-checked without Node's types). Like `runProcess` it runs only in Node.js, so the browser entry leaves it out.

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
- It reads the template's escapes as a template literal does: `\\n` is a backslash and an `n`, ``\` `` a backtick. A `\n` is a line break, which in a multi-line template starts a line at column 0 and so cancels the unindent: `house/no-line-break-escape-in-unindent` reports it (and `\r`) there, asking for `\\n`.
- `unindent(text)` unindents a text in the same way.

`house/require-unindent` reports a multi-line template literal with a line at column 0 that is not tagged `unindent`; `@microeinhundert/oxlint-config`, which this package lints with and so cannot depend on, indents its snippets with their code and passes them to `unindented` of its `src/shared/lib/rule-scaffold.ts`; `unindent` keeps the indentation of the lines relative to each other, so a generated source is tagged like any other snippet.

## provideBuilt

`provideBuilt(layer)` gives an effect what a layer builds: `effect.pipe(provideBuilt(layer))` builds the layer with `Layer.buildWithScope` in a scope of its own (`Effect.scopedWith`) that lasts as long as the effect, provides the built services with `Effect.provideContext` and releases the layer when the effect ends. A `Scope` the effect itself requires stays in its requirements and is the caller's, so a resource the effect acquires is released by the caller's scope, not by `provideBuilt`. It is the form for code below the composition root (a function, a test, a test helper), where `Effect.provide(layer)` is refused (`effecttsgo/strict-effect-provide`, `house/no-bare-layer-provide`). The services the layer does not provide stay in the effect's requirements, and a failure of the layer is the effect's failure. It runs in the browser and the Worker too.

## ServerOnlyCause

The schema of the `cause` field of a failure class (`Schema.TaggedError`): the underlying error, kept for diagnostics only. It never encodes, so the message of a foreign error a failure wraps cannot reach a client over RPC or MCP, and a decoded failure carries none. A package's failures share this one codec.

```ts
class ClipboardRefused extends Schema.TaggedError<ClipboardRefused>()('ClipboardRefused', { cause: ServerOnlyCause }) {}
```

## Adding a module

1. Write it in `src/shared/lib/<module>.ts`, exporting what the module is named for: a namespace-like value (`LookupTable`) or the function and the types it takes and returns (`runProcess`, `ProcessRun`); its failure classes go in a `<concern>-failures.ts` module beside it (`ProcessSignalled` in `process-failures.ts`).
2. Name what it exports once in `src/app/effect-kit.ts`, the package's entry, which the `exports` map points `.` at, and in `src/app/effect-kit-browser.ts` too unless it runs only in Node.js or only in build and test tooling (a module that runs only in Node.js starts with the line `// @node-only: <why>`, and `tests/app/effect-kit-browser.test.ts` finds such modules with `markedFiles` of `@microeinhundert/workspaces` and leaves what the entry exports from them out of the browser entry, so a Node.js-only export needs that one line).
3. Test it in `tests/shared/lib/<module>.test.ts`; the package keeps 90% of its lines, branches and functions (`npm run test:coverage`).

## failClosedTeardown

The `Runtime.Teardown` of a command line whose exit code is read as an answer (0 passed, 1 refused, 2 could not tell): 0 on success, the code a failure names with Effect's `Runtime.errorExitCode` marker, and 2 for everything else. `Runtime.defaultTeardown` ends a usage error of `effect/cli` with 1 and a bare help request with 0, which such a caller reads as "refused" and "passed"; here a `CliError` is 2 whatever its marker says, as are a defect, an interruption and a failure that names no code, while an interruption annotated with `Runtime.InterruptExitCode` ends with that code. Pass it as the `teardown` of `NodeRuntime.runMain`.

## matchesAnyGlob

`matchesAnyGlob(globs)(path)`: whether a slash-separated path matches at least one of the globs, which are compiled once with Effect's `Glob` and `dot: true`, so `*` and `**` also see names that start with `.` (`.github/**` covers `.github/workflows/ci.yml`; a `**` segment spans any number of segments, none included).

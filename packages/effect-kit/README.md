# @microeinhundert/effect-kit

Primitives built from Effect's own parts where Effect has no single one: a table read by any string, child-process helpers, a failure `cause` that never reaches a client, template indentation, the parts of a command line that any program can use and a few smaller helpers. What belongs to a configurable kit, with its configuration file and its bin, is [`@microeinhundert/kit-foundation`](../kit-foundation/README.md)'s. The package is private, and its only runtime dependency is `effect`.

## Usage

Import what you need from the entry, as you would an Effect module:

```ts
import { LookupTable } from '@microeinhundert/effect-kit';

const Tone = LookupTable.make({ error: 'red', info: 'blue' });

Tone.lookup('info'); // Option.some('blue')
```

A browser build resolves the `browser` condition of the `exports` map and gets an entry without the process and command-line helpers (`AnswerRecord`, `answering`, `failWithoutAnswer`, `NoVerdict`, `failClosedTeardown`, `ownProcessId`, `runBoundedProcess`, `runProcess`, `signalProcess`, `streamProcessLines`, `unfinishedReport`, `PROCESS_GRACE`, `WRITE_GRACE` and the process failures), since a child process needs a `ChildProcessSpawner`, which only Node.js provides (`@effect/platform-node`). A module whose exports run only in Node.js starts with the line `// @node-only: <why>`, and the browser entry leaves its exports out; `tests/app/effect-kit-browser.test.ts` fails, naming the marker, when the two differ.

## Reference

### Build inputs

`hashSources([{ root, source: 'src' }])` reads files and directories through Effect's `FileSystem`, `Path` and `Digest` services. Each line contains a SHA-256 digest, two spaces and the file path relative to its root. Give each file a distinct path. Missing inputs fail the operation. Pass a reader as the second argument when a build uses only part of a file.

`changedSource(built, current)` returns the first added, removed or edited path in lexical order, or `Option.none()` when the records agree. Both functions belong to the Node entry.

### Deadline

`deadlineAfter(limit)` is the `Deadline` of work that starts now, and `timeLeft(deadline)` how long it still has, zero from the moment it has passed, for work whose one limit covers several steps:

```ts
const planned = Effect.gen(function* () {
  const deadline = yield* deadlineAfter(Duration.minutes(20));

  yield* prepare;
  const left = yield* timeLeft(deadline);

  return yield* Effect.timeoutOption(plan, left);
});
```

`forAtMost(limit)` ends a schedule once the limit has gone by since its run began, for a wait that polls; each run has the whole limit:

```ts
const waited = Effect.retry(findReport, Schedule.spaced(Duration.millis(50)).pipe(forAtMost(Duration.seconds(10))));
```

All count on the monotonic clock, so a time of day that is set forward or back neither cuts the work short nor gives it longer (`Schedule.upTo({ duration })` and `Schedule.during` read the time of day). A deadline holds for the process and the clock it was made on alone. Whether the time a suspended machine sleeps counts depends on the runtime. A deadline another process reads is a time of day, and one step alone takes `Effect.timeout`. Both entries hold it.

### DigitsNumberSchema

A whole number of at least 0 written as decimal digits, as a program prints a count, a process id or a time: `Schema.decodeOption(DigitsNumberSchema)('42')` is `Option.some(42)`. `Number.parse` and `Schema.FiniteFromString` read their text as `Number()` does and take `0x2A`, `4.2e1` and `42.` for the same number; here only digits pass, up to the largest number that is exact. It is in both entries.

### Folder walks

- `filesBelow(folder, isWalked?)` gives the files below a folder, however deep, by their path from it with `/` between its parts. It neither follows nor finds a symbolic link, so it stays in the folder and never loops, and passes over an entry whose name `isWalked` refuses without reading it. An entry that is gone since its folder was listed counts as not there.
- `filesAndLinksBelow(folder, isWalked?)` gives the symbolic links too, each by its own path, for a caller that clears a folder.
- `folderEntries(folder, isListed?)` lists one folder with the own type of each entry. The platform's `readDirectoryEntries` may answer `Unknown`; here no entry is.

All three work on any `FileSystem` and are in both entries; `house/no-untyped-folder-walk` asks for them.

### isJsonArray and isJsonObject

`isJsonArray(value)` and `isJsonObject(value)`: whether a `Schema.Json` value, or the `undefined` a missing key reads as, is an array or an object. An array and `null` are no object. Use them wherever code walks a JSON value: `Array.isArray` without a type argument leaves the readonly array in what is left where it answers no, and `Predicate.isObject` narrows to a record of unknown values. To read a key, lift the value, `Option.liftPredicate(value, isJsonObject)`, and pass it to `Record.get`, which refuses the `Schema.JsonObject` that an `if` narrows to.

Both look at the outermost value alone, since a `Schema.Json` holds JSON all the way down; a value typed `unknown` is decoded with `Schema.Json` first. Both are in both entries, and `house/prefer-json-guard` reports a copy of either.

### LookupTable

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

- `make(entries)` freezes the entries (the top level only) and infers every key and value as a literal.
- `make<Key, Value>(entries)` types the table: the entries must have exactly the keys of `Key`, each a `Value`. A missing key, an extra key and a wrong value are type errors for inline entries, and `get` returns `Value`. Use it for a table that has to cover a union; never write `satisfies` or `as` on the entries.
- `make<Entries>(entries)` takes an entries type instead, for an exhaustive table whose value type differs by key (`make<{ readonly count: number; readonly label: string }>({ … })`): `get` returns the value type of that key.
- An empty table, a string index signature, a template-literal key, an optional key, a number key and a symbol key are rejected at the type level: `get` would not be total.
- `get`, `lookup`, `isKey` and `toEntries` are bound to the table, so each can be passed as a callback (`Array.filter(names, Tone.isKey)`). The table is pipeable.
- `keys` is typed as the union of the keys, not as a tuple: decode and narrow with it, and do not derive schemas from it that need the keys in order. It has no JSON Schema, so do not put it in a schema that is exported as JSON Schema (an MCP tool's input or output); use `Schema.Literals([…])` there.

`house/prefer-lookup-table` reports a `const` object literal that is read by a computed key, passed to `Record.get`, `Record.has` or `Object.hasOwn`, or tested with `in`, and a `satisfies` or `as` on the entries of `LookupTable.make`. The entries must be an inline object literal: a variable skips the excess-key check.

### runProcess

Runs a child process to its end and returns its exit code with what it wrote, without a raw handle. The handle is scoped to the call, so interrupting the call stops the process, and standard output and standard error are read to their end at once, so a child that writes more than a pipe holds is never blocked.

```ts
const status = runProcess(ChildProcess.make('git', ['status'], { forceKillAfter, stdin: 'ignore' }));
// Effect<ProcessRun, PlatformError | ProcessSignalled, ChildProcessSpawner>
```

- `ProcessRun` is `{ exitCode, pid, stderr, stdout }`. `pid` is also the id of the process group the process leads (except on Windows), so `kill -- -<pid>` signals what it started. A stream the command does not pipe reads as an empty text. What a non-zero exit code means is the caller's to decide.
- It fails with the platform's error when the command cannot be run, and with `ProcessSignalled`, which names the signal (such as `'SIGKILL'`) and carries what the process wrote, when a signal ended it.
- `runProcess(command, onSpawn)` runs `onSpawn` with the id of the process once it has started, for a caller that needs it while the process runs. A failure of it fails the call and stops the process. Keep it short: nothing the process writes is read before it ends, so it must not wait for the process.
- It returns when both pipes have closed. A tool that exits and leaves a descendant holding a pipe keeps the call waiting; run it with `runBoundedProcess` and `{ readUntil: 'exit' }`.
- `house/no-raw-git-command` bans starting git or `gh` anywhere but through `@microeinhundert/git`.
- `house/no-raw-child-process-spawn` bans `ChildProcessSpawner.spawn` and running a `ChildProcess.make` command elsewhere, and the service's own `exitCode`, whose failure does not say that a signal ended the process. Where only the output matters, use the service's helpers `string` and `lines`; a test uses `runProcess`, since those drop the standard error and the exit code that explain a failing command.

### runBoundedProcess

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

- The unfinished outcome is in the error channel, so the success stays a `ProcessRun`. `ProcessUnfinished.message` words it (`had not finished after 10 seconds`).
- At the deadline the process is stopped and, if it ignores `SIGTERM`, killed after the command's `forceKillAfter`; the call ends only then. `PROCESS_GRACE` (one second) is the value to give it, and `WRITE_GRACE` (five seconds) the one for a command whose stop must not cut off a write it has begun (a push, a publish, a lockfile). `house/require-process-grace-constant` accepts no other value, and `house/require-child-process-force-kill` asks for one on every command.
- It reads both outputs to their end, so a process that exits and leaves a child holding a pipe is stopped at the deadline as unfinished. For a command the caller did not choose (a project's formatter, linter or test command), which may leave one behind, pass `{ readUntil: 'exit' }` as the third argument: the exit of the process then ends the run, with everything it wrote. Reading goes on after the exit while output still arrives and stops once an output has been quiet for a quarter of a second, or two seconds after the exit where the other program goes on writing.
- What a process read so left in its process group (a background job of a script) is stopped before the call ends; only a program in a group of its own, as a daemon has, runs on. The pipe that one holds may keep the caller's event loop alive, so a command line that reads so ends its process itself, with `exitProcess` of `@microeinhundert/kit-foundation`.
- Several runs that share one deadline are each given the time left until it (`timeLeft`), and none is started once that is zero, since a deadline of zero may start the command before it stops it.
- Do not bound `runProcess(…)` with `Effect.timeout` yourself: `house/prefer-run-bounded-process` reports it.

### unfinishedReport

`unfinishedReport(tool, reason)` words the four reasons of a `ProcessUnfinished` in plain words as `{ message, output }` (`output` is what a signalled process printed), for a caller that only wraps them in its own failure class. A caller with its own wording maps the reasons itself.

### streamProcessLines

Starts a command and streams the lines of its standard output and standard error as they are written, handing the started process's id to `onSpawn` before the first line is read. It is for a process whose lines matter while it runs, such as a server's. It says nothing of how the process ended; `runProcess` does.

```ts
const lines = streamProcessLines(command, (pid) => record(pid));
// Stream<string, PlatformError | E, ChildProcessSpawner | R>
```

- The process is scoped to the stream, so ending or interrupting the stream stops it. A failure of `onSpawn` fails the stream and stops the process.
- The command is a `ChildProcess.StandardCommand`. A command with `detached: false` dies with a defect before it is started, since the id is handed over as the group's.

### signalProcess

Signals a process, or the process group it leads (`group: true`), with `'SIGKILL'`, `'SIGTERM'` or `'probe'`, which sends nothing and only finds out whether the target exists, without a `kill` subprocess. It returns `'delivered'`, `'gone'` (no such process or group) or `'refused'` (any other failure, such as a missing permission: the target may be alive, so a caller that must not act on a live target treats it as alive). It fails with `ProcessIdRefused`, signalling nothing, for an id the system would take for another target: 0 or less, or 1 for a group, by which it means the caller's own group or every process the caller may signal.

### ownProcessId

The id of this process, as an `Effect<number>`: the id a process it starts reads as its parent's.

### unindent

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
- It reads the template's escapes as a template literal does: `\\n` is a backslash and an `n`. A `\n` is a line break, which in a multi-line template starts a line at column 0 and so cancels the unindent: `house/no-line-break-escape-in-unindent` reports it (and `\r`), asking for `\\n`.
- `unindent(text)` unindents a text in the same way.

`house/require-unindent` reports a multi-line template literal with a line at column 0 that is not tagged `unindent`.

### provideBuilt

`effect.pipe(provideBuilt(layer))` gives an effect what a layer builds. The layer is built in a scope of its own that lasts as long as the effect and is released when the effect ends. A `Scope` the effect itself requires stays in its requirements and is the caller's. The services the layer does not provide stay in the effect's requirements, and a failure of the layer is the effect's failure. It is the form for code below the composition root (a function, a test, a test helper), where `Effect.provide(layer)` is refused (`effecttsgo/strict-effect-provide`, `house/no-bare-layer-provide`). It runs in the browser and the Worker too.

### ServerOnlyCause

The schema of the `cause` field of a failure class (`Schema.TaggedError`): the underlying error, kept for diagnostics only. It never encodes, so the message of a foreign error a failure wraps cannot reach a client over RPC or MCP, and a decoded failure carries none.

```ts
class ClipboardRefused extends Schema.TaggedError<ClipboardRefused>()('ClipboardRefused', { cause: ServerOnlyCause }) {}
```

### failClosedTeardown

The `Runtime.Teardown` of a command line whose exit code is read as an answer (0 passed, 1 refused, 2 could not tell): 0 on success, the code a failure names with Effect's `Runtime.errorExitCode` marker, and 2 for everything else. `Runtime.defaultTeardown` ends a usage error of `effect/cli` with 1 and a bare help request with 0, which such a caller reads as "refused" and "passed"; here a `CliError` is 2 whatever its marker says, as are a defect, an interruption and a failure that names no code, while an interruption annotated with `Runtime.InterruptExitCode` ends with that code. Pass it as the `teardown` of `NodeRuntime.runMain`.

Two cases it cannot see from the outcome alone:

- **A built-in flag.** `Command.run` ends as a success for `--help`, `--version` and `--completions` before any handler runs, and for `--wizard` when the user declines to run the command it built, so the teardown reads 0, "passed". Record each answer with `AnswerRecord` (below), which turns a run that answered nothing into `NoVerdict`, exit code 2.
- **A verdict that printed its own report.** A command whose refusal is its verdict prints the report itself and fails with a failure class that sets `Runtime.errorExitCode` to its code and `Runtime.errorReported` to `false`, so the runtime does not print it a second time (`LintReported` in `packages/oxlint-config/src/features/lint-runs/lib/package-lint-failures.ts`).

### AnswerRecord

Whether a command of a command line whose exit code is a verdict has answered. Wrap each command's handler in `answering`, which records the answer before it runs, and the `Command.run` in `failWithoutAnswer`, which fails with `NoVerdict` (exit code 2, its message printed once on standard error) where the run ended as a success without an answer: a built-in flag skipped the command.

```ts
const checkCommand = Command.make('check', flags, (input) => answering(check(input)));

Command.run(rootCommand, { version }).pipe(failWithoutAnswer, Effect.provide(AnswerRecord.layer), NodeRuntime.runMain({ teardown: failClosedTeardown }));
```

A handler's own failure stays its answer, and a usage error never reaches a handler, so `failClosedTeardown` ends both as before.

### matchesAnyGlob

`matchesAnyGlob(globs)(path)`: whether a slash-separated path matches at least one of the globs, which are compiled once with Effect's `Glob` and `dot: true`, so `*` and `**` also see names that start with `.` (`.github/**` covers `.github/workflows/ci.yml`; a `**` segment spans any number of segments, none included).

### thrownError

`thrownError(thrown)`: what a thrown value says of itself where it is an error, as an `Option` of `{ message, name }`, none for any other value. It never throws, where `Predicate.isError` does on a value that refuses to be looked at, such as a revoked proxy, and the two texts are read already, so no getter of the error runs later: use it wherever a `catch` or a handler of defects asks what foreign code threw. An error that throws for whoever reads its name or message, or gives no text for one, is none. `house/no-predicate-is-error` asks for it. It is in both entries.

### thrownText

`thrownText(thrown)`: what a thrown value says, for the message of the failure a `catch` or a handler of defects makes of it. An error gives its name and message (`TypeError: no such field`), a text stays as it is, and any other value reads as `Formatter.format` of `effect` writes it (`{"code":"ENOENT"}`). It never throws, where the global `String` does on an object without a prototype. An error's `cause` is left out: keep the thrown value itself in the failure's `cause` field (`ServerOnlyCause`), which `house/no-discarded-failure-cause` asks of a `catch`. `house/no-stringified-thrown-value` reports `String(cause)` in such a handler. It is in both entries.

### causeProblem

`causeProblem(cause)`: what went wrong in a few words, for the `problem` of a log line or the sentence of a message, from the failure or defect behind it. An error gives its name and message, then in parentheses what its message does not say: what it holds as `cause=` (the defects of an Effect `Cause`, five at most, a Schema's issue, or the system's error behind a `PlatformError`) and its own fields (`CallRefused: the token has expired (kind=auth)`). Any other value reads as `Formatter.format` writes it, cut at 300 characters. It never throws, whatever foreign code threw. `thrownText` leaves all but the name and message out, for a failure that keeps the thrown value in its own `cause`. It is in both entries.

### systemFailure

`systemFailure({ cause, method, module, pathOrDescriptor })`: the `PlatformError` of a call of Node's own that Effect has no service for, from what the call threw, for the `catch` of an `Effect.tryPromise`. Its reason carries the tag that Effect's own services for Node give the error's `code` (`EACCES` and `EPERM` are `PermissionDenied`, `ENOENT` is `NotFound`), or `Unknown` for any other code and for a value without one, and the `syscall` the error names, so a caller tells a missing permission from a busy file as it does for a call of `FileSystem`. A `description` is optional. It is in the Node entry alone. `house/no-unknown-system-error-tag` reports the tag `'Unknown'` written out beside such a `cause` in its place.

```ts
const stats = Effect.tryPromise({
  catch: (cause) => systemFailure({ cause, method: 'statfs', module: 'FileSystem', pathOrDescriptor: folder }),
  try: () => statfs(folder),
});
```

### crashReporterFor

`crashReporterFor(isExpected)`: makes what reports the crashes of a cause to Effect's `ErrorReporter`, for work in the background that nobody else hears of. Effect makes a failure a defect too where a finalizer crashed after it, and puts it before the crash; where `isExpected` knows that failure, it is only logged by its tag, as the warning `failure_before_crash`, and the crash alone is reported. A failure that was made a crash on purpose is reported. It is in both entries.

```ts
const reportCrash = crashReporterFor(Schema.is(InstallFailure));

work.pipe(Effect.tapCauseIf(Cause.hasDies, reportCrash));
```

## Development

Contributor notes, including how to add a module, are in [`AGENTS.md`](AGENTS.md).

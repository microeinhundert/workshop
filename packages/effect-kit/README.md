# @microeinhundert/effect-kit

Primitives built from Effect's own parts where Effect has no single one: a table read by any string, child-process helpers, a failure `cause` that never reaches a client, template indentation, the parts of a command line that any program can use and a few smaller helpers. What belongs to a configurable kit, with its configuration file and its bin, is [`@microeinhundert/kit-foundation`](../kit-foundation/README.md)'s. The package is private, and its only runtime dependency is `effect`.

## Usage

Import what you need from the entry, as you would an Effect module:

```ts
import { LookupTable } from '@microeinhundert/effect-kit';

const Tone = LookupTable.make({ error: 'red', info: 'blue' });

Tone.lookup('info'); // Option.some('blue')
```

A browser build resolves the `browser` condition of the `exports` map and gets an entry without what runs only in Node.js, such as the process and command-line helpers. A module of those starts with the line `// @node-only: <why>`.

## Reference

Every export is documented where it is declared (`src/shared/lib/`), and house rules report the code that one of them should replace. What follows are those whose use takes more than their signature.

### LookupTable

A static table read by a key that is not a literal. `Record.get` infers its key type from the record, so an exact-key table (`as const`, `satisfies`) rejects a `string` key, and a table annotated as a dictionary loses its keys and the value type of each key. `LookupTable` keeps both and reads by any string.

```ts
const Tone = LookupTable.make({ error: 'red', info: 'blue' }); // keys and values inferred as literals
const Weight = LookupTable.make<Level, number>({ low: 1, high: 3 }); // exhaustive over `Level`, no `satisfies`

Tone.get('info'); // 'blue', total for a key of the table
Tone.lookup(input); // Option of the value, for any string
Tone.isKey(input); // a refinement of the input to the table's keys
Tone.keys; // a schema of the keys, to decode and narrow at boundaries
```

- Write the entries as an inline object literal, without `satisfies` or `as`: a variable skips the excess-key check.
- `keys` has no JSON Schema, so do not put it in a schema that is exported as one (an MCP tool's input or output); use `Schema.Literals([…])` there.

### runProcess and runBoundedProcess

`runProcess(command)` runs a child process to its end and returns its exit code with what it wrote. `runBoundedProcess(command, limit)` does so under a deadline and fails with one `ProcessUnfinished`, whose `reason` says which of four ways the command did not finish.

- Give each command a `forceKillAfter`: `PROCESS_GRACE`, or `WRITE_GRACE` for one whose stop must not cut off a write it has begun (a push, a publish, a lockfile).
- Both return when both pipes have closed. For a command the caller did not choose (a project's formatter, linter or test command), which may leave a child holding a pipe, use `runBoundedProcess` with `{ readUntil: 'exit' }`. That pipe may keep the caller's event loop alive, so a command line that reads so ends its process itself, with `exitProcess` of `@microeinhundert/kit-foundation`.
- Several runs that share one deadline are each given the time left until it (`timeLeft`), and none is started once that is zero, since a deadline of zero may start the command before it stops it.

### AnswerRecord

For a command line whose exit code is a verdict. A built-in flag (`--help`, `--version`) skips the command and ends as a success, which a caller reads as "passed". Wrap each command's handler in `answering`, which records the answer, and the `Command.run` in `failWithoutAnswer`, which fails with `NoVerdict` (exit code 2) where the run ended without one. `failClosedTeardown` ends every failure that names no exit code with 2:

```ts
const checkCommand = Command.make('check', flags, (input) => answering(check(input)));

Command.run(rootCommand, { version }).pipe(failWithoutAnswer, Effect.provide(AnswerRecord.layer), NodeRuntime.runMain({ teardown: failClosedTeardown }));
```

A command whose refusal is its verdict prints the report itself and fails with a class that sets `Runtime.errorExitCode` to its code and `Runtime.errorReported` to `false`, so the runtime does not print it a second time.

### unindent

Removes the indentation an inline snippet takes from the code around it:

```ts
const script = unindent`
  #!/bin/sh
  cd '${folder}'
  echo done
`; // "#!/bin/sh\ncd '…'\necho done"
```

Interpolated values keep their own lines as they are. It reads escapes as a template literal does: a `\n` starts a line at column 0 and so cancels the unindent, so write `\\n` for a backslash and an `n`.

### causeProblem

`causeProblem(cause)` says in a few words what went wrong, for the `problem` of a log line or the sentence of a message: an error's name and message, then what its message does not say (`CallRefused: the token has expired (kind=auth)`). `thrownText(thrown)` gives the name and message alone, for a failure that keeps the thrown value in its own `cause`, whose schema is `ServerOnlyCause`. Neither ever throws, whatever foreign code threw.

## Development

Contributor notes, including how to add a module, are in [`AGENTS.md`](AGENTS.md).

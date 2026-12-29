# @microeinhundert/effect-kit

This package contains small helpers made of Effect's own parts, for cases where Effect has no single part. Examples are a table that any string can read, child processes, and the parts of a command line. For a tool with a configuration file and a bin, use [`@microeinhundert/kit-foundation`](../kit-foundation/README.md). The package is private. Its only runtime dependency is `effect`.

## Usage

Import what you need from the entry, as from an Effect module:

```ts
import { LookupTable } from '@microeinhundert/effect-kit';

const Tone = LookupTable.make({ error: 'red', info: 'blue' });

Tone.lookup('info'); // Option.some('blue')
```

A browser build uses the `browser` condition of the `exports` map. That entry leaves out what runs only in Node.js, such as the helpers for processes and command lines. A module that runs only in Node.js starts with the line `// @node-only: <why>`.

## Reference

Each export is documented where it is declared (`src/shared/lib/`). House rules report code that one of the exports must replace. This section covers the exports that need more than their signature.

### LookupTable

A static table that you read with any string. `Record.get` takes the type of its key from the record. Thus a table with exact keys (`as const`, `satisfies`) rejects a `string` key. A table with a dictionary type loses its keys and the value type of each key. `LookupTable` keeps both.

```ts
const Tone = LookupTable.make({ error: 'red', info: 'blue' }); // keys and values inferred as literals
const Weight = LookupTable.make<Level, number>({ low: 1, high: 3 }); // exhaustive over `Level`, no `satisfies`

Tone.get('info'); // 'blue', total for a key of the table
Tone.lookup(input); // Option of the value, for any string
Tone.isKey(input); // a refinement of the input to the table's keys
Tone.keys; // a schema of the keys, to decode and narrow at boundaries
```

- Write the entries as an inline object literal, without `satisfies` or `as`. A variable skips the check for excess keys.
- `keys` has no JSON Schema. Do not put it in a schema that is exported as JSON Schema, such as the input of an MCP tool. Use `Schema.Literals([…])` there.

### runProcess and runBoundedProcess

`runProcess(command)` runs a child process to its end. It returns the exit code and the output. `runBoundedProcess(command, limit)` does the same with a deadline. If the command does not finish, it fails with `ProcessUnfinished`, whose `reason` is one of four.

- Give each command a `forceKillAfter`. Use `PROCESS_GRACE`, or `WRITE_GRACE` for a command that must finish a write (a push, a publish, a lockfile).
- Both functions return when both pipes are closed. A command that you did not choose can leave a child that keeps a pipe open. Examples are the formatter, linter or test command of a project. For these, use `runBoundedProcess` with `{ readUntil: 'exit' }`.
- With `{ readUntil: 'exit' }`, the open pipe can keep your event loop alive. The command line must then end its own process, with `exitProcess` of `@microeinhundert/kit-foundation`.
- If several runs share one deadline, give each run the time that is left (`timeLeft`). Do not start a run when that time is zero, because the command can start before it is stopped.

### AnswerRecord

Use this for a command line whose exit code is a verdict. A built-in flag (`--help`, `--version`) skips the command and ends with success. A caller reads that as "passed".

- `answering` wraps the handler of each command and records the answer.
- `failWithoutAnswer` wraps the `Command.run`. If the run ended without an answer, it fails with `NoVerdict` (exit code 2).
- `failClosedTeardown` ends every failure that names no exit code with 2.

```ts
const checkCommand = Command.make('check', flags, (input) => answering(check(input)));

Command.run(rootCommand, { version }).pipe(failWithoutAnswer, Effect.provide(AnswerRecord.layer), NodeRuntime.runMain({ teardown: failClosedTeardown }));
```

A command whose refusal is its verdict prints the report itself. It then fails with a class that sets `Runtime.errorExitCode` to its code and `Runtime.errorReported` to `false`. Without the second setting, the runtime prints the failure again.

### unindent

Removes the indentation that an inline snippet gets from the code around it:

```ts
const script = unindent`
  #!/bin/sh
  cd '${folder}'
  echo done
`; // "#!/bin/sh\ncd '…'\necho done"
```

The lines of an interpolated value do not change. `unindent` reads escapes as a template literal does. A `\n` starts a line at column 0, and that cancels the unindent. Write `\\n` for a backslash and an `n`.

### causeProblem

`causeProblem(cause)` says in a few words what went wrong, for a log line or a message. It gives the name and the message of the error, then what the message does not say: `CallRefused: the token has expired (kind=auth)`.

`thrownText(thrown)` gives only the name and the message. Use it for a failure that keeps the thrown value in its own `cause` with the schema `ServerOnlyCause`. Neither function throws, whatever value it gets.

## Development

Contributors read [`AGENTS.md`](AGENTS.md).

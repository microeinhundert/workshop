# Node.js programs: command lines, scripts and child processes

The parts are `@microeinhundert/kit-foundation`'s (the failure reports, `exitingTeardown`, `withFixLine`) and `@microeinhundert/effect-kit`'s (`failClosedTeardown`, `AnswerRecord`, `runProcess`); their JSDoc says what each does. This file says which program needs which, and why.

## The entry point

- **A command line** has one `cli.ts` in `src/app/` that runs an `effect/cli` tree. A subcommand is one module, `src/app/cli/<name>-command.ts`, that wires a `features/<slice>/lib/` function and holds no logic.
  - **One command line per workspace.** Every task of it is a subcommand, never a second entry beside `cli.ts`: what a script starts from the workspace's `src/` is one, while a generator or a build step lies in `scripts/` or `tooling/`. A wrapper that hands its arguments to another tool (`house-lint`) has no tree, and is `src/app/<name>.ts`.
  - **One name.** The `bin` of the manifest and the root `Command.make` name it the same. Check that no dependency has a command of that name (`ls node_modules/.bin`): hence `house-storybook`. After a change of a `bin`, `npm ci` links it.
  - **It is called by that name**: bare in a script of a manifest, `npx --no-install <name>` everywhere else, since plain `npx` downloads a stranger's package where the install lacks ours. A document names the npm script instead where one wraps the command. Only the commit hook starts it by its path, because it meets installs older than itself.
  - The `command-lines` Check holds all of this but the calls in TypeScript.
- **A bare script** (a generator, a step in `tooling/`) takes no arguments and has no `Command`, is called by the scripts of its own manifest alone, and never named `cli.ts`; another workspace runs that script (`npm run -s <script> --prefix <folder>`). It runs `program.pipe(Effect.provide(layer), NodeRuntime.runMain())`; its default report suits a caller that reads the exit code and the terminal.
- **`runMain` reports on standard output**, where the default logger writes. A program whose standard output is a protocol, or whose caller reads standard error alone (a Claude Code hook), therefore passes `disableErrorReporting: true` and reports itself with `withFailureReport`, `withLayerFailureReport` and `LOGS_ON_STANDARD_ERROR` merged into the layer.
  - `effecttsgo/strict-effect-provide` wants the provide right before `runMain`, so the reporter sits inside it and never sees the layer's build; `withLayerFailureReport` reports that, which would otherwise end the program in silence.
  - `Command.run` prints the help of an invocation it refuses on standard output too. A tree that answers JSON merges a `CliOutput.layerPresenter` that moves it (a `refusal-presenter.ts` shows how).
  - Its test reads each stream by itself: one that joins them passes whichever stream the text is on.
- **`runMain` ends the process only after a signal or with a code other than 0.** After a success, a timer or socket of foreign code (a configuration module, a plugin) keeps the process alive; on another code it exits at once and cuts off what a slow pipe has not taken. `exitingTeardown(teardown, exitProcess)` ends it on every code once both outputs have flushed.
- **An exit code read as a verdict** needs `failClosedTeardown`, since `defaultTeardown` ends a bare help request with 0. The built-in flags `--help`, `--version` and `--completions` still end as a success before any handler runs, so wrap each handler in `answering` and the `Command.run` in `failWithoutAnswer`.
- **Reading `process`** where Effect has no API: `globalThis.process`, exempted with its reason, never `import … from 'node:process'`. Node's ESM facade reads every property of `process` as the module links, `process.stdin` included (`syncExports`, verified on Node 26.13.1), so a bin started with a standard input whose getter throws dies with exit 1 before its code runs, and a hook that should block with 2 fails open.

## Failures

- A failure a person or an agent reads has a `message` (what is wrong), a `fix` (the step that clears it) and `[CliError.userMessage]` as `withFixLine(this)`, so `Command.run` prints it once. Nothing prints it by hand. A test asserts that it reached standard error once.
- A failure of another package or the platform is mapped, where it enters, into one of the command line's own.
- `Runtime.errorReported = false` with a `Runtime.errorExitCode` is only for a command that printed its own report: a verdict, a child's exit code passed on, a run that answered nothing (`NoVerdict`) or a pass-through wrapper.
  - `house-lint` is such a wrapper: it reads `Stdio.args` raw and builds no `Command`, which would refuse every flag it does not define, such as Oxlint's `--fix`.

## Flags and commands

- A rule across several flags is `Command.validate(check)`, which runs before the handler with defaults applied. Failing with a `CliError` shows the help; any other failure does not.
- A layer one command needs is `Command.provide(command, layer)`, which is built only when that handler runs (read in the source, not promised by the documentation).
- A flag that repeats is `Flag.atLeast(0)` on the single flag.
- A value that starts with a minus and is no plain number (`--camera -7.6,2.1,2.8`) does not arrive after a space: the lexer reads it as a flag, and `--since -h` even prints the help and succeeds. The flag's description says to write `--camera=-7.6,2.1,2.8`, and a test reads the refusal, so that a change of the lexer shows.
- A command is tested with `Command.runWith(command, { version })(args)`, with `CliOutput.defaultFormatter({ colors: false })` as the `CliOutput.Formatter`, since `turbo.json` passes `FORCE_COLOR` through, and its own standard input with `Effect.provideService(Stdio.Stdio, Stdio.make({ … }))`.

## Child processes

- Run one with `runProcess`, one with a time limit with `runBoundedProcess`, and read lines while it runs with `streamProcessLines`. They read both outputs to the end at once: a pipe nobody reads fills and blocks the child, and whether a raw handle is drained is a question of data flow that no lint rule can answer.
- `git` and `gh` start only through `@microeinhundert/git`.
- `stdin` defaults to a pipe nobody closes, so a child that reads it blocks. Set `'ignore'` where it reads nothing.
- `env` replaces the inherited environment unless `extendEnv: true` stands beside it. Without `PATH`, a test that spawns `node` hangs to its timeout instead of failing at the spawn.
- `ChildProcess.make(command, args?, options?)` tells its forms apart by whether the second argument is an array.
- A command that receives `ChildProcess.pipeTo` has its `stdin` replaced only where `to` is absent or `'stdin'`.

## Files

- Walk a folder with `filesBelow` or `folderEntries` of effect-kit. `stat` follows a symbolic link: it fails on a dangling one, leaves the folder through another and loops on one to an ancestor.
- Data that a finished program leaves for another process is compared by the time of day, never by a monotonic reading, which means nothing outside the process that took it.

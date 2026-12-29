# The reading of a command line

Part of the [`@microeinhundert/harness-kit` documentation](../AGENTS.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** `readCommandLine(input)` gives a configuration's own Policy the commands the line of a Bash call runs, each with its program, its arguments, its folder and what it stands behind, and the files the line's redirections write. What the line does not tell is an `Option.none`, never a guess. [ADR 0047](../../../docs/adr/0047-harness-kit-exports-its-reading-of-a-command-line.md) records the shape and what was left out.

## A Policy of one's own reads a line with one call

`readCommandLine` takes the `HookInput` a Policy's `run` gets and never fails. It answers with a `CommandLineReading`: `commands`, `writes` and `isComplete`. A call of any other tool or event gives a complete reading of nothing, so a Policy needs no check of its own before it asks.

The start of the line comes from the call: its folder is the `cwd` of a `PreToolUse` call, and its home folder the `HOME` of the hook. The `cwd` of a call that ran (`PostToolUse`, `PostToolUseFailure`) is where it left the shell, from which nothing tells where it started, so its commands have a folder only from the first `cd` to an absolute path on.

## The reading says only what is certain

The kit has three readings of one line, all by the shell parser's one traversal:

- **As it is written** (`screenedLine`), for a note about a command's words.
- **The shells it may leave**, beside it, for a guard that refuses what either finds (`main-checkout-commands`).
- **What the line itself tells** (`certainWalk`), which only `readCommandLine` uses. A value, a folder or a written path that not every shell the line may leave agrees on is none, and neither is one that bash and zsh read apart: `$B:refs/heads/main`, or an argument with an unquoted `$X` in it after the line set `IFS` to a character of that argument.

The first two each take a line the way the kit's Policies need it, and answer more than they know. A Policy of someone else cannot know which way that is, so it gets the third: a note rests on facts alone, and a refusal can refuse what is none too.

The parser's README holds what the reading does and does not follow ([What the line itself tells](../../shell-syntax/README.md#what-the-line-itself-tells)). The docs site's page on writing a Policy says the same in a user's words; a change to one is a change to both.

## A line that cannot be read says so

`isComplete` is false where the line, or a script it runs, is no complete command (a quote left open). What was read of it stays in the reading.

A reading runs under one meter (`readingMeter`, as `main-checkout-commands`): 30 million units of work and 3 seconds. A line past it gives an empty reading that is not complete, and so does one the engine cannot hold or the parser stops on. Nothing found until then is kept, since a walk that ended early has not met what would make a folder unknown. The debug log names the reason (`command_line_unread`).

A line of 100,000 characters, or of 10,000 commands, takes about half a second. The cost grows with the length of the line, and the units end it at about 16,000 commands.

The process keeps each reading by its start and its line, so the Policies of one hook call share one reading and its 3 seconds.

## The parser stays off the hook path

A configuration that imports `readCommandLine` loads no parser: `read-command-line.ts` loads `line-reader.ts`, and with it the parser's chunk, on the first Bash call a Policy asks about ([A hook call loads only what answering it needs](bin.md#a-hook-call-loads-only-what-answering-it-needs)).

`command-line-reading.ts` names no type of the parser, so the parser can change its tree and its lists without a change of the kit's public surface. `certain-line.ts` is the one place that turns the one into the other.

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                                | Where                                                     |
| ----------------------------------- | --------------------------------------------------------- |
| The export                          | `src/features/command-line/lib/read-command-line.ts`      |
| Its shape                           | `src/features/command-line/model/command-line-reading.ts` |
| Bounds, limits and defects          | `src/features/command-line/lib/line-reader.ts`            |
| From the parser's walk to the shape | `src/features/command-line/model/certain-line.ts`         |
| The meter                           | `src/shared/lib/reading-meter.ts`                         |

### Files named on this page

| Symbol               | File                                                                |
| -------------------- | ------------------------------------------------------------------- |
| `readCommandLine`    | `src/features/command-line/lib/read-command-line.ts`                |
| `CommandLineReading` | `src/features/command-line/model/command-line-reading.ts`           |
| `screenedLine`       | `src/shared/model/screened-commands.ts`                             |
| `readingMeter`       | `src/shared/lib/reading-meter.ts`                                   |
| `certainWalk`        | the parser package, `src/features/invocation/model/certain-walk.ts` |

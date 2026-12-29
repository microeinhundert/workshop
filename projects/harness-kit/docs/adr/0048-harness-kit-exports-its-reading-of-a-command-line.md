# harness-kit exports what a command line itself tells, in a shape of its own

- Status: accepted
- Date: 2026-12-28
- Issues: #3339; builds on [0011](0011-shell-syntax-is-hand-written-on-effect-process.md) and [0032](0032-native-permissions-replace-the-command-screening.md)

## Context

A configuration may hold Policies of its own, and many of them are about a shell command. The kit reads a Bash line with its shell parser; a Policy of one's own had the line as a text and nothing else. So this repository's configuration reads lines with patterns, one set for each Policy, and the last one drafted carried 218 lines that split a line into commands, words and folders again, and stopped at the first subshell, loop or substitution.

The parser is a private package. Its tree and its lists of commands change with the Policies of the kit that need them, and they answer the questions of those Policies: what the line says as it is written, and every shell it may leave, for a guard that refuses what either finds.

A published export is hard to take back: every configuration that uses it breaks with it.

## Decision

The kit exports one function and three types.

```ts
readCommandLine: (input: HookInput) => Effect<CommandLineReading>;

interface CommandLineReading {
  commands: readonly LineCommand[];
  isComplete: boolean;
  writes: readonly Option<string>[];
}

interface LineCommand {
  args: readonly CommandWord[];
  folder: Option<string>;
  program: Option<string>;
  wrappers: readonly string[];
}

interface CommandWord {
  text: string;
  value: Option<string>;
}
```

- **It takes the call, not a text.** The folder a line starts in depends on the event: the `cwd` of a call about to run is where it starts, that of a call that ran is where it ended. A caller that passed a text and a folder would have to know that, and one that got it wrong would get a wrong folder and no error.
- **It says what is certain, and says where it does not know.** A folder, a program, an argument and a written file are each an `Option`, none where the line does not tell. That is a reading of its own in the parser (`certainWalk`): what every shell the line may leave agrees on. The two readings the kit's Policies use answer more than they know, each in the way its Policy needs.
- **An argument has two sides.** `value` is what the program gets and what a rule compares; `text` is what the line wrote and what a message shows. A word without a value may stand for several arguments or for none, so no position after one is certain, which the docs say.
- **It never fails.** A line it cannot read whole is `isComplete: false`, a field a rule that refuses must look at. A failure in the error channel would have made each Policy handle one, or let its fail mode answer for a line that is only long.
- **The cost is the kit's.** The parser loads on the first Bash call a Policy asks about, a reading ends after 3 seconds, and the Policies of one call share one.
- **The types are the kit's own.** None of the parser's is named, so the parser stays private and free to change.

### What is left out

Each of these can be added later as a field without breaking a configuration, once one needs it:

- **The environment of a command**, and the assignments in front of it.
- **Where a command stands in the text** (spans), and how the commands are joined (pipes, `&&`).
- **The words of a wrapper** (`-u root` of `sudo`): only its name is given.
- **Whether a command runs on another host**, as a field: its folder is none, and it stands behind `ssh`.
- **Which command writes which file**, and the files a redirection reads.
- **The files a program writes by itself** (`tee log`, `sed -i`). The kit reads some for `new-file`, from tables of programs that no public contract should freeze.
- **A line that is no Bash call**, given as a text.
- **Why a line is not complete.** The debug log says it where nothing was read.

## Considered options

- **Export the parser package.** Rejected: its syntax tree and its walks would be the contract, and each change of them a major release of the kit.
- **Export `screenedLine`, which the kit's own notes read.** Rejected: it takes the line as written, so it gives `/tmp` for the folder after `false || cd /tmp`, and a pattern such as `*.ts` as if it were the argument. That is right for a note on `sed -i`, and a guess for anyone else.
- **Give every folder and value a word may have**, as the second reading does. Rejected: a rule that says something of a line needs one answer, and a rule that refuses can refuse what is none. A list of possible values reads as complete, and it is not.
- **An unknown value as the line's text with a mark.** Rejected: a rule that forgets the mark compares `$DIR` as if it were a folder. With an `Option` the type checker asks.
- **A matcher in the configuration** (`{ program: 'git', args: ['push'] }`) instead of a function. Rejected: Claude Code's permission rules already match commands by text, and a Policy is written for what no table says.

## Consequences

- The shape is under semantic versioning. A new field, or an answer where there was none before, is a minor or a patch: a configuration that handles `none` handles both. Removing or renaming a field, a field that becomes an `Option`, one command given twice, or a value that means something else is a major, with the way over in its changeset.
- A reading that was wrong is fixed in a patch, though a Policy may answer otherwise after it. A `Some` that is no fact is a defect of the kit.
- A command read is no security boundary (ADR 0032). An agent can write a line the reading does not follow: a script file, `find -exec`, an alias. The docs say so and send a rule that must hold to the permission rules and the sandbox.
- The parser carries a third reading of a line, with a cost for each change of the other two.
- A line of 100,000 characters takes about half a second in the hook, where a pattern takes a tenth of it. A Policy that asks about one program looks for its name in the command first.

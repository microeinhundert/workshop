# @microeinhundert/harness-kit-shell-syntax

A hand-written POSIX shell parser on Effect: a syntax tree of Schema classes with source spans, and the commands a shell command line would run. It knows shell semantics only; git's options, tool tables and policies stay with its callers. The package is private and not published ([ADR 0011](../../docs/adr/0011-shell-syntax-is-hand-written-on-effect-process.md), [ADR 0013](../../docs/adr/0013-harness-kit-is-published-from-the-monorepo.md)).

## Usage

```ts
import { invocations, parse } from '@microeinhundert/harness-kit-shell-syntax';

const result = parse('sudo git push');
const commands = invocations(result.script, { cwd: process.cwd(), environment: {} });
```

## Reference

The entry, `src/app/shell-syntax.ts`, names the whole public API; the types and their comments say what each export gives. This is what a caller has to know beyond them.

### A result may be only a part

- Text the parser cannot read completely gives `Partial` with what it recovered, so a guard can fall back to the raw text and say so.
- A `Partial` with a `stop` reads as a line that runs nothing: the engine or a defect of the parser ended the parse. A guard refuses such a line, and one whose walk has `stops`.
- A walk, unlike a parse, throws where a line exceeds what the engine holds; `engineLimit(cause)` tells that from a defect. No caller may take a walk that threw for a line that runs nothing. A parse deep in a walk can throw as well, where the call stack has no room left to tell of the stop.

### Three readings of a line

- **As it is written** (`invocations`, `fileRedirections`, `commandLineWalk`): one shell, in which every part of the line runs, one after another. `D=/srv; false || D=/tmp; ls "$D"` reads `/tmp`.
- **The shells it may leave** (`possibleWalk`): up to sixteen shells at once, with and without each part that may not run. It may know less than the first reading (a folder that two shells give up), so read alone it could let a command pass. A guard judges it beside `commandLineWalk`, never in its place, and refuses what either finds.
- **What the line itself tells** (`certainWalk`): only what every such shell agrees on, in bash and in zsh; the rest is none, never a guess. It is for a reader that says something of a line rather than refuse it.

### What a line may cost

A short line may cost any amount to read: a variable that doubles, a script nested in scripts, heredocs in substitutions. A caller that must answer in time gives `parse`, the walks and `unwrap` one meter (`makeMeter`). Past a bound all of them end at once with a part, and only the meter says so (`limitReached`): a guard refuses such a line, whatever was found in it. Without a meter a line is read whatever it costs.

## Limits

`possibleWalk` is no complete account of what a shell may do, and `certainWalk` leaves out the same. They do not follow:

- a move behind `time`, a program or option held in a variable (`$GO`, `git $IN_SRV log`), an alias, and zsh's own forms: `chdir`, `noglob cd`, `cd -q`, `cd old new`, `repeat`, `hash -d`, and the last command of a pipe, which zsh runs in the current shell;
- the script of a `trap` or of `find -exec`, a script a substitution prints, a placeholder (`xargs -I{}`), and a substitution in backticks where backticks read as text;
- what a call of a function does beside moving the shell: a variable it sets, a function it defines, a call of one defined after it that moves;
- a second run of a loop's body, a move that fails before `;`, `HOME=/srv cd`, an assignment to `PWD` or `CDPATH`, the numbered entries of `pushd`, and an assignment that reads another of the same command (`A=/srv B=$A`);
- a script fed to a shell that also has an operand (`bash -s x <<'E'`, `bash - <<'E'`), one that comes through more than one pipe (`cat <<E | tee x | sh`), and one `printf` writes behind a format (`printf '%s\n' 'git log' | sh`);
- a folder from a glob or braces (`cd /sr*`, `cd {/srv,}`), a group whose own redirection fails, and the folder of a wrapper that is attached to its option (`env --chdir=/srv`) or that runs a script (`env -C /srv sh -c '…'`).

A wrapper is read by the options its grammar knows, so behind an unknown option with a value (`xargs -J %`) that value reads as the program.

## Development

The gates are the workspace's own (`npm run test --workspace=@microeinhundert/harness-kit-shell-syntax`); see [`AGENTS.md`](AGENTS.md), which holds the rules for code that reads a line.

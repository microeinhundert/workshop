# @microeinhundert/harness-kit-shell-syntax

This package is a POSIX shell parser on Effect. It gives a syntax tree of Schema classes with source spans, and the commands that a line of shell would run. It knows only the shell. The options of git, tables of tools and policies belong to its callers. The package is private.

The parser is written by hand. A quoting library such as `shell-quote` knows no heredocs, substitutions, wrappers or folders. A full Bash grammar in WebAssembly makes the start of every hook slow.

## Usage

```ts
import { invocations, parse } from '@microeinhundert/harness-kit-shell-syntax';

const result = parse('sudo git push');
const commands = invocations(result.script, { cwd: process.cwd(), environment: {} });
```

## Reference

`src/app/shell-syntax.ts` lists the whole public API. The types and their comments say what each export gives. A caller must also know the rules below. In them, a **guard** is a caller that refuses dangerous lines.

### A result may be only a part

- If the parser cannot read the whole text, it gives `Partial` with the part that it read. A guard can then use the raw text and say so.
- **A `Partial` with a `stop` looks like a line that runs nothing.** The engine or a defect of the parser ended the parse. A guard must refuse such a line. It must also refuse a line whose walk has `stops`.
- **A walk can throw**, if a line exceeds what the engine can hold. `engineLimit(cause)` tells this from a defect. Never treat a walk that threw as a line that runs nothing.
- A parse deep in a walk can throw too, if the call stack has no space left to report the stop.

### Three readings of a line

- **As it is written** (`invocations`, `fileRedirections`, `commandLineWalk`): one shell runs every part of the line in sequence. `D=/srv; false || D=/tmp; ls "$D"` reads `/tmp`.
- **All shells that are possible** (`possibleWalk`): up to sixteen shells at once, with and without each part that may not run. This reading can know less than the first one, for example a folder that two shells do not agree on. Alone, it can let a dangerous command pass. A guard uses it together with `commandLineWalk` and refuses what either finds.
- **Only what is certain** (`certainWalk`): what all these shells agree on, in bash and in zsh. The rest is none, never a guess. Use it to describe a line, not to refuse one.

### What a line may cost

A short line can take very long to read. Examples are a variable that doubles, a script nested in scripts, and heredocs in substitutions. If a caller must answer in time, it gives one meter (`makeMeter`) to `parse`, the walks and `unwrap`.

At the limit, all of them end with a part of the result. Only the meter shows this (`limitReached`). A guard must refuse such a line, whatever was found in it. Without a meter, there is no limit.

## Limits

`possibleWalk` does not cover everything that a shell can do. `certainWalk` has the same gaps. They do not follow:

- **Changes of folder in special forms:**
  - behind `time`, in an alias, or in a program or option that a variable holds (`$GO`, `git $IN_SRV log`);
  - in zsh: `chdir`, `noglob cd`, `cd -q`, `cd old new`, `repeat`, `hash -d`, and the last command of a pipe, which zsh runs in the current shell;
  - a folder from a glob or braces (`cd /sr*`, `cd {/srv,}`);
  - `HOME=/srv cd`, an assignment to `PWD` or `CDPATH`, and the numbered entries of `pushd`;
  - a change of folder that fails before `;`.
- **Scripts in other commands:**
  - the script of a `trap` or of `find -exec`, and a script that a substitution prints;
  - a placeholder (`xargs -I{}`), and a substitution in backticks where backticks read as text;
  - a script for a shell that also has an operand (`bash -s x <<'E'`, `bash - <<'E'`);
  - a script that comes through more than one pipe (`cat <<E | tee x | sh`);
  - a script that `printf` writes with a format (`printf '%s\n' 'git log' | sh`).
- **Functions, loops and groups:**
  - what a function call does except a change of folder: a variable that it sets, a function that it defines, or a call of a function that is defined later and changes the folder;
  - the second run of the body of a loop;
  - a group whose own redirection fails.
- **Assignments** that read another assignment of the same command (`A=/srv B=$A`).
- **Wrappers:** the folder of a wrapper that is joined to its option (`env --chdir=/srv`), or that runs a script (`env -C /srv sh -c '…'`).

The parser reads a wrapper by the options in its grammar. If an unknown option has a value (`xargs -J %`), the parser reads that value as the program.

## Development

Contributors read [`AGENTS.md`](AGENTS.md), which has the rules for code that reads a line.

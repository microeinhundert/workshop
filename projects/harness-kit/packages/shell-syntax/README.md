# @microeinhundert/harness-kit-shell-syntax

A hand-written POSIX shell parser on Effect: a syntax tree of Schema classes with source spans, and the commands a shell command line would run. It knows shell semantics only; git's options, tool tables and policies stay with its callers. The package is private and not published ([ADR 0011](../../docs/adr/0011-shell-syntax-is-hand-written-on-effect-process.md), [ADR 0013](../../docs/adr/0013-harness-kit-is-published-from-the-monorepo.md)).

## Usage

```ts
import { invocations, parse } from '@microeinhundert/harness-kit-shell-syntax';

const result = parse('sudo git push');
const commands = invocations(result.script, { cwd: process.cwd(), environment: {} });
```

## Reference

Its entry names the whole public API; the types give the signatures. The exports come first, then the guarantees a caller can rely on.

### Parsing

- `parse(source, { backticks })` gives one `ParseResult`: `Parsed`, or `Partial` with its `SyntaxFailure`s. Its `script` is the syntax tree, made of `Schema.TaggedClass` nodes (`Script`, `Statement`, `SimpleCommand`, `Word` and the rest), each with the `Span` of its text, exact also inside a backtick pair. `backticks: 'text'` reads backticks as plain text, which keeps backticked prose in a commit message inert at the cost of a real backtick substitution.
- The tree is a codec: `Schema.fromJsonString(ParseResult)` encodes and decodes a result with no services.
- `wordText(word)` gives the text of a word after quote removal; an expansion or substitution keeps its source text (`$HOME`, `$(date)`).
- `isExpandedWord(word)` tells whether a word holds an expansion or substitution (`$X`, `$(…)`, a backtick), inside double quotes too: a word with none is passed on as its text (`'$X'`, `\$X`). `holdsExpansion(parts)` tells it for some word parts.
- `wordValue(word, lookup)` gives the text a word expands to when every part is text as written or a plain `$name` or `${name}` the lookup knows, and a leading unquoted `~` (alone or before `/`) expands to the lookup's `HOME`. It answers none for anything else: a substitution, an arithmetic expansion, an array value, a parameter expansion with an operator (`${d/a/b}`, `${#d}`, `${!d}`) or a variable the lookup does not know.
- `programName(path)` gives the last segment of a path, the name of the program (`bash` for `/bin/bash`).

### Walking the tree

- `allPipelines(script)` gives every pipeline of a script and of the scripts it nests (compound commands, substitutions), in the order they appear.
- `nestedScripts(command)` gives the scripts a command nests: those of the substitutions in its words, then those of its body (a group, a branch, a loop, a function).
- `wordScripts(word)` gives the scripts of the command and process substitutions of one word, inside double quotes, a parameter's braces and arithmetic too.
- `commandWords(command)` gives the words a command holds itself, outside the scripts it nests: its words, assignment subscripts and values, a `for` list, the arithmetic of `((…))` and of a C-style `for`, a `case` subject and patterns, and the words of its redirections (`redirectionWords`: a target, a here-string, the body of an unquoted heredoc). A caller that scans words relies on this list being complete.

### Commands a line would run

- `invocations(script, { cwd, environment })` gives the commands the text would run, as `effect/process` `ChildProcess` commands, each with the `Wrapper`s it hides behind (outermost first), the `Span` of its segment, its words with whether each expands (`WalkedWord`), and whether it runs on a remote host (`remote`: a command of the script `ssh host` or `parallel -S host` runs). A pipe whose commands all run as commands of their own is one `PipedCommand`; `|&` pipes standard error too.
- `fileRedirections(script, { cwd, environment })` gives the files the text redirects to or from (`> out`, `2>> log`), each with the target, the folder its command runs in and its absolute path when the walk knows both. It follows `cd` as `invocations` does and counts those of compound commands (`{ …; } > out`), of substitutions, and of the scripts of `sh -c`, `eval` and the like. Heredocs, here-strings, a `>&` onto a descriptor (`2>&1`) and a redirection on a remote host name no file; `remote` tells the last from a local redirection whose folder the walk lost.
- `commandLineWalk(script, { cwd, environment })` walks the line once and gives `invocations`, `redirections` and `derived`: the scripts its wrappers run, parsed again (`sh -c`, `eval`, a heredoc, here-string, pipe or process substitution into a shell, and the other wrappers below), each with its syntax tree, the wrappers that led to it and whether it runs on a remote host (`ssh host …`, `parallel -S host`), where no file of this one is written.
- `possibleWalk(script, { cwd, environment })` walks the line through the shells it may leave and gives the same lists, a command once for each folder it may run in, with `ends`, the folders the line may leave the shell in. A guard judges it beside `commandLineWalk`, never in its place ("The line as written, and the shells it may leave", below, with what it does not follow).
- `certainWalk(script, { cwd, home }, meter)` walks the line for what is certain of it, whatever a part of it does as it runs: the commands (`words`, each with its text as written and its one value, the `folder` and the `wrappers`), the `redirections`, `partial`, whether a script the line runs could be read only in part, and `stops`, as `commandLineWalk` gives them, both of a script on a remote host too. What the line does not tell is none, never a guess: a reader that says something of a line, rather than refuse it, reads this one ("What the line itself tells", below).
- `unwrap(argv)` takes the wrappers off one command's words: the command that runs, the wrappers, the environment and folder they set, and whether it runs as a command, a script given as a string or a shell reading its input.
- `readArguments(words, grammar)` reads an argument list under a grammar made with `argumentGrammar(valueOptions, forms)`: its options in the order written, with their values, and its operands. A `--` ends the options, and an option the grammar does not know is an option without a value. The forms are off by default and turned on one by one: a value attached to a short option (`-XPATCH`), clusters of short options (`-Av`), the first operand ending the options (a subcommand), and, in clusters, the options whose value only their own word carries (`ownValue`, a pattern such as `/^i.*/u` for `sed -ni.bak`). `optionsNamed(options, names)` picks the options with the given names.
- `liveText(result)` gives the text a line runs as code, for scans that read text rather than commands.
- `requireCommandLine(command)` writes a command back as a POSIX command line that runs it, quoted with `CommandLine.join`: each command with its `NAME=value` environment (after `env -i` when it replaces the inherited one), `(cd dir && …)` for its folder, and a pipe of standard error or another descriptor as a redirection onto the pipe. It fails for what no command line can say: a word with a NUL character, a variable name no shell can assign, and a pipe into a descriptor other than standard input. Parsing the line it writes for any words gives the words back.
- `displayCommand(command)` writes a command's words for a message, quoted with `CommandLine.display`, which never fails: redacted words read `<redacted>` and control characters are escaped. It shows what runs, not where: no folder or environment.
- `SHELLS` lists the shells whose `-c` and input the walk reads, and `isParallelSource(word)` tells the words (`:::`, `::::`, `:::+`, `::::+`) after which `parallel` takes the arguments it hands its command.

### Unreadable text gives a partial result, not a throw

Text the parser cannot read completely (an unterminated quote, a `$(` or `if` never closed, a `)` with no `(`) gives `Partial` with what it recovered, the raw text and the failures, so a guard can fall back to the raw text and say so.

A parse that stops on an error thrown while it runs gives `Partial` too, with an empty script whatever the text runs, and says so in its `stop` (none where the parser read to the end): a `limit` of the engine, where the text nests too deeply for the call stack or holds a heredoc delimiter too long for a pattern, or a `defect` of the parser, with the error as `problem`. `commandLineWalk` and `possibleWalk` give the `stops` of the scripts a line runs here. A guard refuses a line with a stop it finds nothing else in: it reads as one that runs nothing. One parse can still throw: that of a script deep in a walk, where the call stack has no room left to tell of the stop either; the walk then throws, as below.

Words part at a space and a tab, as bash parts them, and at a carriage return, which bash keeps in the word, so that a text with such line ends is judged by its words. Every other character that shows as a gap (a no-break space, a form feed, U+3000) is a part of its word.

### A command matches only where a command starts

Commands are read from the tree, so a mention inside a quoted string (`git commit -m "run git push"`), an escaped pipe or a jq filter never reads as a command, while a command after `;`, `&`, `&&`, `||`, `|`, `(`, `{`, `then`, `do`, inside `$(…)`, `<(…)` or a backtick pair does.

### The folder and the environment of an invocation

- The folder is the command's `cwd`. `invocations` follows `cd`, `pushd` and `popd` from the given folder, through `~`, `$HOME`, `$PWD` and variables the line assigns; `env -C` and `sudo -D` (also `--chdir`) set it for their command. A `cd` it cannot follow (a substitution, an unknown variable) leaves the folder out of later commands, and so does a remote host. A pipe's commands and a subshell run apart from the shell and leave its folder as it was.
- The environment is the command's `env`: `NAME=value` prefixes, and the `NAME=value` words after `env` or `sudo`, set it on top of the inherited environment. `extendEnv` is false after `env -i` (also `-` and `--ignore-environment`), where the command starts with nothing else.
- An assignment to a variable whose value the walk cannot know leaves that variable with no known value: a later `cd $a` then has no known folder. This holds for an appended assignment (`a+=x`), an element assignment (`a[0]=x`, `a[$i]+=y`) and a value from a substitution.

### The line as written, and the shells it may leave

One traversal walks a line under one of three readings.

- **As it is written** (`invocations`, `fileRedirections`, `commandLineWalk`): one shell, in which every part of the line runs, one after another. A variable holds what a plain assignment gave it, `export` and `declare` set nothing, and a child shell sees every variable and no function. `D=/srv; false || D=/tmp; ls "$D"` reads `/tmp`.
- **The shells it may leave** (`possibleWalk`): up to sixteen shells at once, past which the rest are followed as one that knows only what they agree on.
  - A part that may not run (after `&&` or `||`, a branch, an arm, a loop's body) leaves the shell with and without it, and nothing runs after `exit`. A move is taken to succeed, but for the `||` that catches its failure; so is a script it sources, an `eval` of a text it does not know and a function that moves, after which `&& cd /srv` settles the folder again.
  - `export`, `declare`, `typeset`, `local` and `readonly` set the variables they assign, a `~` after the `=` expanded. Where one may not assign (a read-only name, a `local`, an option such as `-p`), the value before stays possible too.
  - A value is also unknown once the line may have changed it out of sight (`source`, a function that moves, `read`, `printf -v`, a `for` over the name, a name behind an expansion), and empty after `unset`.
  - A child shell sees every variable and every function that moves, exported or not, with the command's `NAME=value` prefixes and those of `env`. Whether a name is exported cannot be told from the line alone (the session's environment, `setopt allexport`, an `export` inside a function), so none is read as missing.
  - The text a shell hands a child (`sh -c "… $D"`, `echo "… $D" | sh`, an unquoted heredoc) is expanded before the child reads it.
- **What the line itself tells** (`certainWalk`): a folder or a value every shell the line may leave agrees on, each command once ("What the line itself tells", below).

The second reading is no complete account of what a shell may do. It does not follow:

- a move behind `time`, a program or option held in a variable (`$GO`, `git $IN_SRV log`), an alias, and zsh's own forms: `chdir`, `noglob cd`, `cd -q`, `cd old new`, `repeat`, `hash -d`, and the last command of a pipe, which zsh runs in the current shell;
- the script of a `trap` or of `find -exec`, a script a substitution prints, a placeholder (`xargs -I{}`), and a substitution in backticks where backticks read as text;
- what a call of a function does beside moving the shell: a variable it sets, a function it defines, a call of one defined after it that moves;
- a second run of a loop's body, a move that fails before `;`, `HOME=/srv cd`, an assignment to `PWD` or `CDPATH`, the numbered entries of `pushd`, and an assignment that reads another of the same command (`A=/srv B=$A`).

Nor does it follow a script fed to a shell that also has an operand (`bash -s x <<'E'`, `bash - <<'E'`) or comes through more than one pipe (`cat <<E | tee x | sh`), one `printf` writes behind a format (`printf '%s\n' 'git log' | sh`), a folder from a glob or braces (`cd /sr*`, `cd {/srv,}`), a group whose own redirection fails, and the folder of a wrapper that is attached to its option (`env --chdir=/srv`) or that runs a script (`env -C /srv sh -c '…'`).

A guard that must not miss a command refuses what either reading finds. The second reading may know less than the first (a folder both of two shells give up), so read alone it could let a command pass; read beside it, it can only add refusals.

### What the line itself tells

`certainWalk` follows the same shells and gives only what they agree on. The line may run in bash or in zsh, so a value, a folder or a written path is one both give; else it is none. It starts from the folder and the home folder it is given and no other environment: a variable the line does not set has no value.

- A word's value is the one argument its program gets. A glob, braces, an unquoted value the shell would split, a substitution and `~user` have none.
- A parameter the two shells read apart (`zsh-parameters.ts`) has no value: one without braces before a `[`, a modifier (`$B:refs/heads/main`, which zsh takes for `$B:r`) or a character beyond ASCII, and one behind a sign (`$=X`, `$~X`, `$^X`, `$+X`); nor have `$[1+1]` and the string of `$"…"`. A `:` before any other letter ends the parameter in both shells, so `$B:main` has its value, as `${B}:refs/heads/main` has.
- The home folder is read as each shell reads it. A `cd` to an empty or unset `HOME` stays in its folder, and one to a relative `HOME` goes below it. A `~` whose home folder is empty has no value, and neither has an argument where the home folder holds a pattern. Nor has a word whose `~` or `=` stands behind an empty value or one that ends in a colon (`$X~/a`, `$X=ls`), which only zsh expands there.
- A word with an unquoted parameter has a value only where none of its unquoted text holds a character of an `IFS` the line set: bash splits all of that text there (the parameter, the `:main` of `$B:main`, the home folder of a `~`), and zsh does not. Where the line may have set `IFS` out of sight, no such word has one. A quoted parameter keeps its value, and a shell the line starts has the usual separators again.
- The home folder and the separators are unknown after a command that may set a variable whose name the line does not tell (`read "$1"`, `export "$1=x"`), and after arithmetic that names them. An expansion in arithmetic is taken for a number or a name (`(($N = 2))`), not for an assignment of its own (`x='IFS=1'; ((x))`).
- An expansion without a value that the line writes into a script for another shell (`sh -c "ls $F"`) stays as written, and the word around it has no value. It is taken for text within that word, although its value may be empty or hold a space or a `;`.
- After a call of a function the line defines, nothing is known of the shell. A function's body runs from a shell of which nothing is known, whether or not the line calls it.
- A loop's body is walked until its start settles, at most three times, so a folder it moves from on every pass is none.
- A `cd` is taken to succeed, as in the second reading, and `command cd` may move the shell or not: bash and zsh differ.
- Nothing runs after an `exit`, so what follows one in every shell is left out. A `return` ends nothing, since bash goes on after one outside a function.
- A script `echo` or `printf` prints into a shell is read only where every shell prints it as the line writes it: no backslash, and for `printf` one argument without a `%`. Else the shell is a command that reads its input.
- After an `eval` of a text it can read only in part, nothing is known of the shell.
- Behind a wrapper whose cluster of options takes the next word (`sudo -nu bob ls`), no word is known.

It leaves out what the second reading does not follow. It reads a wrapper by the grammar below, so behind an option with a value that the grammar does not know (`xargs -J %`), that value reads as the program.

### What a line may cost

A short line may cost any amount to read: a variable that doubles, a script nested in scripts (sixteen times as much a level), heredocs in substitutions, each read ahead by the one before it. A caller that must answer in time gives `parse`, `commandLineWalk`, `possibleWalk`, `certainWalk` and `unwrap` one **meter** (`makeMeter`, `work-meter.ts`), from which everything done with the line takes: a unit for a character read, copied or compared, more for a node made or a command walked (`walk-costs.ts`).

- **Two bounds.** The `work` a reading may cost, which is the same on every machine, and `isTimeUp`, which the caller answers from its clock and the meter asks as the work is done: the backstop where something costs more than it was counted for.
- **Past a bound** the lexer is at the end of its text and the walks leave out what they have not walked, so all of them end at once. What they give is then only a part, and only the meter says so (`limitReached`: which bound, and what was being done): a guard refuses such a line, whatever was found in it, and never reads it as one that runs nothing.
- **Without a meter** a line is read whatever it costs.
- **What is new here keeps to it.** Code that reads a text or a list of the line's own size takes its length from the meter first (`spend`, `affords…`), and does not look through one list for every element of another. What each of several shells reads is taken as its turn comes, not for all at once, since the time is looked at only where work is taken. `invocations.budget.test.ts` holds a line for each cost found so far, and `invocations.steps.test.ts` the longest step.
- **No list is read with a call inside a call.** A line may hold a hundred thousand words, options or tokens, which overflow the call stack where each is read by a function that calls itself for the next.

A walk, unlike a parse, throws where a line exceeds what the engine holds: the call stack, a string or a pattern, which `engineLimit(cause)` names and tells from a defect of the parser. It looks behind the error thrown, through an error's `cause` and through an Effect `Cause`, which is where a Schema's call leaves what the engine threw inside it. `thrownProblem(cause)` tells any thrown error by what stands at the bottom of its causes. `invocations`, `fileRedirections`, `commandLineWalk`, `possibleWalk` and `certainWalk` all do, so that no caller takes a walk that stopped for a line that runs nothing.

### Wrappers

A wrapper is taken off and listed outermost first, so `nice git push` is the command `git push` behind the wrapper `nice`. A wrapper's own options and operands are read (`timeout 5`, `ssh host`, `sudo -u root`).

- Taken off, the rest being the command: `busybox`, `chrt`, `command` (except `command -v` and `-V`, which look a program up), `coproc`, `doas`, `env`, `exec`, `ionice`, `nice`, `nohup`, `setsid`, `stdbuf`, `strace`, `sudo`, `taskset`, `time`, `timeout` and `xargs`. `env` and `sudo` also read `NAME=value` words before the command.
- Whose rest is joined into a script that is parsed again: `watch`, and `ssh host`, which runs on a remote host.
- A shell (`SHELLS`: `sh`, `bash`, `zsh`, `dash`, `ksh`, `ash`, `mksh`) with `-c` (also `-lc`, `-ic`) runs the script of its first operand; a shell with no operand reads its script from its input; `eval` joins its words into a script.
- A package launcher's `-c` (also `--call` and `--shell-mode`) runs the word after it as a script: `npx`, `npm exec`, `npm x` and `pnpm exec`.
- `env -S` (`--split-string`, its value attached or not) splits its string into a script made of it and the words after it, which runs in the folder and environment `env` sets.
- `parallel` hands its command to a shell (so its command is parsed again, not taken off): the words before `:::`, `::::`, `:::+` or `::::+` are parsed again as a script, and with none the arguments themselves, one command each.
- A shell that reads a pipe, a heredoc, a here-string or a process substitution as its input has that input parsed again as a script; in a pipe, `echo … | sh` reads the previous command's output.

A `Wrapper` holds its own words (`argv`) and how it runs what it wraps: `command` (the rest as a command), `script` (a string as a shell script) or `input` (a script the shell reads as its input).

### Compound commands

- An arithmetic command, `((…))` (`ArithmeticCommand`), and a C-style `for ((…))` (`ArithmeticFor`) keep their arithmetic as an `Arithmetic` part, as `$((…))` is one: its source text, and the expansions and substitutions in it as parts, so the commands a `$(…)` or backtick pair inside arithmetic runs are invocations like any other. A `((` whose parentheses do not close as a pair reads as nested subshells, as the shell reads it.
- The value of an array assignment (`x=(a "b c")`, `x+=(d)`, also an argument such as `declare -a x=(…)`) is an `ArrayValue` part of its word, its elements words of their own. An element assignment (`a[0]=x`, `a[$i]+=y`) is an `Assignment` whose `subscript` is a word of its own (none for a plain one); it is one where an assignment may stand and `=` or `+=` follows the `]` on the same line (`a[i + 1]=w` is one word, as bash reads it, while `echo a[i + 1]=w` passes three arguments). `commandWords` gives it with its value.
- A `select` loop is a `For` whose `keyword` is `select`.

### Heredoc bodies are code only for an interpreter

- An unquoted heredoc's body (`<<EOF`, also `<<-EOF`, which strips leading tabs) is expanded as the shell expands it, like text in double quotes: its `Heredoc` node holds the body's parts, and the commands its substitutions run are invocations like any other (`cat <<EOF` over a body holding `$(rm -rf x)` runs `rm -rf x`). A quoted opener (`<<'EOF'`, `<<"EOF"`, `<<\EOF`) keeps its body as one literal part, which runs nothing.
- Every heredoc opener of a line has its body.
- `liveText` drops a heredoc's body unless the heredoc feeds an interpreter (a shell, `ssh`, `python`, `ruby`, `node`, `perl`, `source`, `xargs`, `eval`), directly or through the rest of a pipe. The substitutions and expansions of an unquoted body stay in its place, one per line, since the shell runs them as it expands the body. A here-string opens no body, and a heredoc whose delimiter never arrives keeps its lines, which the parser reads as commands.

## Development

The gates are the workspace's own (`npm run test --workspace=@microeinhundert/harness-kit-shell-syntax`); see [`AGENTS.md`](AGENTS.md).

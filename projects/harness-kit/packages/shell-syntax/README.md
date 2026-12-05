# @microeinhundert/harness-kit-shell-syntax

A hand-written POSIX shell parser on Effect, the one every guard that screens shell commands reads (`projects/harness-kit/docs/adr/0011-shell-syntax-is-hand-written-on-effect-process.md`). It knows shell semantics only: git's options, tool tables and policies stay with their callers. Its entry (`src/app/shell-syntax.ts`) names the public API once, and it is the package's only export. It stays an internal workspace package, bundled into harness-kit's published build rather than published itself (`projects/harness-kit/docs/adr/0013-harness-kit-is-published-from-the-monorepo.md`):

```ts
import { invocations, parse } from '@microeinhundert/harness-kit-shell-syntax';

const result = parse('sudo git push');
const commands = invocations(result.script, { cwd: process.cwd(), environment: {} });
```

- `parse(source, { backticks })` gives the syntax tree of `Schema.TaggedClass` nodes (`Script`, `Statement`, `SimpleCommand`, `Word` and the rest, with `ParseResult`: `Parsed` or `Partial` with its `SyntaxFailure`s), each with the `Span` of its text, exact also inside a backtick pair, whose escapes it maps back. The value of an array assignment (`x=(a "b c")`, `x+=(d)`, also an argument such as `declare -a x=(…)`) is an `ArrayValue` part of its word, its elements words of their own; an element assignment (`a[0]=x`, `a[$i]+=y`) is an `Assignment` whose `subscript` is a word of its own (none for a plain one), its blanks and operator characters included where an assignment may stand and `=` or `+=` follows the `]` on the same line (`a[i + 1]=w`, one word as bash reads it, while `echo a[i + 1]=w` passes three arguments), which `commandWords` gives with its value, and which leaves its variable with no known value; a `select` loop is a `For` whose `keyword` is `select`. An arithmetic command, `((…))` (`ArithmeticCommand`), and a C-style `for ((…))` (`ArithmeticFor`) keep their arithmetic as an `Arithmetic` part, as `$((…))` is one: its source text, and the expansions and substitutions in it as parts, so the commands a `$(…)` or backtick pair inside arithmetic runs are invocations like any other; a `((` whose parentheses do not close as a pair reads as nested subshells, as the shell reads it.
- `invocations(script, { cwd, environment })` gives the commands the text would run, as `effect/process` `ChildProcess` commands.
- `fileRedirections(script, { cwd, environment })` gives the files the text redirects to or from (`> out`, `2>> log`, `{ …; } > out`, also inside substitutions and the scripts of `sh -c` and `eval`), each with its absolute path when the walk knows its folder and target, followed through `cd` as `invocations` follows it.
- `commandLineWalk(script, { cwd, environment })` walks the line once and gives what `invocations` and `fileRedirections` give, and the scripts its wrappers run (`sh -c`, `eval`, a heredoc, here-string, pipe or process substitution into a shell), parsed again, each with its wrappers and whether it runs on a remote host, for a caller that reads every script a line runs.
- `wordValue(word, lookup)` gives the text a word expands to when every part is text as written or a plain `$name` the lookup knows, or none; `SHELLS` lists the shells whose `-c` and input the walk reads. `isParallelSource(word)` tells the words (`:::`, `::::`, `:::+`) after which `parallel` takes the arguments it hands its command, which the walk reads, with the words before them, as a script `parallel` runs through a shell.
- `allPipelines(script)` gives every pipeline of a script and of the scripts it nests (compound commands, substitutions), in the order they appear, for a caller that reads the tree itself; `nestedScripts(command)` gives the scripts a command nests (those of the substitutions in its words, then those of its body: a group, a branch, a loop, a function); `wordScripts(word)` gives the scripts of the command and process substitutions of one word (inside double quotes, a parameter's braces and arithmetic too); `commandWords(command)` gives the words a command holds itself, outside the scripts it nests: its words, assignment subscripts and values, a `for` list, arithmetic, a `case` subject and patterns, and its redirections' targets, here-strings and the bodies of unquoted heredocs.
- `liveText(result)` gives the text a line runs as code, for scans that read text rather than commands.
- `requireCommandLine` writes a command back as a command line that runs it, through `CommandLine.join`: its `NAME=value` environment (after `env -i` when it replaces the inherited one), `(cd dir && …)` for its folder, and a pipe of standard error as a redirection onto the pipe; what no command line can say fails. `displayCommand` writes its words for a message, through `CommandLine.display`, without folder or environment.
- The tree is a codec: `Schema.fromJsonString(ParseResult)` encodes and decodes a result with no services.

## Unreadable text gives a partial result, never a throw

Text the parser cannot read completely (an unterminated quote, a `$(` or `if` never closed, a `)` with no `(`) gives `Partial` with what it recovered, the raw text and the failures, so a guard can fall back to the raw text and say so. Text nested too deeply for the stack gives `Partial` with an empty script, and so does any other error thrown while the parser runs, named with its message.

## A command matches only where a command starts

Commands are read from the tree, so a mention inside a quoted string (`git commit -m "run git push"`), an escaped pipe or a jq filter never reads as a command, while a command after `;`, `&`, `&&`, `||`, `|`, `(`, `{`, `then`, `do`, inside `$(…)`, `<(…)` or a backtick pair does. A caller that passes `backticks: 'text'` reads backticks as plain text, which keeps backticked prose in a commit message inert at the cost of a real backtick substitution.

## Each invocation carries its folder, environment and wrappers

`invocations` follows `cd`, `pushd` and `popd` from the given folder, through `~`, `$HOME`, `$PWD` and variables the line assigns; a `cd` it cannot follow (a substitution, an unknown variable) leaves the folder out of later commands, and so does a remote host. `NAME=value` prefixes and `env` set the command's `env` on top of the inherited environment (`extendEnv`, false after `env -i`). The wrappers `sudo`, `doas`, `time`, `nohup`, `env`, `command`, `exec`, `nice`, `timeout N`, `xargs`, `watch`, `ssh host`, `sh -c` (and `bash`, `zsh`, `dash`, `ksh`), `eval`, and a shell reading a pipe, heredoc, here-string or process substitution are taken off and listed outermost first; the scripts of the last five are parsed again, and so is the script `env -S` (`--split-string`, its value attached or not) makes of its string and the words after it. A pipe whose commands all run as commands of their own is one `PipedCommand`.

## Heredoc bodies are code only for an interpreter

An unquoted heredoc's body (`<<EOF`, `<<-EOF`) is expanded as the shell expands it, like text in double quotes: its `Heredoc` node holds the body's parts, and the commands its substitutions run are invocations like any other (`cat <<EOF` over a body holding `$(rm -rf x)` runs `rm -rf x`). A quoted opener (`<<'EOF'`, `<<"EOF"`, `<<\EOF`) keeps its body as one literal part, which runs nothing.

`liveText` drops a heredoc's body unless the heredoc feeds an interpreter (a shell, `ssh`, `python`, `ruby`, `node`, `perl`, `source`, `xargs`, `eval`), directly or through the rest of a pipe; the substitutions and expansions of an unquoted body stay in its place, one per line, since the shell runs them as it expands the body. A here-string opens no body, and a heredoc whose delimiter never arrives keeps its lines, which the parser reads as commands. Unlike the reference harness, every opener of a line has its body.

## The tests hold the reference harness's edge cases

The tests under `tests/features/invocation/model/` name each parser edge case of `projects/harness-kit/docs/reference-harness/inventory/01-core-hooks.md` (`lib.sh`) and `05-ops.md` (`guard-kubectl`) after the case it covers. A property test checks that parsing the command line `CommandLine.join` writes for any words gives the words back.

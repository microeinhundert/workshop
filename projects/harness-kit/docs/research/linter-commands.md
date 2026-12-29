# The commands of the linter Presets

How nine linters check files named on their command line, and the command each linter Preset of harness-kit 3.0 runs. Everything was read and measured on 27 December 2026, and which exit codes say findings on the day after.

**The command of each Preset.** `{files}` stands for the changed files, each an argument of its own. No command runs through a shell, so `*` in an argument reaches the tool as it is written.

| Preset       | Command                                                                                     | Marker file                                   | Finding shape |
| ------------ | ------------------------------------------------------------------------------------------- | --------------------------------------------- | ------------- |
| `biome`      | `node_modules/.bin/biome lint --files-ignore-unknown=true --no-errors-on-unmatched {files}` | `biome.json`, or another name Biome reads     | none          |
| `clang-tidy` | `clang-tidy --quiet --use-color=false --warnings-as-errors=* {files}`                       | `.clang-tidy`                                 | `clang-tidy`  |
| `eslint`     | `node_modules/.bin/eslint --no-warn-ignored {files}`                                        | none, see below                               | none          |
| `go-vet`     | `go vet ./...`                                                                              | `go.mod`                                      | none          |
| `oxlint`     | `node_modules/.bin/oxlint --no-error-on-unmatched-pattern {files}`                          | none, see below                               | none          |
| `rubocop`    | `rubocop --force-exclusion {files}`                                                         | `.rubocop.yml`, or another name RuboCop reads | none          |
| `ruff`       | `ruff check --no-fix --no-fix-only --force-exclude {files}`                                 | none, see below                               | none          |
| `standardrb` | `standardrb --no-fix --force-exclusion {files}`                                             | `.standard.yml`                               | none          |
| `tsc`        | `node_modules/.bin/tsc --noEmit --pretty false`                                             | `tsconfig.json`                               | `tsc`         |

**How each tool exits with its command above.** Each passes with 0.

| Preset       | Findings                              | Usage or configuration error | Every named file passed over | No file named          |
| ------------ | ------------------------------------- | ---------------------------- | ---------------------------- | ---------------------- |
| `biome`      | 1, for an error; 0 for warnings alone | 1                            | 0                            | lints the whole folder |
| `clang-tidy` | 1                                     | 1                            | does not pass over a file    | 1                      |
| `eslint`     | 1, for an error; 0 for warnings alone | 2                            | 0                            | lints the whole folder |
| `go-vet`     | 1                                     | 2 for a flag, 1 for the rest | takes no files               | 1 where no package is  |
| `oxlint`     | 1, for an error; 0 for warnings alone | 1                            | 0                            | lints the whole folder |
| `rubocop`    | 1                                     | 2                            | 0                            | lints the whole folder |
| `ruff`       | 1                                     | 2                            | 0, with a warning on stderr  | lints the whole folder |
| `standardrb` | 1                                     | 1                            | 0                            | lints the whole folder |
| `tsc`        | 1 or 2                                | 1 or 2                       | takes no files               | checks `tsconfig.json` |

**Which codes a Preset takes for findings.** The ones under "Findings", and for `go-vet` 2 as well, the code of a finding up to Go 1.19 ([below](#go-vet)). Every other code but 0 says that the tool could not run. That tells a usage error apart for `eslint`, `rubocop` and `ruff`, and for every Preset the codes no table of the tool has:

- **`bundle exec` ends with Bundler's own code where it cannot start the gem's program** ([`errors.rb`](https://github.com/ruby/rubygems/blob/v4.1.4/lib/bundler/errors.rb), [`exec.rb`](https://github.com/ruby/rubygems/blob/v4.1.4/lib/bundler/cli/exec.rb)): 7 for a gem that is not installed (`GemNotFound`), 10 for no `Gemfile` (`GemfileNotFound`), 127 for a program that no gem of the bundle has, with the words "Install missing gem executables with `bundle install`", and 126 for one that is not executable. A fresh worktree of a project whose gems lie in its own folder ends so.
- **Biome's launcher ends with 128 and the number of the signal** that ended the program it started ([`biome`](https://github.com/biomejs/biome/blob/%40biomejs/biome%402.6.12/packages/%40biomejs/biome/bin/biome)), as a shell does.
- **RuboCop ends with 128 and the signal's number when it is interrupted** ([`cli.rb`](https://github.com/rubocop/rubocop/blob/v1.93.0/lib/rubocop/cli.rb)).

## What a builder has to know first

- **clang-tidy repeats a finding less often than expected, but it does repeat it.** One invocation over several units prints a header's finding once, as long as every unit reaches the header by the same path. It prints the finding again, line for line, where the units include it by different relative paths (`../include/shared.h` and `../../include/shared.h`), and once per invocation where the kit runs in batches or a project runs `run-clang-tidy`. The shape is needed for these cases.
- **clang-tidy exits with 0 on warnings**, and every check reports a warning unless the project says otherwise. Without `--warnings-as-errors=*` the Preset would pass on almost every finding.
- **The kit's task prefix pattern eats the position of a clang-tidy finding.** `TASK_PREFIX` in `stop-command/model/output-bound.ts`, `/^[^\s:()]+(?::[^\s:()]+)+: /u`, was run on `include/shared.h:4:10: error: use nullptr [modernize-use-nullptr]` and leaves `error: use nullptr [modernize-use-nullptr]`. Two findings with the same text in two files then look the same. A shape of the form `file:line:col:` has to be tried on the whole line first, and the prefix read off only where that fails, or the prefix must not end in two numbers.
- **Biome and Oxlint print how long they took**, and `go vet` prints the findings of one package in no fixed order. The kit's block is once for each state, and the state holds the report (`failedObjection` in `stop-command/model/check-report.ts`), so the same findings can block twice. The state of a linter is better taken without the lines that hold a duration, and with the lines sorted.
- **The Ruby and Python tools lint a named file that the configuration excludes**, unless they are told not to. The formatter Presets `rubocop`, `ruff` and `standardrb` pass the same flag, `--force-exclusion` or `--force-exclude`.
- **A bare `@name` is a response file to `tsc`**: `tsc @args.ts` looks for a file `args.ts` with more arguments (measured), while clang-tidy, ESLint and Oxlint take `@name` as the file it names (measured). The kit passes a path that starts with `@` behind `./` to every linter.
- **Three projects can hold a fix setting that would change files**: `fix = true` and `fix-only = true` for Ruff, `fix: true` for Standard. Their commands above turn it off. RuboCop has no such flag, see its section.

## Versions

"Read" is the version of the documentation and source cited here. "Run" is the version that produced the measurements, which were made in a scratch folder.

| Tool          | Read    | Run     |
| ------------- | ------- | ------- |
| Biome         | 2.6.12  | not run |
| clang-tidy    | 23.1.8  | 23.1.7  |
| ESLint        | 10.17.0 | 10.15.0 |
| Go            | 1.27.5  | not run |
| Oxlint        | 1.99.0  | 1.97.0  |
| RuboCop       | 1.93.0  | not run |
| Ruff          | 0.17.8  | not run |
| Standard Ruby | 1.57.0  | not run |
| TypeScript    | 7.1.2   | 7.0.2   |

Each was the current release on that day by its GitHub release, its Git tag or, for Standard Ruby, [RubyGems](https://rubygems.org/gems/standard): the newest entry on Standard's GitHub releases page is 1.31.0 of 2023.

## Biome

- **Command.** `biome lint` "Runs the linter on the specified files" and writes only with `--write` or its alias `--fix` ([CLI reference](https://biomejs.dev/reference/cli/)).
- **A named file it ignores** is passed over. Where that leaves no file, the run fails with "No files were processed in the specified paths" ([snapshot](https://github.com/biomejs/biome/blob/%40biomejs/biome%402.6.12/crates/biome_cli/tests/snapshots/main_commands_lint/no_lint_when_file_is_ignored.snap)). `--no-errors-on-unmatched` makes that run pass: the error is returned only without the flag ([finalizer](https://github.com/biomejs/biome/blob/%40biomejs/biome%402.6.12/crates/biome_cli/src/runner/impls/finalizers/default.rs)).
- **A named file of an unknown type** gets a diagnostic of the severity warning, shown only with `--verbose` ([`UnhandledDiagnostic`](https://github.com/biomejs/biome/blob/%40biomejs/biome%402.6.12/crates/biome_cli/src/runner/diagnostics.rs)). `--files-ignore-unknown=true` "Prevents Biome from emitting diagnostics for unrecognized file types" ([CLI reference](https://biomejs.dev/reference/cli/)), and its [snapshot](https://github.com/biomejs/biome/blob/%40biomejs/biome%402.6.12/crates/biome_cli/tests/snapshots/main_commands_lint/ignores_unknown_file.snap) lints `test.js` and leaves `test.txt` out.
- **Exit codes.** The documentation has none. In the source a run that ends in a diagnostic of the severity error exits with `ExitCode::FAILURE`, which is 1, and any other with 0 ([`diagnostics.rs`](https://github.com/biomejs/biome/blob/%40biomejs/biome%402.6.12/crates/biome_cli/src/diagnostics.rs)). Warnings alone pass, unless `--error-on-warnings` is given. An unknown flag exits with 1 through Biome's argument parser ([`bpaf`](https://github.com/pacak/bpaf/blob/master/src/error.rs), read at its main branch).
- **Marker file.** Biome looks for `biome.json`, `biome.jsonc`, `.biome.json` and `.biome.jsonc` ([`fs.rs`](https://github.com/biomejs/biome/blob/%40biomejs/biome%402.6.12/crates/biome_fs/src/fs.rs)). Both Biome Presets name all four.
- **Form of a finding.** A block that starts with the file, the position and the rule, `check.js:1:6 lint/correctness/noConstantCondition ━━━`, followed by the message and the code ([snapshot](https://github.com/biomejs/biome/blob/%40biomejs/biome%402.6.12/crates/biome_cli/tests/snapshots/main_commands_lint/lint_error.snap)). The run ends with `Checked 1 file in <TIME>. No fixes applied.` `--max-diagnostics` limits how many are shown.

## clang-tidy

- **Command.** `clang-tidy <source0> [... <sourceN>]` checks and prints. It changes a file only with `--fix`, `--fix-errors` or `--fix-notes` ([documentation](https://github.com/llvm/llvm-project/blob/llvmorg-23.1.8/clang-tools-extra/docs/clang-tidy/index.rst)).
- **`--warnings-as-errors=*`** "Upgrades warnings to errors", and its value is appended to the project's `WarningsAsErrors` (same page). Measured: it also overrides a `WarningsAsErrors: '-*'` in `.clang-tidy`. A project that grades its checks there, and wants only those to block, writes the linter out without the flag.
- **`--use-color=false`** is there because `UseColor: true` in `.clang-tidy` colours the output even in a pipe (measured), and a finding shape would no longer match.
- **`--quiet`** leaves out the statistics. It does not leave out the `[1/2] Processing file …` lines, which come with more than one source.
- **Exit codes** ([`ClangTidyMain.cpp`](https://github.com/llvm/llvm-project/blob/llvmorg-23.1.8/clang-tools-extra/clang-tidy/tool/ClangTidyMain.cpp)). 1 where a warning was treated as an error, where the compiler found an error, where no check is enabled and where no file is named. 0 for the rest, warnings included. An unknown flag exits with 1 (measured).
- **Marker file.** `.clang-tidy`. It is looked up for each source in its parent folders (`--config`, same documentation). Without one, version 23 enables no check, prints "Error: no checks enabled." with its whole usage text and exits with 1 (measured; the default of `Checks` is empty in [`ClangTidyOptions.cpp`](https://github.com/llvm/llvm-project/blob/llvmorg-23.1.8/clang-tools-extra/clang-tidy/ClangTidyOptions.cpp)).
- **It passes over no named file.** There is no ignore list for sources. A Markdown file is parsed as C++ and fails (measured), so the Preset's globs decide.
- **A named header** is checked with the closest unit's command, and its findings are printed (measured). The Preset takes sources only: clang-tidy's own list of source extensions is `c`, `cc`, `cpp` and `cxx` (`ImplementationFileExtensions`, same source). `m` and `mm` for Objective-C are this note's addition and were not run.
- **No `--` before the files.** To clang-tidy, what follows `--` is the compiler's command.

### The compile database

- **How it is found.** Without `-p`, `compile_commands.json` is searched for "through all parent paths of the first input file" (same documentation). So one database serves the whole invocation, found from the first file, and a build folder beside the sources is not found. In a layout with the database in `build/`, `clang-tidy src/first.cpp` ran without one, and `-p build` found it (measured). A `compile_flags.txt` in a parent folder serves as well (measured).
- **A file the database does not list** gets the command of the closest file, adjusted ([`InterpolatingCompilationDatabase.cpp`](https://github.com/llvm/llvm-project/blob/llvmorg-23.1.8/clang/lib/Tooling/InterpolatingCompilationDatabase.cpp)). A new source is therefore checked before the build system knows it (measured).
- **No database.** clang-tidy says so on stderr and goes on "without flags". A source that needs an include path then fails with `file not found`; one that needs none is checked as usual. The exit code alone does not tell a missing database from a finding.
- **An empty database** (`[]`) passes unchecked: `Skipping <file>. Compile command not found.` on stderr and exit 0 (measured, and in [`Tooling.cpp`](https://github.com/llvm/llvm-project/blob/llvmorg-23.1.8/clang/lib/Tooling/Tooling.cpp)). No option turns that into a failure: neither `--help` nor `--help-hidden` of 23.1.7 has one. So the finding shape `clang-tidy` reads the line. A database with a single entry skips nothing, since the entry serves every source, and one that cannot be read counts as none (both measured).

### Why one invocation repeats only some findings

All units of an invocation report into one consumer. It sorts the findings and drops those that are equal in file path, offset, message and check name ([`ClangTidyDiagnosticConsumer.cpp`](https://github.com/llvm/llvm-project/blob/llvmorg-23.1.8/clang-tools-extra/clang-tidy/ClangTidyDiagnosticConsumer.cpp), `take`). The path is compared as the unit spelled it, `src/../include/shared.h` against `src/deep/../../include/shared.h` in the exported fixes, while the printed line shows the same path for both (measured).

A finding whose notes name the unit it was reached from is still one finding. Two invocations print the same first line with different notes below it, so the shape should compare the first line alone and drop the notes with it.

### Form of a finding

`file:line:col: severity: message [check]`, with these variations, all measured:

- **The severity** is `warning` or `error`. A `note` belongs to the finding above it and has no check in brackets.
- **The brackets** can hold several names, separated by commas: aliases of the check, and `-warnings-as-errors` at the end where the flag raised it.
- **The path** is relative where the database's include path is relative to the current folder, and absolute otherwise.
- **An error without a place** starts with `error:`.
- **The lines that belong to a finding** are the code, the caret and the suggested text, each indented, then its notes with theirs.

## Recorded output of clang-tidy

Recorded with Homebrew LLVM 23.1.7 on macOS 15. Since 29 December the owner's Mac runs macOS 27 with Homebrew's LLVM 23.1.8, where these were not recorded again ([the baseline on macOS 27](macos-27-baseline.md)). The output is verbatim, but for `<root>`, which stands for the absolute path of the project's folder.

The project of the first four recordings:

```cpp
// include/shared.h
#pragma once

inline int *nothing() {
  return 0;
}
```

```cpp
// src/first.cpp
#include "shared.h"

int first() { return *nothing(); }
```

```cpp
// src/second.cpp
#include "shared.h"

int second() {
  int *own = 0;
  return own == nothing();
}
```

```yaml
# .clang-tidy
Checks: '-*,modernize-use-nullptr'
HeaderFilterRegex: '.*'
```

```json
[
  { "directory": "<root>", "command": "clang++ -std=c++20 -Iinclude -c src/first.cpp", "file": "src/first.cpp" },
  { "directory": "<root>", "command": "clang++ -std=c++20 -Iinclude -c src/second.cpp", "file": "src/second.cpp" }
]
```

The comment line with each file's name is not part of the file, so `return 0;` is line 4 of the header.

### Two sources in one invocation

`clang-tidy --quiet --use-color=false --warnings-as-errors=* src/first.cpp src/second.cpp` exits with 1. On stdout:

```text
include/shared.h:4:10: error: use nullptr [modernize-use-nullptr,-warnings-as-errors]
    4 |   return 0;
      |          ^
      |          nullptr
src/second.cpp:4:14: error: use nullptr [modernize-use-nullptr,-warnings-as-errors]
    4 |   int *own = 0;
      |              ^
      |              nullptr
```

On stderr:

```text
[1/2] Processing file <root>/src/first.cpp.
[2/2] Processing file <root>/src/second.cpp.
```

### The same sources in two invocations

Each exits with 1. The output of the first, then of the second, all on stdout; stderr is empty:

```text
include/shared.h:4:10: error: use nullptr [modernize-use-nullptr,-warnings-as-errors]
    4 |   return 0;
      |          ^
      |          nullptr
include/shared.h:4:10: error: use nullptr [modernize-use-nullptr,-warnings-as-errors]
    4 |   return 0;
      |          ^
      |          nullptr
src/second.cpp:4:14: error: use nullptr [modernize-use-nullptr,-warnings-as-errors]
    4 |   int *own = 0;
      |              ^
      |              nullptr
```

### Without `--warnings-as-errors=*`

`clang-tidy src/first.cpp src/second.cpp`, without `--quiet` as well, exits with 0. On stdout:

```text
include/shared.h:4:10: warning: use nullptr [modernize-use-nullptr]
    4 |   return 0;
      |          ^
      |          nullptr
src/second.cpp:4:14: warning: use nullptr [modernize-use-nullptr]
    4 |   int *own = 0;
      |              ^
      |              nullptr
```

On stderr:

```text
[1/2] Processing file <root>/src/first.cpp.
1 warning generated.
[2/2] Processing file <root>/src/second.cpp.
3 warnings generated.
```

### A named file that does not exist

`clang-tidy --quiet src/first.cpp src/gone.cpp` exits with 1 and still checks the other file. On stdout:

```text
error: no input files [clang-diagnostic-error]
error: no such file or directory: '<root>/src/gone.cpp' [clang-diagnostic-error]
error: unable to handle compilation, expected exactly one compiler job in '' [clang-diagnostic-error]
include/shared.h:4:10: warning: use nullptr [modernize-use-nullptr]
    4 |   return 0;
      |          ^
      |          nullptr
```

On stderr:

```text
[1/2] Processing file <root>/src/first.cpp.
[2/2] Processing file <root>/src/gone.cpp.
Error while processing <root>/src/gone.cpp.
```

### No compile database

The same files without `compile_commands.json`. `clang-tidy --quiet --warnings-as-errors=* src/first.cpp src/second.cpp` exits with 1. On stdout:

```text
<root>/src/first.cpp:1:10: error: 'shared.h' file not found [clang-diagnostic-error]
    1 | #include "shared.h"
      |          ^~~~~~~~~~
<root>/src/second.cpp:1:10: error: 'shared.h' file not found [clang-diagnostic-error]
    1 | #include "shared.h"
      |          ^~~~~~~~~~
<root>/src/second.cpp:4:14: error: use nullptr [modernize-use-nullptr,-warnings-as-errors]
    4 |   int *own = 0;
      |              ^
      |              nullptr
```

On stderr:

```text
Error while trying to load a compilation database:
Could not auto-detect compilation database for file "src/first.cpp"
No compilation database found in <root>/src or any parent directory
fixed-compilation-database: Error while opening fixed database: No such file or directory
json-compilation-database: Error while opening JSON database: No such file or directory
Running without flags.
[1/2] Processing file <root>/src/first.cpp.
Error while processing <root>/src/first.cpp.
[2/2] Processing file <root>/src/second.cpp.
Error while processing <root>/src/second.cpp.
```

### An empty compile database

The same files with a `compile_commands.json` of `[]`. `clang-tidy --quiet --use-color=false --warnings-as-errors=* src/first.cpp src/second.cpp` exits with 0. stdout is empty; on stderr:

```text
Skipping <root>/src/first.cpp. Compile command not found.
Skipping <root>/src/second.cpp. Compile command not found.
```

### A header reached by two relative paths

`src/first.cpp` includes `../include/shared.h` and `src/deep/second.cpp` includes `../../include/shared.h`; the compile commands have no include path. One invocation over both exits with 1 and prints on stdout:

```text
src/../include/shared.h:4:10: error: use nullptr [modernize-use-nullptr,-warnings-as-errors]
    4 |   return 0;
      |          ^
      |          nullptr
src/../include/shared.h:4:10: error: use nullptr [modernize-use-nullptr,-warnings-as-errors]
    4 |   return 0;
      |          ^
      |          nullptr
```

### Notes and aliases

A second project, with the checks `clang-analyzer-core.DivideZero`, `readability-magic-numbers` and `cppcoreguidelines-avoid-magic-numbers`. Its header divides by a macro that is zero, and both sources call it. `src/first.cpp` and `src/second.cpp` in one invocation print on stdout:

```text
include/shared.h:8:14: error: Division by zero [clang-analyzer-core.DivideZero,-warnings-as-errors]
    8 |     return n / d;
      |              ^
src/first.cpp:3:22: note: Calling 'divide'
    3 | int first() { return divide(5); }
      |                      ^~~~~~~~~
include/shared.h:6:3: note: 'd' initialized to 0
    6 |   int d = ZERO;
      |   ^~~~~
include/shared.h:7:7: note: 'n' is > 3
    7 |   if (n > 3)
      |       ^
include/shared.h:7:3: note: Taking true branch
    7 |   if (n > 3)
      |   ^
include/shared.h:8:14: note: Division by zero
    8 |     return n / d;
      |            ~~^~~
src/first.cpp:3:29: error: 5 is a magic number; consider replacing it with a named constant [cppcoreguidelines-avoid-magic-numbers,readability-magic-numbers,-warnings-as-errors]
    3 | int first() { return divide(5); }
      |                             ^
src/second.cpp:3:30: error: 6 is a magic number; consider replacing it with a named constant [cppcoreguidelines-avoid-magic-numbers,readability-magic-numbers,-warnings-as-errors]
    3 | int second() { return divide(6); }
      |                              ^
```

`src/second.cpp` in an invocation of its own prints the division again, with its own call in the first note:

```text
include/shared.h:8:14: error: Division by zero [clang-analyzer-core.DivideZero,-warnings-as-errors]
    8 |     return n / d;
      |              ^
src/second.cpp:3:23: note: Calling 'divide'
    3 | int second() { return divide(6); }
      |                       ^~~~~~~~~
include/shared.h:6:3: note: 'd' initialized to 0
    6 |   int d = ZERO;
      |   ^~~~~
include/shared.h:7:7: note: 'n' is > 3
    7 |   if (n > 3)
      |       ^
include/shared.h:7:3: note: Taking true branch
    7 |   if (n > 3)
      |   ^
include/shared.h:8:14: note: Division by zero
    8 |     return n / d;
      |            ~~^~~
src/second.cpp:3:30: error: 6 is a magic number; consider replacing it with a named constant [cppcoreguidelines-avoid-magic-numbers,readability-magic-numbers,-warnings-as-errors]
    3 | int second() { return divide(6); }
      |                              ^
```

## ESLint

- **Command.** `eslint file…` changes nothing without `--fix` ([CLI reference](https://github.com/eslint/eslint/blob/v10.17.0/docs/src/use/command-line-interface.md)). A path with brackets or parentheses, such as `app/[id]/a.js`, is taken as the file it names (measured).
- **A named file it ignores, or that no configuration matches**, gets a warning, "File ignored because of a matching ignore pattern" or "File ignored because no matching configuration was supplied", and exit 0 (measured). `--no-warn-ignored` takes both warnings away (measured). Its documentation gives the reason to pass it: with `--max-warnings 0` the warning alone would fail the run.
- **`--no-warn-ignored` needs a flat configuration and ESLint 8.51 or later** (read, not run: ESLint 10 knows no `.eslintrc`). Its documentation marks it "Flat Config Mode Only" ([8.57.1](https://github.com/eslint/eslint/blob/v8.57.1/docs/src/use/command-line-interface.md), [9.39.1](https://github.com/eslint/eslint/blob/v9.39.1/docs/src/use/command-line-interface.md)).
  - `lib/options.js` declares the option only for a flat configuration, from [8.51.0](https://github.com/eslint/eslint/blob/v8.51.0/lib/options.js) on; [8.50.0](https://github.com/eslint/eslint/blob/v8.50.0/lib/options.js) has none. `lib/cli.js` logs a parse error and exits with 2. ESLint's parser, given the options of 8.57.1 and of 9.39.1 without a flat configuration, answers `Invalid option '--warn-ignored' - perhaps you meant '--ignore'?` (measured with that parser, `optionator` 0.9.4).
  - Which mode holds: ESLint 8 is flat where it finds an `eslint.config.js` in the folder or above, or with `ESLINT_USE_FLAT_CONFIG=true` ([`flat-eslint.js`](https://github.com/eslint/eslint/blob/v8.57.1/lib/eslint/flat-eslint.js)). ESLint 9 is flat unless that variable is `false` ([`eslint.js`](https://github.com/eslint/eslint/blob/v9.39.1/lib/eslint/eslint.js)), so with an `.eslintrc` file alone it takes the flag and finds no configuration.
  - Leaving the flag out would not make the Preset fit an `.eslintrc` project: there a file named on the command line is linted whatever its extension (the documentation of `--ext`, 8.57.1), so a changed `README.md` would fail to parse. The Preset therefore needs a flat configuration, and a project without one writes the linter out with a `glob`.
- **Exit codes** (same page, "Exit Codes"). 0 without a linting error, 1 for at least one error or more warnings than `--max-warnings` allows, 2 for "a configuration problem or an internal error". Measured as well: 2 for an unknown flag, for a named file that does not exist and where no configuration is found.
- **Marker file.** The configuration has one of six names, `eslint.config` with the extension `js`, `mjs`, `cjs`, `ts`, `mts` or `cts` ([configuration files](https://github.com/eslint/eslint/blob/v10.17.0/docs/src/use/configure/configuration-files.md)). The Preset names none: a project whose configuration ESLint does not find is told so by exit 2, where a skip would say nothing. A project that wants the skip sets `whenFile` itself.
- **Form of a finding.** The absolute path of the file on a line of its own, then a line for each finding, `1:21  error  Unexpected 'debugger' statement  no-debugger` (measured). No line holds path and position together.

## go vet

- **Command.** `go vet [build flags] [-vettool prog] [vet flags] [packages]` reports. It changes a source only with `-fix` ([`vet.go`](https://github.com/golang/go/blob/go1.27.5/src/cmd/go/internal/vet/vet.go)), and leaves `go.mod` alone, since the default is `-mod=readonly` or `-mod=vendor` ([module reference](https://go.dev/ref/mod#build-commands)).
- **Why it takes no file list.** It takes packages. Named files "must all be in one directory" ([`pkg.go`](https://github.com/golang/go/blob/go1.27.5/src/cmd/go/internal/load/pkg.go)), so changed files of two packages would fail.
- **Exit codes.** "Vet's exit code is non-zero for erroneous invocation of the tool or if a problem was reported, and 0 otherwise" ([`doc.go`](https://github.com/golang/go/blob/go1.27.5/src/cmd/vet/doc.go)). In the source it is 1 for a finding and for "no packages to vet" (`vet.go`), and 2 for an unknown flag ([`vetflag.go`](https://github.com/golang/go/blob/go1.27.5/src/cmd/go/internal/vet/vetflag.go)). Up to Go 1.19 a finding ends with 2: `go vet` set that status for what a check printed ([`exec.go`](https://github.com/golang/go/blob/go1.19/src/cmd/go/internal/work/exec.go)), which [1.20](https://github.com/golang/go/blob/go1.20/src/cmd/go/internal/work/exec.go) no longer does. So 2 cannot be read as trouble alone.
- **Marker file.** `go.mod`, which the formatter Preset `gofmt` has no need of. `./...` in a folder that belongs to no module fails with "directory prefix . does not contain main module or its selected dependencies", or in a workspace "modules listed in go.work" ([`load.go`](https://github.com/golang/go/blob/go1.27.5/src/cmd/go/internal/modload/load.go)). A repository with only a `go.work` at its root scopes the linter to each module, or writes it out.
- **Repeats.** The tool runs "only once for each source file", among other reasons to avoid "duplicate reporting of diagnostics" (`vet.go`).
- **Form of a finding.** `file:line:col: message` on stderr, without the name of the check. A related place follows on a line of its own, its message behind a tab (`printJSONDiagnostic` in `vet.go`). The findings of a package are printed by walking a Go map, whose order changes from run to run (`printJSONDiagnostics`).

## Oxlint

- **Command.** `oxlint file…` changes nothing without `--fix`, `--fix-suggestions` or `--fix-dangerously` ([CLI reference](https://oxc.rs/docs/guide/usage/linter/cli.html), and `--help` of 1.97.0). A path with brackets is taken as the file it names (measured).
- **A named file it ignores, or of an unknown type**, is passed over. Where that leaves no file, it prints "No files found to lint. Please check your paths and ignore patterns." and exits with 1. `--no-error-on-unmatched-pattern`, "Do not exit with an error when no files are selected for linting (for example, after applying ignore patterns)", makes that 0 (both measured). A named file that only `.gitignore` excludes is linted (test `gitignored_walk_root` in [`lint.rs`](https://github.com/oxc-project/oxc/blob/oxlint_v1.99.0/apps/oxlint/src/lint.rs)).
- **Exit codes.** The documentation has none. The source knows success and `ExitCode::FAILURE`, which is 1 for findings, for a broken configuration and for no files alike ([`result.rs`](https://github.com/oxc-project/oxc/blob/oxlint_v1.99.0/apps/oxlint/src/result.rs)). An unknown flag exits with 1 (measured). Warnings alone pass unless `--deny-warnings` or `denyWarnings` in the configuration says otherwise.
- **Severity without a configuration.** The rules that are on by default report warnings: `no-debugger` was reported and the run exited with 0 (measured). A project without a configuration would pass on every such finding.
- **Marker file.** None: Oxlint runs without a configuration, and its configuration has several names, `.oxlintrc.json`, `.oxlintrc.jsonc` and `oxlint.config.ts` ([`config_loader.rs`](https://github.com/oxc-project/oxc/blob/oxlint_v1.99.0/apps/oxlint/src/config_loader.rs)).
- **Form of a finding depends on who runs it.** Where `AI_AGENT`, `CLAUDECODE` or another agent's variable is set, the default is the format `agent` ([`agent_detection.rs`](https://github.com/oxc-project/oxc/blob/oxlint_v1.99.0/apps/oxlint/src/agent_detection.rs)): one line, `src/bad.js:1:21: error eslint(no-debugger): …`, and no summary. With `GITHUB_ACTIONS=true` it is GitHub's annotations. Otherwise it is a block with the code, and the run ends with `Finished in 5ms on 1 file with 96 rules using 12 threads.` (measured but for GitHub's).

## RuboCop

- **Command.** `rubocop file…` corrects only with `-a`, `-A` or `-x` ([CLI reference](https://github.com/rubocop/rubocop/blob/v1.93.0/docs/modules/ROOT/pages/usage/cli_reference.adoc)). Options are also read from a `.rubocop` file and from `RUBOCOP_OPTS` (same page), and no option turns `--autocorrect` off again. A project that puts it there has its files changed by the linter too.
- **A named file it excludes** is inspected, unless `--force-exclusion` is passed ([include and exclude](https://github.com/rubocop/rubocop/blob/v1.93.0/docs/modules/ROOT/pages/configuration/include_exclude.adoc)). The same flag passes over a named file that is not a Ruby file and that no `Include` lists; without it such a file is read as Ruby ([`target_finder.rb`](https://github.com/rubocop/rubocop/blob/v1.93.0/lib/rubocop/target_finder.rb), `process_explicit_path`).
- **Exit codes** (CLI reference, "Exit codes"). 0 without an offense at or above `--fail-level`, 1 with one, 2 for an invalid configuration, invalid options or an internal error. A run whose cops raised an error on a file still ends with 1 ([`execute_runner.rb`](https://github.com/rubocop/rubocop/blob/v1.93.0/lib/rubocop/cli/command/execute_runner.rb)). A run whose files were all excluded has no offense, so 0.
- **Marker file.** RuboCop reads `.rubocop.yml`, and `.config/.rubocop.yml` and `.config/rubocop/config.yml` at the project's root ([configuration](https://github.com/rubocop/rubocop/blob/v1.93.0/docs/modules/ROOT/pages/configuration.adoc)). Both RuboCop Presets name all three.
- **Form of a finding.** `lib/foo.rb:6:5: C: Style/Documentation: Missing top-level class documentation comment.`, then the code and a line of carets. The default format starts with a character per file and ends with `26 files inspected, 46 offenses detected` ([formatters](https://github.com/rubocop/rubocop/blob/v1.93.0/docs/modules/ROOT/pages/formatters.adoc)). A project can set another format (`AllCops: DefaultFormatter`).

## Ruff

- **Command.** `ruff check` lints, "optionally fixing any fixable errors" ([linter](https://github.com/astral-sh/ruff/blob/0.17.8/docs/linter.md)). `fix = true` or `fix-only = true` in the configuration makes a plain `ruff check` change files: either one selects the mode that applies fixes ([`lib.rs`](https://github.com/astral-sh/ruff/blob/0.17.8/crates/ruff/src/lib.rs)). `fix-only` also hides what it could not fix and exits with 0. `--no-fix` and `--no-fix-only` turn off one each ([`args.rs`](https://github.com/astral-sh/ruff/blob/0.17.8/crates/ruff/src/args.rs)), so both are needed.
- **A named file it excludes** is linted, unless `--force-exclude` is passed ([configuration](https://github.com/astral-sh/ruff/blob/0.17.8/docs/configuration.md)).
- **A named file of an unknown type** is read as Python ([`SourceType`](https://github.com/astral-sh/ruff/blob/0.17.8/crates/ruff_python_ast/src/lib.rs)), and no flag changes that. The Preset's globs decide: `**/*.py` and `**/*.pyi`, as for the formatter. Markdown is skipped by the linter, and `pyproject.toml` and `ruff.toml` are linted as configuration.
- **Exit codes** (linter, "Exit codes"). 0 without a violation, 1 with one, 2 for an invalid configuration, invalid options or an internal error. Where every file was excluded it warns "No Python files found under the given path(s)" and exits with 0 ([`check.rs`](https://github.com/astral-sh/ruff/blob/0.17.8/crates/ruff/src/commands/check.rs), and the test `cookiecutter_globbing_no_project_root`).
- **Marker file.** None, as for the formatter: Ruff runs without a configuration, and has three names for one, `pyproject.toml`, `ruff.toml` and `.ruff.toml` (configuration).
- **Form of a finding.** A block, `F401 [*] …` with ` --> input.py:1:8` and the code below it ([snapshot](https://github.com/astral-sh/ruff/blob/0.17.8/crates/ruff/tests/cli/snapshots/cli__lint__output_format_full.snap)). `--output-format concise` gives a line each, `input.py:1:8: F401 [*] …`.
- **What it writes.** A cache in `.ruff_cache` in the project's root ([`cache-dir`](https://github.com/astral-sh/ruff/blob/0.17.8/crates/ruff_workspace/src/options.rs)), as `ruff format` does. `--no-cache` turns reading it off.

## Standard Ruby

- **Command.** `standardrb file…` corrects with `--fix`, `--fix-unsafely` or `fix: true` in `.standard.yml`. `--no-fix`, "Do not automatically fix failures", overrides the file ([README](https://github.com/standardrb/standard/blob/v1.57.0/README.md), [`merges_settings.rb`](https://github.com/standardrb/standard/blob/v1.57.0/lib/standard/merges_settings.rb)).
- **A named file it excludes.** Standard hands every flag it does not know to RuboCop's option parser and runs RuboCop's own runner (`merges_settings.rb`, [`runners/rubocop.rb`](https://github.com/standardrb/standard/blob/v1.57.0/lib/standard/runners/rubocop.rb)). Its `ignore` list and its default one (`bin/*`, `db/schema.rb`, `vendor/**/*` and others) become RuboCop's `Exclude` ([`configures_ignored_paths.rb`](https://github.com/standardrb/standard/blob/v1.57.0/lib/standard/creates_config_store/configures_ignored_paths.rb)). So `--force-exclusion` works as it does for RuboCop, whose 1.91.0, the version Standard asks for, has it too. Standard's README does not name the flag: this is read from the source.
- **Exit codes.** The README says only that it exits with 0 where the code complies. In the source the exit code is that of RuboCop's runner, 0 or 1. An invalid option is an exception that nothing catches, which ends a Ruby program with 1, so an error is not told from a finding.
- **Marker file.** `.standard.yml`, as for the formatter. Standard needs none, so a project without it is skipped until it replaces `whenFile`.
- **Form of a finding.** `standard: Use Ruby Standard Style (…)` once, then a line for each finding, `file:line:col: message`, indented by two spaces, and a hint to run `standardrb --fix` ([`formatter.rb`](https://github.com/standardrb/standard/blob/v1.57.0/lib/standard/formatter.rb)).

## The TypeScript compiler

- **Command.** `tsc --noEmit` checks the project of the nearest `tsconfig.json`, upwards from the current folder ([`tsc.go`](https://github.com/microsoft/TypeScript/blob/v7.1.2/tsc/internal/execute/tsc.go), `findConfigFile`).
- **Why it takes no file list.** With a file named beside a `tsconfig.json` it stops with "error TS5112: tsconfig.json is present but will not be loaded if files are specified on commandline" (measured).
- **`--pretty false`** keeps the finding shape. `"pretty": true` in `tsconfig.json` appends a summary to the plain lines, and `FORCE_COLOR=1` in the environment turns every finding into a coloured block of another form (both measured, and in [`diagnostics.go`](https://github.com/microsoft/TypeScript/blob/v7.1.2/tsc/internal/execute/tsc/diagnostics.go)). The flag wins over both.
- **Exit codes** ([`compile.go`](https://github.com/microsoft/TypeScript/blob/v7.1.2/tsc/internal/execute/tsc/compile.go)). 0 for success, 1 for diagnostics with the output skipped, 2 for diagnostics with the output generated, 3 to 6 for a project that cannot be built and a cancelled run. Measured with `--noEmit`: 1 for type errors, for an unknown flag and for no `tsconfig.json`, where it prints its help; 2 where the `include` matches no file.
- **Marker file.** `tsconfig.json`.
- **A `tsconfig.json` that only lists references passes unchecked.** With `"files": []` and `references`, `tsc --noEmit` exits with 0 while a referenced project holds an error; `tsc -b --noEmit` finds it (both measured). Such a project writes the linter out.
- **What it writes.** With `incremental` or `composite` it writes `tsconfig.tsbuildinfo` in spite of `--noEmit` (measured). `--incremental false` stops that, but a `composite` project refuses it with TS6379 (measured), so the Preset leaves it out.
- **Repeats.** One program's diagnostics are sorted and freed of duplicates (`SortAndDeduplicateDiagnostics` in [`emit.go`](https://github.com/microsoft/TypeScript/blob/v7.1.2/tsc/internal/execute/tsc/emit.go)). What repeats is the same message at many places, and the same source checked by several programs of a task runner. The shape `tsc` folds both.
- **Form of a finding.** `src/one.ts(1,14): error TS2322: Type 'string' is not assignable to type 'number'.`, its explanation on indented lines below. One without a file starts with `error TS…`.

## Not confirmed

- **Not run**: Biome, `go vet`, RuboCop, Ruff and Standard Ruby are not installed on the machine. What is said of them is read from documentation, source and the projects' own recorded tests.
- **ESLint, Oxlint, the TypeScript compiler and clang-tidy were run at a slightly older version** than the source that was read (see "Versions").
- **Repeats in Biome, ESLint, Oxlint, RuboCop and Ruff.** None of their documents says that a finding is printed once. RuboCop and Ruff remove duplicate files before the run (`target_finder.rb`, and `deduplicate_files` in [`resolver.rs`](https://github.com/astral-sh/ruff/blob/0.17.8/crates/ruff_workspace/src/resolver.rs)). For the other three nothing was found that would print one twice, which is no proof.
- **A Go package that does not compile.** The source skips `go vet` for it and reports the build's failure; the exact text was not seen.
- **Objective-C sources with clang-tidy** were not run.
- **When each flag was introduced** was looked up for ESLint alone. A project on an old version of its tool may meet an unknown flag.

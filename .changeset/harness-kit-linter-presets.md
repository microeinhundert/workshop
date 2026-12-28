---
'@microeinhundert/harness-kit': minor
---

`lint-on-stop` knows eight more linters by name: `{ preset: 'biome' }`, `'eslint'`, `'go-vet'`, `'oxlint'`, `'rubocop'`, `'ruff'`, `'standardrb'` and `'tsc'`. Each brings its command, the files it takes and what to do when it is missing. None corrects a file, and a changed file your project tells the tool to ignore does not hold the turn. `go-vet` and `tsc` check the project once when one of their files changed, and `rubocop` and `standardrb` run behind `bundle exec` where a `Gemfile.lock` is. `eslint` needs ESLint 8.51 or later with an `eslint.config.js`: write the linter out for a project that still has an `.eslintrc` file. The presets reference lists what each linter needs of your project.

A linter that cannot run, such as an ESLint without a configuration or a RuboCop whose gems are not installed, holds the turn as one that could not run, and the agent is told to make it run instead of fixing your files. The kit tells by the exit code, which each preset knows. For a linter you write out, name the exit code of its findings in `findingsExitCode`.

The presets `rubocop`, `ruff` and `standardrb` of `format-on-edit` leave a file alone that your project excludes. Until now they formatted it after an edit.

The `biome` preset runs with a `biome.jsonc`, `.biome.json` or `.biome.jsonc` too, and the `rubocop` preset with a `.config/.rubocop.yml` or `.config/rubocop/config.yml`. If you replaced `whenFile` for one of these names, you can remove it.

A changed file whose path starts with `@` reaches a linter as that file, never as a list of more arguments.

The output of a failed linter or stop command reaches the agent without the blank lines it starts with, as ESLint's does.

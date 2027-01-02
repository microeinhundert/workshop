# @microeinhundert/perihelion-stage-cli

This package contains `stage`, the command line of the Perihelion stage. It builds, generates, tests, runs and drives the stage on a Mac or on Linux, and measures its captures. It also checks the C++, the shaders and the comments of the stage. The package is private.

## Usage

Run a command in the folder that contains `Perihelion.uproject`:

```sh
npx --no-install stage capture --view floor --time 7.9
```

`npx --no-install stage --help` lists the commands. `--help` after a command describes its flags.

## Reference

- **The folder.** In a folder without `Perihelion.uproject`, each command fails and says so.
- **Without the engine.** `stage fmt`, `stage comments`, `stage compare images`, `stage sync track`, `stage sync measure` and `stage sync pictures` run on any computer. The other commands need a Mac or Linux, and most of them need Unreal Engine 5.9.
- **Exit codes.** If a program of the engine fails, `stage` ends with the exit code of that program.
- **Output.** Standard output contains only the answer of a command. All other messages go to standard error.

## Development

The tests need no engine: they use stand-ins for it, and they read the sources of the stage. `npm run test:model-checks` checks the model of the line in which engine runs wait. `npm run test` does not run it. Contributors read the [`AGENTS.md`](../../AGENTS.md) of the project.

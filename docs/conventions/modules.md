# Modules

## Where a module sits

- `house/package-layout` holds the folders ([ADR 0007](../adr/0007-one-source-layout.md)). A slice, `src/features/<slice>/`, has `model/` (schemas, pure decisions), `lib/` (effects, use cases) and `api/` (processes, files, HTTP), and in an application `ui/` and `client/`; `src/shared/` has the same folders for what several slices share, and `src/app/` composes them.
- A module sits where its role is, not where its caller is: a pure function is domain code in `model/` even when only `lib/` calls it. A concept, port or error that one slice owns lives in that slice, in the lowest one that uses it; an application's `src/shared/` holds what no single slice owns, its shell included; a UI package holds only what any Effect UI application could use.
- Code a tool runs as configuration sits with the adapter it plugs into: a Vite plugin or configuration factory in `src/app/vite/`, a command's logic in `src/app/cli/`, a lint rule in `src/app/lint/`. The `*.config.ts` files at the package root only call them.
- File names that no rule holds: a second Vitest suite of one module is `<module>.<aspect>.test.ts`, a Playwright suite `<flow>.spec.ts`; a TLA+ model is `tooling/models/<Module>.tla` with `<Module>.cfg` and `<Module><Variant>.cfg`, in PascalCase as TLA+ names its modules.

## Generic code apart from one vendor's or case's

- Generic code and the code of one vendor or one case live in separate modules, and the second kind says whose it is in its file name or a folder's. `house/vendor-module-name` reports a module that names a vendor in an export or a string where its path does not. Review looks for what no rule sees:
  - a helper that works for any caller and stayed in the file of its first one;
  - a name too vague to say what the module is for, or one that promises more than the module does;
  - a module that serves one kind under a general name in a package about that vendor (a release tool and npm);
  - one case among several of the code's own (a device, a kind of asset) mixed into the code for all of them, in C++ and shaders too.
- A Vite plugin factory returns `Plugin`, or `readonly Plugin[]` when it combines several, and an `Effect` of either only where building the plugin must run effects. Its module holds only what that plugin needs: an option several modules share gets a module of its own.

## The order inside a module

- Mutually recursive helpers: lint allows neither hoisted functions nor use before definition. Extract the non-recursive step into its own arrow declared first, pass the recursive step in as a parameter, or fold the pair into one function that matches on the node; do not disable the rule.
- Class members are sorted by `lint --fix`. A member whose initializer reads another through `this` goes after it, which overrides the alphabetical order.
- A data table is an array of one-line objects of literal values or of tuples: `house/require-multiline-objects` exempts such a row, and a row with any other value (a name, a call) takes one member per line.

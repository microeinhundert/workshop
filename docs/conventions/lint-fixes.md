# Lint fixes and key order

## Applying fixes

- `npx effect-tsgo --tsrs-lint vp lint --fix <files>` in the package applies every fixable rule in the files, not only the one being worked on: review the whole diff. A bare `npx vp lint --fix` stops, since only the wrapper loads the `effecttsgo` plugin.
- `npm run lint:fix -- [package...]` in `packages/oxlint-config` applies every fix in one run, drops the imports a fix orphans and formats the result.
- A comment line past the width that a rename caused takes fix, format, fix, format in that order, since the formatter leaves comment text alone. `lint:fix` does it.

## A rename or rewrite across the workspace

- A scope-aware rename or rewrite across the workspace is a house rule with a fixer, since neither TypeScript's API nor `oxc-parser` offers one: a rule reads the scopes of the file (`resolveVariable` of `packages/oxlint-config/src/shared/lib/scope.ts`). Write it from [the template](../../packages/oxlint-config/docs/adding-a-rule.md#the-template-to-copy), apply it, then keep it when it prevents the old form returning or delete it with the sweep.
- Replace only the identifier's name (`fixer.replaceTextRange` over its length): the range of a declaration's identifier includes its type annotation, which replacing the whole node would drop.

## The order of keys

- `perfectionist` removes all white space from a key before it compares keys, so `'update Number.increment'` follows `'updateAndGet Number.increment'`. Do not sort such keys by eye.
- A map read in its key order says `Key order matters.` in the comment right above its declaration, and the rule leaves it as written. A list of entries is still the clearer form where the order is the point.
- The keys of a `FileTree` literal (`@microeinhundert/test-kit`) stay in the order lint demands, since a tree literal is read by path.

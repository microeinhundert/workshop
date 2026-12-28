# Lint fixes and key order

## Applying fixes

- Lint fixes run through the same command as lint: `npx effect-tsgo --tsrs-lint vp lint --fix <files>` in the package. A bare `npx vp lint --fix` stops with a message naming this command, because the `effecttsgo` plugin of the preset is loaded only by the `effect-tsgo` wrapper (`packages/oxlint-config/src/app/check-wrapper.ts` checks it). The fix applies every fixable rule in the files, not only the one being worked on: `perfectionist/sort-classes` reorders class members around a renamed method, so review the whole diff it leaves. To apply every fix in one run, `npm run lint:fix -- [package...]` in `packages/oxlint-config` (a package by directory name, every package without one) repeats `vp lint --fix --fix-suggestions .` until its report stops changing, which also drops the imports a fix orphans, runs `vp fmt` over the result and prints what no fix could repair; a plain `--fix` leaves orphaned imports and unformatted output, and applies nothing outside the paths it is given.
- A comment line past the width that a rename caused is restored by `lint --fix` and then `vp fmt` (`house/max-comment-width` says so): the formatter, oxfmt, only reformats code and leaves comment text alone, so it cannot carry the rewrap and both steps are needed, in the order fix, format, fix, format. `npm run lint:fix` of a package is the one command that runs them; in an agent's session the harness formats after each fix that leaves no problem ([Commands and permissions](../agents/commands-and-permissions.md)), so there the fix is run twice.

## A rename or rewrite across the workspace

- A scope-aware, workspace-wide rename or rewrite is a house rule with a fixer, run with the fix command above in each package: the installed `typescript@7` ships no JavaScript API (its `lib/` holds only `tsc.js` and `getExePath.js`) and `oxc-parser` returns a syntax tree without scope data, while a rule reads the scopes of the file (`resolveVariable` of `packages/oxlint-config/src/shared/lib/scope.ts`) and replaces text through `fixer`. Write the rule in `packages/oxlint-config/src/app/lint/`, register it in `src/app/lint/registry/`, enable it, apply it, then keep it when it prevents the old form returning or delete it with the sweep. Example, renaming the binding `oldName` and its reads:

  ```ts
  Identifier: (node) => {
    const isOld = node.name === 'oldName' && Option.isSome(resolveVariable(context.sourceCode, node));

    if (isOld) {
      context.report({ fix: (fixer) => fixer.replaceTextRange([node.range[0], node.range[0] + node.name.length], 'newName'), messageId: 'rename', node });
    }
  },
  ```

  The fixer replaces only the name, because the range of a declaration's identifier includes its type annotation (`node.typeAnnotation`), which replacing the whole node would drop.

## The order of keys

- Keys with spaces: `perfectionist` removes all white space from a key before it compares keys (`build-string-formatter.js` of `eslint-plugin-perfectionist`), so a key sorts as if its spaces were absent: `'update Number.increment'` is compared as `'updateNumber.increment'` and follows `'updateAndGet Number.increment'` (`'updateA…'` before `'updateN…'`), as in `packages/oxlint-config/src/app/lint/prefer-mutable-ref-step.ts`. The `specialCharacters` option does not change this. Do not sort such keys by eye; `npx effect-tsgo --tsrs-lint vp lint --fix <files>` sorts them.
- Keys whose order means something: `perfectionist/sort-objects` sorts an object's keys and its `--fix` reorders them, so a map read in its key order (a ranking, a sequence) says `Key order matters.` in the comment right above its declaration, and the rule leaves it as written (`packages/oxlint-config/src/app/perfectionist-rules.ts`, tested in `tests/app/preset.sort-objects.test.ts`). A list of entries is still the clearer form where the order is the point.
- File trees: the keys of a `FileTree` literal (`@microeinhundert/test-kit`) stay in the order `perfectionist/sort-objects` demands, case-insensitive and natural, so `packages/README.md` follows `packages/alpha/package.json`; the rule is not exempted for them, because a tree literal is read by path, not as a directory listing.

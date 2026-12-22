import { type Exemptions, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: Exemptions = [
  {
    // These suites hand the parser and the renderer command lines to read, `git` and `gh` among them; none is run.
    files: ['tests/features/invocation/model/command-rendering.test.ts', 'tests/features/parser/model/parse.test.ts'],
    rules: {
      'house/no-raw-git-command': 'off',
    },
  },
  {
    // The suite reads a line as the first of its process, many times: it drops the parser's modules from Vitest's
    // registry (`vi.resetModules`) and imports them anew, so that no pattern is compiled and no Schema built yet. It
    // puts no double in their place.
    files: ['tests/features/parser/model/parse.stack-edge.test.ts'],
    rules: {
      'house/no-vitest-spies': 'off',
    },
  },
  {
    // The syntax tree is recursive: a script holds commands, which hold scripts, so some class names one declared after
    // it, inside the `Schema.suspend` thunk that defers reading it until the class exists. For the same reason it is
    // one module past the line limit: every node from a word to a script is on that cycle, and splitting it would make
    // two modules that import each other as they load.
    files: ['src/features/syntax/model/syntax-tree.ts'],
    rules: {
      'eslint/max-lines': 'off',
      'eslint/no-use-before-define': 'off',
    },
  },
];

export default defineConfig(
  packageConfig({
    exemptions: PACKAGE_EXEMPTIONS,
  }),
);

import { type Exemptions, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { defineConfig } from 'vite-plus';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: Exemptions = [
  {
    // The two places that spawn a process and hold its handle: they read both outputs to their end.
    files: ['src/shared/lib/run-process.ts', 'src/shared/lib/stream-process-lines.ts'],
    rules: {
      'house/no-raw-child-process-spawn': 'off',
    },
  },
  {
    // The one place that reads the platform's listing with types: it looks at an entry the listing cannot type itself.
    files: ['src/shared/lib/folder-walk.ts'],
    rules: {
      'house/no-untyped-folder-walk': 'off',
    },
  },
  {
    // The home of the two guards, which every other module imports.
    files: ['src/shared/lib/json-value.ts'],
    rules: {
      'house/prefer-json-guard': 'off',
    },
  },
  {
    // The two functions the other packages ask in place of the test: each guards it, and what it reads of the error.
    files: ['src/shared/lib/thrown-error.ts', 'src/shared/lib/thrown-text.ts'],
    rules: {
      'house/no-predicate-is-error': 'off',
    },
  },
  {
    // `causeProblem` reads more of an error than `thrownError` gives, its cause and its own fields, and guards every
    // look at it itself (`Option.liftThrowable`), so it answers for any value too.
    files: ['src/shared/lib/cause-problem.ts'],
    rules: {
      'house/no-predicate-is-error': 'off',
    },
  },
];

export default defineConfig(
  packageConfig({
    exemptions: PACKAGE_EXEMPTIONS,
  }),
);

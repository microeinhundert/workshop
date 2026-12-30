/**
 * Suites that run apart from the usual run of a package: the configuration
 * they run with, beside the package's `vite.config.ts`, and their files.
 */
interface SuitesApart {
  readonly config: `${string}.config.ts`;
  readonly files: `tests/**/*.${string}.test.ts`;
}

/**
 * The suites that take minutes where the others take seconds, by the name of their run:
 * `npm run test:<name>` runs them with their configuration (`suitesApart`), and `npm test`
 * and `npm run test:coverage` leave them out (`HOUSE_EXCLUDE`). The checks of every page
 * of a docs site drive a browser; the model checks run `everystate` on the TLA+ models.
 */
export const SUITES_APART = {
  'every-page': {
    config: 'every-page.config.ts',
    files: 'tests/**/*.every-page.test.ts',
  },
  models: {
    config: 'model-checks.config.ts',
    files: 'tests/**/*.model.test.ts',
  },
} as const satisfies {
  readonly [run: string]: SuitesApart;
};

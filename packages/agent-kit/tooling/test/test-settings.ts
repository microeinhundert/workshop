/**
 * The model checks: suites that run `everystate` over the TLA+ models of `tooling/models/`, about 6 s for each of the
 * configurations. `vite.config.ts` leaves them out, so `npm test` and `npm run test:coverage` skip them;
 * `npm run test:models` runs them with the configuration of their own, `model-checks.config.ts` in this folder, and CI
 * runs that as the turbo task `test:models`, which reruns only when a model or its test changed.
 */
export const MODEL_SUITES = ['tests/**/*.model.test.ts'];

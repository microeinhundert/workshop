/**
 * What React Doctor leaves out in this package, beside the root's `doctor.config.ts`.
 */
const EXEMPTIONS = {
  rules: {
    // `happy-dom` is the environment a test file names in its `@vitest-environment`
    // comment, which React Doctor does not read, and it cannot leave out one package alone.
    'react-doctor/unused-dev-dependency': 'off',
  },
};

export default EXEMPTIONS;

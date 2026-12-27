/**
 * What React Doctor leaves out in this app, beside the root's `doctor.config.ts`.
 */
const EXEMPTIONS = {
  ignore: {
    overrides: [
      {
        // The state is the place itself, which is never replaced, so there is no setter to name. React's `useRef` is
        // changed by assignment, which `house/no-mutation` refuses.
        files: ['src/shared/lib/use-mutable-ref.ts'],
        rules: ['react-doctor/hook-use-state'],
      },
    ],
  },
  rules: {
    // `happy-dom` is the environment a test file names in its `@vitest-environment` comment, which React Doctor does
    // not read, and it cannot leave out one package alone.
    'react-doctor/unused-dev-dependency': 'off',
  },
};

export default EXEMPTIONS;

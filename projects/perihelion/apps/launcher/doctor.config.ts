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
      {
        // The router and the screen a story holds are made once for
        // each story and never replaced, so there is no setter to name.
        files: ['.storybook/held-launcher.tsx'],
        rules: ['react-doctor/hook-use-state'],
      },
      {
        // They hand their elements the props that the hooks of react-aria make for them,
        // of react-aria's own types. Which ones they are changes with its version, and
        // one that is left out here would take a key, a press or the focus away.
        files: ['src/shared/ui/notice.tsx', 'src/shared/ui/timeline.tsx'],
        rules: ['react-doctor/jsx-props-no-spreading'],
      },
      {
        // A story hands its part the props Storybook gives it whole, so that its controls reach every one of them, and
        // gives a handler that nothing depends on as `constVoid`, which says so.
        files: ['.storybook/**/*.tsx', 'src/**/*.stories.tsx'],
        rules: ['react-doctor/jsx-handler-names', 'react-doctor/jsx-props-no-spreading'],
      },
    ],
  },
  rules: {
    // `happy-dom` is the environment a test file names in its `@vitest-environment`
    // comment, which React Doctor does not read, and it cannot leave out one package alone.
    'react-doctor/unused-dev-dependency': 'off',
  },
};

export default EXEMPTIONS;

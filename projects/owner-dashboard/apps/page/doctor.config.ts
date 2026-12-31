/**
 * What React Doctor leaves out in this app, beside the root's `doctor.config.ts`.
 */
const EXEMPTIONS = {
  ignore: {
    overrides: [
      {
        // The place of the messages and the store of a story are made
        // once and never replaced, so there is no setter to name.
        files: ['.storybook/example-page.tsx', 'src/app/use-owner-changes.ts', 'src/shared/ui/short-messages.stories.tsx'],
        rules: ['react-doctor/hook-use-state'],
      },
      {
        // React Aria marks a part that may still change with `UNSTABLE_`,
        // and `house/no-rename-alias` keeps an import under its own name.
        files: ['src/shared/ui/short-messages.tsx'],
        rules: ['react-doctor/jsx-pascal-case'],
      },
    ],
  },
};

export default EXEMPTIONS;

/**
 * What React Doctor leaves out in this app, beside the root's `doctor.config.ts`.
 */
const EXEMPTIONS = {
  ignore: {
    overrides: [
      {
        // Each hands a component of fumadocs an object of fumadocs' own type, so the type check knows what reaches it.
        // Its optional props cannot be listed one by one: fumadocs takes them left out, never `undefined`.
        files: ['src/pages/docs/docs-page/docs-page.tsx', 'src/pages/home-page/home-page.tsx', 'src/shared/ui/message-page.tsx', 'src/shared/ui/search-dialog.tsx'],
        rules: ['react-doctor/jsx-props-no-spreading'],
      },
    ],
  },
};

export default EXEMPTIONS;

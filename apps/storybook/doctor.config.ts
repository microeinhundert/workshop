/**
 * What React Doctor leaves out in this package, beside the root's `doctor.config.ts`.
 */
const EXEMPTIONS = {
  ignore: {
    overrides: [
      {
        // The few tags and the id of one story are looked through once: React Doctor takes the callback of
        // `Option.filter` for a loop.
        files: ['src/shared/model/story-picture.ts', 'src/shared/model/tested-story.ts'],
        rules: ['react-doctor/js-set-map-lookups'],
      },
    ],
  },
  rules: {
    // Storybook loads `@typescript/native` by the name `docgenSpecifier` gives it, which is no import, and React Doctor
    // cannot leave out one package alone.
    'react-doctor/unused-dependency': 'off',
  },
};

export default EXEMPTIONS;

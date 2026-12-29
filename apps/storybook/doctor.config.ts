/**
 * What React Doctor leaves out in this package, beside the root's `doctor.config.ts`.
 */
const EXEMPTIONS = {
  ignore: {
    overrides: [
      {
        // The few tags and the id of one story are looked through once:
        // React Doctor takes the callback of `Option.filter` for a loop.
        files: ['src/shared/model/story-picture.ts', 'src/shared/model/tested-story.ts'],
        rules: ['react-doctor/js-set-map-lookups'],
      },
    ],
  },
};

export default EXEMPTIONS;

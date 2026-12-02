import type { SeededState } from '#src/features/run/lib/fresh-site.ts';

/**
 * A state the Site is captured in: what it is seeded with, named after its capture spec `<name>.spec.ts` in
 * `src/features/capture/api/specs/`, which visits its pages and opens its dialogs.
 */
interface CaptureState extends SeededState {
  readonly name: string;
}

/**
 * Every state the Site is captured in, which together reach every page and every state of a page: a user without a
 * key, a user with a key and no images, a library of completed and failed images, the Snapshot Finder's gallery, and
 * generation groups in progress and completed.
 */
export const CAPTURE_STATES: readonly CaptureState[] = [
  {
    bflBehaviour: 'success',
    name: 'no-key',
    scenario: [],
  },
  {
    bflBehaviour: 'success',
    name: 'connected-empty',
    scenario: [
      {
        builder: 'connected-key',
      },
    ],
  },
  {
    bflBehaviour: 'success',
    name: 'library',
    scenario: [
      {
        builder: 'completed-generations',
        count: 3,
      },
      {
        builder: 'failed-generation',
      },
    ],
  },
  {
    bflBehaviour: 'success',
    name: 'snapshots',
    scenario: [
      {
        builder: 'connected-key',
      },
    ],
  },
  {
    bflBehaviour: 'success',
    name: 'groups',
    scenario: [
      {
        builder: 'completed-generations',
        count: 1,
      },
      {
        builder: 'group-in-progress',
        size: 3,
      },
    ],
  },
];

/**
 * Folder of a capture spec, inside this package.
 */
const CAPTURE_SPECS = 'src/features/capture/api/specs';

/**
 * The capture spec of a state, by its path inside this package.
 */
export const captureSpec = (state: CaptureState) => {
  return `${CAPTURE_SPECS}/${state.name}.spec.ts`;
};

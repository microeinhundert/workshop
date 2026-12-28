import { Array, Record } from 'effect';
import { ALL_REACT_DOCTOR_RULE_KEYS } from 'oxlint-plugin-react-doctor/core';
import { defineConfig } from 'react-doctor/api';

/**
 * Every rule React Doctor has, as an error: a third of them are off by default, and a rule a later version adds is on
 * from its first run.
 */
const EVERY_RULE = Record.fromEntries(
  Array.map(Array.fromIterable(ALL_REACT_DOCTOR_RULE_KEYS), (key) => {
    return [key, 'error'] as const;
  }),
);

/**
 * How React Doctor reads the React code of this repository, for the `react-doctor` Check of
 * `@microeinhundert/repository-checks` and for a run by hand (`npm run react-doctor -- --project <folder>`). A rule is
 * off only where it is wrong here or another gate already does its work, each with its reason. What is wrong in one
 * workspace alone is left out in that workspace's own `doctor.config.ts`, which adds to this one.
 *
 * It sends nothing: no score, no shared report, no question about the dependencies. Usage data and crash reports have
 * no setting here, so the Check and the script turn them off.
 */
export default defineConfig({
  blocking: 'warning',
  noScore: true,
  rules: {
    ...EVERY_RULE,
    // The JSX runtime is automatic (`jsx: react-jsx`), so no module needs React in scope.
    'react-doctor/react-in-jsx-scope': 'off',
    // The `unused-exports` Check finds these over the whole repository, where React Doctor sees one workspace at a time.
    'react-doctor/unused-export': 'off',
    'react-doctor/unused-type': 'off',
  },
  share: false,
  supplyChain: {
    enabled: false,
  },
  surfaces: {
    // By default a run passes whatever these find: rules about the look, and what stands in a test or a story.
    ciFailure: {
      includeFileContexts: ['test', 'story'],
      includeTags: ['design'],
    },
  },
});

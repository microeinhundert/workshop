import { ruleTester } from '@microeinhundert/oxlint-config/rule-tester';

import { onlyLaneDeploymentWritesStatuses } from '#tooling/lint/only-lane-deployment-writes-statuses.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'statusWrite',
};

ruleTester.run('release-kit-writes/only-lane-deployment-writes-statuses', onlyLaneDeploymentWritesStatuses, {
  invalid: [
    {
      code: 'gitHub.createDeploymentStatus(deployment.id, status);',
      errors: [ERROR],
      name: 'a call on the port',
    },
    {
      code: "gitHub['createDeploymentStatus'](deployment.id, status);",
      errors: [ERROR],
      name: 'a call by a string key',
    },
    {
      code: 'createDeploymentStatus(deployment.id, status);',
      errors: [ERROR],
      name: 'a call of a bare identifier',
    },
    {
      code: 'const { createDeploymentStatus } = gitHub;',
      errors: [ERROR],
      name: 'a destructured declaration',
    },
    {
      code: 'const write = ({ createDeploymentStatus }) => createDeploymentStatus(deployment.id, status);',
      errors: [ERROR, ERROR],
      name: 'a destructured parameter, with its call',
    },
  ],
  valid: ['gitHub.createDeployment(release);', 'const { createDeployment } = gitHub;', 'const write = { createDeploymentStatus: write };'],
});

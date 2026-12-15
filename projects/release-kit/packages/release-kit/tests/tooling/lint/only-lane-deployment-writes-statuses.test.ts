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
  ],
  valid: ['gitHub.createDeployment(release);', 'const write = { createDeploymentStatus: createDeploymentStatus(connection) };', 'createDeploymentStatus(deployment, status);'],
});

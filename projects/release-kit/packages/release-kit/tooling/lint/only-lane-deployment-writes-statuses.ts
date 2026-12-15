import { memberName } from '@microeinhundert/oxlint-config/rule-kit';
import { Option } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

/**
 * The port method that writes a Deployment's status.
 */
const STATUS_WRITE = 'createDeploymentStatus';

/**
 * Forbids a call of the port's `createDeploymentStatus`: a Deployment's statuses are written in
 * `src/features/steps/lib/lane-deployment.ts` alone (`advance` and `markRejected`), which check the table of status
 * transitions first, so a write anywhere else could move a closed Deployment. That module is exempted in the
 * package's configuration.
 */
export const onlyLaneDeploymentWritesStatuses = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        if (node.callee.type !== 'MemberExpression' || !Option.contains(memberName(node.callee), STATUS_WRITE)) {
          return;
        }

        context.report({
          messageId: 'statusWrite',
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: "Forbid writing a Deployment's status outside `lane-deployment.ts`.",
    },
    messages: {
      statusWrite: "Write a Deployment's status through `advance` or `markRejected` of `src/features/steps/lib/lane-deployment.ts`, the one module that checks the table of status transitions first.",
    },
    type: 'problem',
  },
});

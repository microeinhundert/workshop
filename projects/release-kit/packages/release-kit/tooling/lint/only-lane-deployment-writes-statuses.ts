import { memberName, staticKeyName } from '@microeinhundert/oxlint-config/rule-kit';
import { Function, Match, Option } from 'effect';
import { defineRule, type ESTree } from 'vite-plus/lint/plugins';

/**
 * The port method that writes a Deployment's status.
 */
const STATUS_WRITE = 'createDeploymentStatus';

/**
 * Whether a callee is the port's `createDeploymentStatus`, as a member (`gitHub.createDeploymentStatus`) or as a bare
 * identifier of that name.
 */
const callsStatusWrite = (callee: ESTree.Expression): boolean => {
  return Match.value(callee).pipe(
    Match.discriminator('type')('MemberExpression', (member) => {
      return Option.contains(memberName(member), STATUS_WRITE);
    }),
    Match.discriminator('type')('Identifier', ({ name }) => {
      return name === STATUS_WRITE;
    }),
    Match.orElse(Function.constFalse),
  );
};

/**
 * Forbids reaching the port's `createDeploymentStatus` anywhere but `src/features/steps/lib/lane-deployment.ts`: a call
 * of the member (`gitHub.createDeploymentStatus(…)`, `gitHub['createDeploymentStatus'](…)`), a call of a bare
 * identifier of that name, and a destructuring that pulls the member out (`const { createDeploymentStatus } = gitHub`).
 * A Deployment's statuses are written there alone (`advance` and `markRejected`), which check the table of status
 * transitions first, so a write anywhere else could move a closed Deployment. That module is exempted in the package's
 * configuration.
 */
export const onlyLaneDeploymentWritesStatuses = defineRule({
  create: (context) => {
    return {
      CallExpression: (node) => {
        if (!callsStatusWrite(node.callee)) {
          return;
        }

        context.report({
          messageId: 'statusWrite',
          node,
        });
      },
      Property: (node) => {
        if (node.parent.type === 'ObjectPattern' && Option.contains(staticKeyName(node), STATUS_WRITE)) {
          context.report({
            messageId: 'statusWrite',
            node,
          });
        }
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

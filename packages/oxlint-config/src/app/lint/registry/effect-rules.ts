import type { RuleTable } from '../../../shared/lib/rule-plugin.ts';
import { commandInIssuerFile } from '../command-in-issuer-file.ts';
import { consistentServiceDefinition } from '../consistent-service-definition.ts';
import { effectFnSpanName } from '../effect-fn-span-name.ts';
import { failureModuleName } from '../failure-module-name.ts';
import { logEventName } from '../log-event-name.ts';
import { noSemaphoreInWorkers } from '../no-semaphore-in-workers.ts';
import { noStructuralNodeCompare } from '../no-structural-node-compare.ts';
import { redactedSecretConfig } from '../redacted-secret-config.ts';
import { requireChildProcessExtendEnv } from '../require-child-process-extend-env.ts';
import { requireChildProcessForceKill } from '../require-child-process-force-kill.ts';
import { requireChildProcessStdin } from '../require-child-process-stdin.ts';
import { requireIterationConcurrency } from '../require-iteration-concurrency.ts';
import { requireProcessGraceConstant } from '../require-process-grace-constant.ts';
import { requirePubsubShutdown } from '../require-pubsub-shutdown.ts';
import { requireServiceOf } from '../require-service-of.ts';
import { resultFunctionName } from '../result-function-name.ts';
import { serviceBindingName } from '../service-binding-name.ts';
import { singleServiceModule } from '../single-service-module.ts';
import { taggedErrorReasonUnion } from '../tagged-error-reason-union.ts';

/**
 * Rules on Effect idioms: services, failures, logging, secrets and child processes.
 */
export const effectRules: RuleTable = {
  'command-in-issuer-file': {
    level: 'error',
    rule: commandInIssuerFile,
  },
  'consistent-service-definition': {
    level: 'error',
    rule: consistentServiceDefinition,
  },
  'effect-fn-span-name': {
    level: 'error',
    rule: effectFnSpanName,
  },
  'failure-module-name': {
    level: 'error',
    rule: failureModuleName,
  },
  'log-event-name': {
    level: 'error',
    rule: logEventName,
  },
  'no-semaphore-in-workers': {
    level: 'off',
    note: 'A package that bundles into a Worker enables it for src/**; a limit shared across requests is a fair permit line there.',
    rule: noSemaphoreInWorkers,
  },
  'no-structural-node-compare': {
    level: 'error',
    rule: noStructuralNodeCompare,
  },
  'redacted-secret-config': {
    level: 'error',
    rule: redactedSecretConfig,
  },
  'require-child-process-extend-env': {
    level: 'error',
    rule: requireChildProcessExtendEnv,
  },
  'require-child-process-force-kill': {
    level: 'error',
    rule: requireChildProcessForceKill,
  },
  'require-child-process-stdin': {
    level: 'error',
    rule: requireChildProcessStdin,
  },
  'require-iteration-concurrency': {
    level: 'error',
    rule: requireIterationConcurrency,
  },
  'require-process-grace-constant': {
    level: 'off',
    note: "Enabled for source, tests, tooling and scripts below; `@microeinhundert/oxlint-config`, which effect-kit's lint configuration comes from, cannot import effect-kit and exempts its own scripts and tests.",
    rule: requireProcessGraceConstant,
  },
  'require-pubsub-shutdown': {
    level: 'off',
    note: 'Enabled for source below; a test makes a PubSub for one case, which ends with it.',
    rule: requirePubsubShutdown,
  },
  'require-service-of': {
    level: 'error',
    rule: requireServiceOf,
  },
  'result-function-name': {
    level: 'error',
    rule: resultFunctionName,
  },
  'service-binding-name': {
    level: 'error',
    rule: serviceBindingName,
  },
  'single-service-module': {
    level: 'off',
    note: 'A package enables it where its rule applies: an application that runs as a Worker.',
    rule: singleServiceModule,
  },
  'tagged-error-reason-union': {
    level: 'error',
    rule: taggedErrorReasonUnion,
  },
};

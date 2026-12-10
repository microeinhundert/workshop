/**
 * `@microeinhundert/workspace-checks`: the library a configuration and a repository's own Checks import, each module
 * named once. It names, so far, what a configuration needs to place Checks written in code and to build them with a
 * constructor; the command line and the rest of the library follow.
 */

export { type Check, type CheckContext, type CheckId, CheckIdSchema, type CheckRun, type CheckServices, type Finding, type Violation } from '#src/features/check/model/check.ts';

export { type CheckConstructor, checkConstructor, type CheckConstructorDefinition, type ConstructedCheckEntry } from '#src/features/config/model/check-constructor.ts';

export { type ConfigEntryInput, type ConfigInput, defineConfig } from '#src/features/config/model/define-config.ts';

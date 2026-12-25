import { Array, Predicate, Schema } from 'effect';

import { PackageNameSchema, VersionReferenceSchema, VersionSchema } from '#src/features/approval/model/version-reference.ts';
import { LaneNameSchema } from '#src/features/config/model/release-config.ts';
import { type ReleaseEvent, ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';

/**
 * A manual run's inputs as the reusable workflow passes them, each checked by the Schema the event holds it with:
 * `target` (a package name), `version` (a semantic version) and `lane` (a lane name), which make the event's `deploy`
 * together; `reject` (a `<package>@<version>` reference) and `dryRun`.
 */
export const ManualInputsSchema = Schema.Struct({
  dryRun: Schema.Literal(true).pipe(Schema.optionalKey),
  lane: LaneNameSchema.pipe(Schema.optionalKey),
  reject: VersionReferenceSchema.pipe(Schema.optionalKey),
  target: PackageNameSchema.pipe(Schema.optionalKey),
  version: VersionSchema.pipe(Schema.optionalKey),
});

/**
 * A manual run's inputs.
 */
export type ManualInputs = typeof ManualInputsSchema.Type;

/**
 * The inputs that name a deploy, in the order a message lists them.
 */
const DEPLOY_INPUTS = ['target', 'version', 'lane'] as const satisfies readonly (keyof ManualInputs)[];

/**
 * `reject` records a rejection and nothing else, so no other input goes with it.
 */
const rejectProblems = (inputs: ManualInputs) => {
  const others = [inputs.target, inputs.version, inputs.lane, inputs.dryRun];

  if (Predicate.isUndefined(inputs.reject) || Array.every(others, Predicate.isUndefined)) {
    return [];
  }

  return ['`reject` stands alone: run it without `target`, `version`, `lane` and `dry-run`.'];
};

/**
 * `target`, `version` and `lane` name one deploy together, so a run names all three or none.
 */
const deployProblems = (inputs: ManualInputs) => {
  const missing = Array.filter(DEPLOY_INPUTS, (key) => {
    return Predicate.isUndefined(inputs[key]);
  });

  if (Array.isReadonlyArrayEmpty(missing) || missing.length === DEPLOY_INPUTS.length) {
    return [];
  }

  const verb = Predicate.isTupleOf(missing, 1) ? 'is' : 'are';

  const named = Array.map(missing, (key) => {
    return `\`${key}\``;
  });

  return [`\`target\`, \`version\` and \`lane\` go together, naming the version to deploy into the lane: ${Array.join(named, ' and ')} ${verb} missing.`];
};

/**
 * The problems of a manual run's inputs, each one sentence; none where they fit together. Every stage checks them
 * before it acts, so an invalid combination fails before anything is written; whether the target, the lane and the
 * version they name may deploy is the planner's check (`eventProblems`), which reads the observed state.
 */
export const manualRunProblems = (inputs: ManualInputs): readonly string[] => {
  return [...rejectProblems(inputs), ...deployProblems(inputs)];
};

/**
 * The event of a manual run on a branch with inputs that fit together ({@link manualRunProblems}): `target`, `version`
 * and `lane` become its `deploy`.
 */
export const manualRunEvent = (branch: string, inputs: ManualInputs): ReleaseEvent => {
  const { lane, target, version, ...others } = inputs;

  if (Predicate.isUndefined(target) || Predicate.isUndefined(version) || Predicate.isUndefined(lane)) {
    return ReleaseEventSchema.cases.dispatch.make({
      ...others,
      branch,
    });
  }

  return ReleaseEventSchema.cases.dispatch.make({
    ...others,
    branch,
    deploy: {
      lane,
      version: {
        version,
        workspace: target,
      },
    },
  });
};

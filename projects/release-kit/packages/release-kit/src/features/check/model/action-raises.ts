import { isJsonArray, isJsonObject } from '@microeinhundert/effect-kit';
import { Array, Equal, Option, pipe, Predicate, Record, Result, Schema, String, Struct } from 'effect';
import { Yaml } from 'effect/encoding';

import { isRaisedRange } from '#src/features/check/model/range-raises.ts';
import { isRaisedVersion, partialVersion } from '#src/features/check/model/version-raises.ts';

/**
 * A line that uses an action, or a workflow, of a repository: its text up to the
 * ref, the ref, and the comment behind it. An owner's name holds no dot, so a folder
 * of the repository at hand (`./`) is none, whatever its name; nor is an image.
 */
const USES_LINE = /^(?<action>\s*(?:- +)?uses: +(?<quote>["']?)[\w-]+(?:\/[\w.-]+)+@)(?<ref>[^\s"'@#]+)\k<quote>(?:\s+(?<comment>#(?:.*\S)?))?\s*$/u;

/**
 * The parts of a line, as {@link USES_LINE} names them: the group of a comment left out is there and `undefined`.
 */
const UsesSchema = Schema.Struct({
  action: Schema.String,
  comment: Schema.UndefinedOr(Schema.String),
  ref: Schema.String,
});

/**
 * The parts of a line as a value.
 */
type Uses = typeof UsesSchema.Type;

/**
 * Reads the parts of a line from the groups of a match, none where nothing matched.
 */
const decodeUses = Schema.decodeUnknownOption(UsesSchema);

/**
 * A commit's whole id, the only one GitHub takes as a ref.
 */
const COMMIT = /^[0-9a-f]{40}$/u;

/**
 * A tag that is a version, whole or with its last parts left out (`v4`, `4.1.2`). A name such as `4.x` is a branch.
 */
const VERSION_TAG = /^v?\d+(?:\.\d+){0,2}(?:-[0-9A-Za-z.-]+)?$/u;

/**
 * The start of a tag or a comment, up to the number of the version it holds.
 */
const BEFORE_NUMBER = /^(?:#\s*)?v?/u;

/**
 * A version with none of its parts left out, anywhere in a comment, told by the digits around its two dots.
 */
const WHOLE_VERSION = /\d\.\d+\.\d/u;

/**
 * Whether one tag raises another: both are versions, written with as many parts and alike with or without the `v`. A
 * tag with fewer parts follows the newest version (`v4`), so one with more (`v4.1.0`) may be a step back.
 */
const isRaisedTag = (before: string, after: string) => {
  if (!VERSION_TAG.test(before) || !VERSION_TAG.test(after) || pipe(before, String.startsWith('v')) !== pipe(after, String.startsWith('v'))) {
    return false;
  }

  return isRaisedRange(String.replace(before, BEFORE_NUMBER, ''), String.replace(after, BEFORE_NUMBER, ''));
};

/**
 * Whether one comment raises another: each is a version and nothing else, as Dependabot keeps one beside a commit.
 */
const isRaisedComment = (before: string, after: string) => {
  const versions = Option.all([partialVersion(String.replace(before, BEFORE_NUMBER, '')), partialVersion(String.replace(after, BEFORE_NUMBER, ''))]);

  return Option.exists(versions, ([oldVersion, currentVersion]) => {
    return isRaisedVersion(oldVersion, currentVersion);
  });
};

/**
 * Whether a line raises the version of the action it uses: another ref of the same action, of the
 * same kind, whose comment stays or raises its version with it. A tag has to raise the version it
 * names. A commit names none, so its comment tells: one that stays may name no version or a part
 * of one (`# v5`), which does not say which commit is newer, but a whole version that stays says
 * that nothing was raised. A branch is neither, so a change from or to one is no raise.
 */
const raisesAction = (before: Uses, after: Uses) => {
  const { comment: oldComment = '' } = before;
  const { comment = '' } = after;
  const keepsComment = oldComment === comment;

  if (before.action !== after.action || before.ref === after.ref) {
    return false;
  }

  if (!keepsComment && !isRaisedComment(oldComment, comment)) {
    return false;
  }

  if (COMMIT.test(before.ref) && COMMIT.test(after.ref)) {
    return !keepsComment || !WHOLE_VERSION.test(comment);
  }

  return isRaisedTag(before.ref, after.ref);
};

/**
 * Whether a file's text differs in lines alone that raise an action, line for line.
 */
const raisesActionsByLine = (before: string, after: string) => {
  const old = String.split(before, '\n');
  const current = String.split(after, '\n');

  const changed = Array.filter(Array.zip(old, current), ([oldLine, currentLine]) => {
    return oldLine !== currentLine;
  });

  if (old.length !== current.length || !Array.isReadonlyArrayNonEmpty(changed)) {
    return false;
  }

  return Array.every(changed, ([oldLine, currentLine]) => {
    return Option.exists(Option.all([decodeUses(USES_LINE.exec(oldLine)?.groups), decodeUses(USES_LINE.exec(currentLine)?.groups)]), ([oldUses, currentUses]) => {
      return raisesAction(oldUses, currentUses);
    });
  });
};

/**
 * A job or a step without the ref of the action it uses; anything else as it is.
 */
const withoutRef = (user: Schema.Json): Schema.Json => {
  if (!isJsonObject(user) || !Predicate.isString(user.uses)) {
    return user;
  }

  return Struct.assign(user, {
    uses: String.replace(user.uses, /@[^@]*$/u, ''),
  });
};

/**
 * A job without the refs of the workflow it calls and of the actions its steps use.
 */
const jobWithoutRefs = (job: Schema.Json): Schema.Json => {
  const called = withoutRef(job);

  if (!isJsonObject(called) || !isJsonArray(called.steps)) {
    return called;
  }

  return Struct.assign(called, {
    steps: Array.map(called.steps, withoutRef),
  });
};

/**
 * A workflow as GitHub Actions knows one wherever its file lies: what starts it, and its jobs.
 */
const WorkflowSchema = Schema.StructWithRest(
  Schema.Struct({
    jobs: Schema.JsonObject,
    on: Schema.Json,
  }),
  [Schema.JsonObject],
);

/**
 * Reads a workflow from what its YAML holds.
 */
const decodeWorkflow = Schema.decodeUnknownOption(WorkflowSchema);

/**
 * A workflow's text as the workflow without the refs it uses; none for a text that is no YAML or no workflow.
 */
const workflowWithoutRefs = (text: string) => {
  return pipe(
    Yaml.parse(text),
    Result.getSuccess,
    Option.flatMap(decodeWorkflow),
    Option.map((workflow) => {
      return Struct.assign(workflow, {
        jobs: Record.map(workflow.jobs, jobWithoutRefs),
      });
    }),
  );
};

/**
 * Whether a file's change only raises versions of the actions and called workflows a workflow already uses. It is
 * judged twice: by its lines, which hold the comments too, and by the workflow it parses to, which tells an action from
 * a script or an input that only looks like one. A text that is no workflow never does.
 */
export const raisesOnlyActions = (before: string, after: string) => {
  if (!raisesActionsByLine(before, after)) {
    return false;
  }

  return Option.exists(Option.all([workflowWithoutRefs(before), workflowWithoutRefs(after)]), ([old, current]) => {
    return Equal.equals(old, current);
  });
};

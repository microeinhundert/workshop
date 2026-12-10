import { matchesAnyGlob } from '@microeinhundert/effect-kit';
import { Array, DateTime, Function, Option, pipe } from 'effect';

import type { ChangedFile, IssueEvent } from '#src/shared/model/github-records.ts';

/**
 * The label the owner sets in the GitHub UI to approve a pull request that changes a protected path.
 */
export const APPROVAL_LABEL = 'owner-approved';

/**
 * Who set a label, from its latest `labeled` event: the login of the actor and, where the event went through a GitHub
 * App, the app's slug.
 */
export interface Labeling {
  readonly actor: string;
  readonly appSlug: Option.Option<string>;
}

/**
 * What the owner approval is decided from.
 */
export interface OwnerApprovalFacts {
  readonly changedPaths: readonly string[];
  readonly labeling: Option.Option<Labeling>;
  readonly labelPresent: boolean;
  readonly owner: string;
  readonly protectedGlobs: readonly string[];
}

/**
 * How to approve, which every refusal says: an agent session sets labels through the `claude` GitHub App, which
 * the check does not accept.
 */
const HOW_TO_APPROVE = `To approve, the owner sets the label \`${APPROVAL_LABEL}\` in the GitHub UI. A label set through a GitHub App, as every action of an agent session is, is not an approval.`;

/**
 * The paths a pull request changes, a renamed file under both its names, in order and without repeats.
 */
export const changedPaths = (files: readonly Pick<ChangedFile, 'filename' | 'previous_filename'>[]) => {
  return pipe(
    files,
    Array.flatMap((file) => {
      return [file.filename, ...Option.toArray(Option.fromUndefinedOr(file.previous_filename))];
    }),
    Array.dedupe,
  );
};

/**
 * The latest `labeled` event of a label, as who set it, none where the label was never set. GitHub lists events oldest
 * first; the timestamp decides, and of equal timestamps the later in the list.
 */
export const latestLabeling = (events: readonly IssueEvent[], label: string): Option.Option<Labeling> => {
  return pipe(
    events,
    Array.filter((event) => {
      return event.event === 'labeled' && event.label?.name === label;
    }),
    Array.reduce(Option.none<IssueEvent>(), (latest, event) => {
      return Option.match(latest, {
        onNone: () => {
          return Option.some(event);
        },
        onSome: (held) => {
          if (DateTime.isLessThan(event.created_at, held.created_at)) {
            return latest;
          }

          return Option.some(event);
        },
      });
    }),
    Option.map((event) => {
      return {
        actor: event.actor?.login ?? '',
        appSlug: Option.fromNullishOr(event.performed_via_github_app?.slug),
      };
    }),
  );
};

/**
 * Why a label set through a GitHub App is not an approval, nothing for one set by a user.
 */
const appReasons = (appSlug: Option.Option<string>) => {
  return Option.match(appSlug, {
    onNone: Function.constant([]),
    onSome: (slug) => {
      return [`The label \`${APPROVAL_LABEL}\` was set through the GitHub App \`${slug}\`, which is not an approval.`];
    },
  });
};

/**
 * Why a label set by a user other than the owner is not an approval, nothing for one set by the owner.
 */
const actorReasons = (actor: string, owner: string) => {
  if (actor === owner) {
    return [];
  }

  return [`The label \`${APPROVAL_LABEL}\` was set by \`${actor}\`, not by the owner \`${owner}\`.`];
};

/**
 * Why a label is not the owner's approval, nothing where it is: it must have been set by a user, not through a GitHub
 * App, and that user must be the owner.
 */
const labelingReasons = (labeling: Option.Option<Labeling>, owner: string) => {
  if (Option.isNone(labeling)) {
    return [`The label \`${APPROVAL_LABEL}\` is on the pull request, but no \`labeled\` event of it was found, so who set it is unknown.`];
  }

  return [...appReasons(labeling.value.appSlug), ...actorReasons(labeling.value.actor, owner)];
};

/**
 * The changed paths that match a protected glob.
 */
export const protectedChanges = (paths: readonly string[], protectedGlobs: readonly string[]) => {
  return Array.filter(paths, matchesAnyGlob(protectedGlobs));
};

/**
 * The reasons a pull request is refused, none where it passes: it changes no protected path, or the owner approved it.
 */
export const ownerApprovalReasons = (facts: OwnerApprovalFacts): readonly string[] => {
  const changedProtected = protectedChanges(facts.changedPaths, facts.protectedGlobs);

  if (Array.isReadonlyArrayEmpty(changedProtected)) {
    return [];
  }

  const changed = `The pull request changes protected paths, which need the owner's approval: ${Array.join(changedProtected, ', ')}.`;

  if (!facts.labelPresent) {
    return [changed, `The label \`${APPROVAL_LABEL}\` is not on the pull request. ${HOW_TO_APPROVE}`];
  }

  const faults = labelingReasons(facts.labeling, facts.owner);

  if (Array.isReadonlyArrayEmpty(faults)) {
    return [];
  }

  return [changed, ...faults, HOW_TO_APPROVE];
};

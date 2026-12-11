import type { Effect, Ref } from 'effect';

import type { Fault } from '#tests/helpers/fake-faults.ts';
import type { FakeIssue } from '#tests/helpers/fake-issue.ts';

/**
 * The repository the fake stands for.
 */
export const REPOSITORY = 'acme/widgets';

/**
 * The owner of the fake repository, whose comments count as claims and states.
 */
export const OWNER = 'owner';

/**
 * The issue the fake holds the comments, labels and assignees of.
 */
export const ISSUE = 7;

/**
 * The path of the fake repository's issues.
 */
export const ISSUES = `repos/${REPOSITORY}/issues`;

/**
 * The path prefix of a label of the fake issue.
 */
export const LABEL_PREFIX = `${ISSUES}/${ISSUE}/labels/`;

/**
 * The path of a comment by its id.
 */
export const COMMENT_PATH = /^repos\/acme\/widgets\/issues\/comments\/(?<id>\d+)$/u;

/**
 * What happens right after the next call whose `<method> <path>` starts with the key: another run acts meanwhile.
 */
export interface Hook {
  readonly key: string;
  readonly run: Effect.Effect<void>;
}

/**
 * What the fake holds besides the issue: the calls it refuses, the reads and writes it was sent, the comments that
 * vanish while a listing is read, and how far GitHub's clock is ahead.
 */
export interface Internals {
  readonly faults: Ref.Ref<readonly Fault[]>;
  readonly hooks: Ref.Ref<readonly Hook[]>;
  readonly issue: Ref.Ref<FakeIssue>;
  readonly reads: Ref.Ref<readonly string[]>;
  readonly shifts: Ref.Ref<readonly number[]>;
  readonly skew: Ref.Ref<number>;
  readonly writes: Ref.Ref<readonly string[]>;
}

/**
 * The path of a page of the fake issue's comments, as the reader asks for it.
 */
export const PAGE_PATH = /^repos\/acme\/widgets\/issues\/7\/comments\?per_page=(?<size>\d+)&page=(?<number>\d+)$/u;

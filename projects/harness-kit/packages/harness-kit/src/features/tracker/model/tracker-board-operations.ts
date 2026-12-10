// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Schema } from 'effect';

import { NothingSchema } from '#src/features/tracker/model/tracker-operations.ts';
import { FoundIssueSchema, LinkIdSchema, PersonSchema, SprintSchema } from '#src/features/tracker/model/tracker-records.ts';
import { defineOperation } from '#src/shared/model/protocol-message.ts';

/**
 * The input of `link` that adds a link: the issue `from` stands in the relation `type` to the issue `to`.
 */
export const AddLinkSchema = Schema.Struct({
  from: Schema.String.annotate({
    description: 'The key of the issue the link starts at.',
    examples: ['SHOP-123'],
  }),
  to: Schema.String.annotate({
    description: 'The key of the issue the link points to.',
    examples: ['SHOP-120'],
  }),
  type: Schema.String.annotate({
    description: 'The relation the issue `from` stands in to the issue `to`, such as `blocks` or `parent`.',
    examples: ['blocks'],
  }),
});

/**
 * The input of `link` that removes the link of the given id.
 */
export const RemoveLinkSchema = Schema.Struct({
  remove: LinkIdSchema.annotate({
    description: 'The id of the link to remove, as `get_issue` reads it in `links`.',
  }),
});

/**
 * `link`: adds a link between two issues, `{from, to, type}`, or removes one, `{remove: id}` → `{}`.
 */
export const LINK_OPERATION = defineOperation('link', Schema.Union([AddLinkSchema, RemoveLinkSchema]), NothingSchema);

/**
 * `children`: which of the given issues are parents, `{keys[]}` → `{parents[]}`, the keys among them that some other
 * issue names as its parent, in their given order.
 */
export const CHILDREN_OPERATION = defineOperation(
  'children',
  Schema.Struct({
    keys: Schema.Array(
      Schema.String.annotate({
        examples: ['SHOP-100'],
      }),
    ).annotate({
      description: 'The keys of the issues to check.',
    }),
  }),
  Schema.Struct({
    parents: Schema.Array(
      Schema.String.annotate({
        examples: ['SHOP-100'],
      }),
    ).annotate({
      description: 'The keys among the given ones that some other issue names as its parent, in their given order.',
    }),
  }),
);

/**
 * `find_recent`: the issues of a project with exactly the given title created in the last `since_minutes` minutes,
 * oldest first, `{project, title, since_minutes}` → `{issues[]}`; the search before a create is retried, so an issue is
 * never created twice. A title that only contains the given one does not count.
 */
export const FIND_RECENT_OPERATION = defineOperation(
  'find_recent',
  Schema.Struct({
    project: Schema.String.annotate({
      description: 'The key of the project to search.',
      examples: ['SHOP'],
    }),
    sinceMinutes: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)).annotate({
      description: 'How many minutes back to look for issues created.',
      examples: [10],
    }),
    title: Schema.String.annotate({
      description: 'The exact title to look for; an issue whose title only contains it does not count.',
      examples: ['Fix the checkout total'],
    }),
  }).pipe(
    Schema.encodeKeys({
      sinceMinutes: 'since_minutes',
    }),
  ),
  Schema.Struct({
    issues: Schema.Array(FoundIssueSchema).annotate({
      description: 'The issues found, oldest first.',
    }),
  }),
);

/**
 * The input of `rank` that puts the issues, in their order, right after the issue `after`.
 */
export const RankAfterSchema = Schema.Struct({
  after: Schema.String.annotate({
    description: 'The key of the issue the given issues go right after.',
    examples: ['SHOP-123'],
  }),
  keys: Schema.NonEmptyArray(
    Schema.String.annotate({
      examples: ['SHOP-123'],
    }),
  ).annotate({
    description: 'The keys of the issues to move, in the order they get.',
  }),
});

/**
 * The input of `rank` that puts the issues, in their order, right before the issue `before`.
 */
export const RankBeforeSchema = Schema.Struct({
  before: Schema.String.annotate({
    description: 'The key of the issue the given issues go right before.',
    examples: ['SHOP-123'],
  }),
  keys: Schema.NonEmptyArray(
    Schema.String.annotate({
      examples: ['SHOP-123'],
    }),
  ).annotate({
    description: 'The keys of the issues to move, in the order they get.',
  }),
});

/**
 * `rank`: orders issues on the board, `{keys[], after}` or `{keys[], before}` → `{}`. An issue the tracker could not
 * move fails the call, named with the tracker's reason.
 */
export const RANK_OPERATION = defineOperation('rank', Schema.Union([RankAfterSchema, RankBeforeSchema]), NothingSchema);

/**
 * `active_sprint`: the sprint of a project that is running now, `{project}` → `{sprint}`, `null` when none is.
 */
export const ACTIVE_SPRINT_OPERATION = defineOperation(
  'active_sprint',
  Schema.Struct({
    project: Schema.String.annotate({
      description: 'The key of the project whose sprint to read.',
      examples: ['SHOP'],
    }),
  }),
  Schema.Struct({
    sprint: Schema.OptionFromNullOr(SprintSchema).pipe(
      Schema.annotateEncoded({
        description: 'The sprint that is running now, `null` when none is.',
      }),
    ),
  }),
);

/**
 * `fields`: the tracker's ids of the fields the kit names, for a project, `{project}` →
 * `{estimate: id, sprint: id, …}`.
 */
export const FIELDS_OPERATION = defineOperation(
  'fields',
  Schema.Struct({
    project: Schema.String.annotate({
      description: 'The key of the project whose field ids to read.',
      examples: ['SHOP'],
    }),
  }),
  Schema.Record(
    Schema.String,
    Schema.String.annotate({
      description: "The tracker's id of the field the kit names by this key, such as `estimate` or `sprint`.",
      examples: ['customfield_10016'],
    }),
  ),
);

/**
 * `whoami` of a tracker: the account the tracker acts as, `{}` → `{account_id, name}`; the same messages as a forge's
 * `whoami`.
 */
export const TRACKER_WHOAMI_OPERATION = defineOperation('whoami', NothingSchema, PersonSchema);

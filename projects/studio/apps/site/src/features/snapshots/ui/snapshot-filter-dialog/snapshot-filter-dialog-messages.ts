import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { SnapshotFilterNameSchema, SnapshotQuerySchema } from '#src/shared/model/snapshot-query.ts';

/**
 * Props of the filter dialog: the filters the search runs with, and whether they are what the person saved as their
 * defaults already.
 */
export const SnapshotFilterDialogProps = Schema.Struct({
  isSavedAsDefaults: Schema.Boolean,
  query: SnapshotQuerySchema,
});

/**
 * What the dialog holds of what the person did: whether it is open, and which filter's select has its popup open, if
 * any. The filters themselves are the page's.
 */
export const SnapshotFilterDialogModel = Schema.Struct({
  isOpen: Schema.Boolean,
  openChoice: Schema.Option(SnapshotFilterNameSchema),
});

/**
 * What happens in the dialog: the person opened it, closed it or asked for the results, changed a filter, opened a
 * filter's select or saw its popup close, or pressed to save the filters as their defaults.
 */
export const SnapshotFilterDialogMessage = UiSchema.TaggedEnum({
  ChangedFilter: {
    name: SnapshotFilterNameSchema,
    value: Schema.String,
  },
  ClickedSaveDefaults: {},
  ClosedChoice: {
    name: SnapshotFilterNameSchema,
  },
  OpenedChoice: {
    name: SnapshotFilterNameSchema,
  },
  RequestedCloseFilters: {},
  RequestedOpenFilters: {},
});

/**
 * What the dialog asks of the page that holds it: a filter set to a value, as its address carries it, which the page
 * writes to its address, and the filters saved as the person's defaults.
 */
export const SnapshotFilterDialogEvents = UiSchema.TaggedEnum({
  RequestedFilter: {
    name: SnapshotFilterNameSchema,
    value: Schema.String,
  },
  RequestedSaveDefaults: {},
});

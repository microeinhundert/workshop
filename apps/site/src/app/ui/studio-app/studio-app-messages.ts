import { UiSchema } from '@effect/ui';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Schema } from 'effect';

import { LookupFailureSchema } from '#src/shared/model/lookup-failure.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

/**
 * What the Studio root is told: the route the Router moved to, the group page's request to leave for the groups, the
 * result page's request to leave for the library, the press of the Undo button of a toast, the time of that press and
 * whether taking a rejection back worked, and the report of the group page and of the result page that its record could
 * not be loaded.
 */
export const StudioAppMessage = UiSchema.TaggedEnum({
  ChangedRoute: {
    route: StudioRoute,
  },
  CompletedReadUndoTime: {
    chosenAt: Schema.DateTimeUtcFromString,
    id: SnapshotIdSchema,
  },
  FailedLookupGroupPage: {
    failure: LookupFailureSchema,
  },
  FailedLookupResultPage: {
    failure: LookupFailureSchema,
  },
  FailedUndoSnapshotRejection: {
    message: Schema.String,
  },
  PressedToastUndo: {
    toast: Schema.String,
  },
  RequestedGroupsGroupPage: {},
  RequestedLibraryResultPage: {},
  SucceededUndoSnapshotRejection: {},
});

/**
 * Props of the Studio root: the route, and the failure the server answered a key form posted without JavaScript with,
 * which the connection page it answers with shows.
 */
export const StudioAppProps = Schema.Struct({
  rejection: Schema.optionalKey(Schema.String),
  route: StudioRoute,
});

/**
 * What the Studio root holds: the route, first from its props and then from every navigation, the server's rejection of
 * a posted key until the first navigation, the failure of a group or result page whose record could not be loaded,
 * which the server answers with the failure's status, why the last undo of a rejection failed (`failedUndo`), until the
 * next undo works or the page (`pageKeyOf`) changes, and whether the page shown enters: false for the page the document
 * was loaded with, so neither the server render nor the hydrated page plays it, and true from the first navigation to
 * another page.
 */
export const StudioAppModel = Schema.Struct({
  ...StudioAppProps.fields,
  failedLookup: Schema.Option(LookupFailureSchema),
  failedUndo: Schema.Option(Schema.String),
  isEntering: Schema.Boolean,
});

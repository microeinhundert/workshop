import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { ImageKeySchema } from '#src/features/results/model/viewer-image.ts';
import { StudioRoute } from '#src/routes/studio-route.ts';
import { LookupFailureSchema } from '#src/shared/model/lookup-failure.ts';

/**
 * What the Studio root is told: the route the Router moved to, the request of the library page and of the group page
 * that its address name the image its viewer shows, or none, the group page's request to leave for the groups, the
 * result page's request to leave for the library, and the report of the group page and of the result page that its
 * record could not be loaded.
 */
export const StudioAppMessage = UiSchema.TaggedEnum({
  ChangedRoute: {
    route: StudioRoute,
  },
  FailedLookupGroupPage: {
    failure: LookupFailureSchema,
  },
  FailedLookupResultPage: {
    failure: LookupFailureSchema,
  },
  RequestedGroupsGroupPage: {},
  RequestedImageGroupPage: {
    image: Schema.UndefinedOr(ImageKeySchema),
  },
  RequestedImageLibraryPage: {
    image: Schema.UndefinedOr(ImageKeySchema),
  },
  RequestedLibraryResultPage: {},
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
 * What the Studio root holds: the route, first from its props and then from every navigation, the server's rejection
 * of a posted key until the first navigation, the failure of a group or result page whose record could not be loaded, until
 * the next navigation, which the server answers with the failure's status, and whether the page shown enters: false for
 * the page the document was loaded with, so neither the server render nor the hydrated page plays it, and true from
 * the first navigation to another page.
 */
export const StudioAppModel = Schema.Struct({
  ...StudioAppProps.fields,
  failedLookup: Schema.Option(LookupFailureSchema),
  isEntering: Schema.Boolean,
});

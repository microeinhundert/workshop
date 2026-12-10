import { UiSchema } from '@effect/ui';
import { type DateTime, Schema } from 'effect';

import { ViewerZoneSchema } from '#src/shared/client/viewer-zone.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { LookupFailureSchema } from '#src/shared/model/lookup-failure.ts';

/**
 * What the result's page is told: its query of the result wrote a result, "Try again" was pressed after it failed, its
 * viewer deleted the image, and the browser told the viewer's time zone.
 */
export const ResultPageMessage = UiSchema.TaggedEnum({
  ChangedResult: {},
  ClickedRetry: {},
  DeletedImageViewer: {},
  ResolvedZone: {
    zone: Schema.TimeZone,
  },
});

/**
 * What the result's page asks of the page that holds its address: to leave for the library once the image is
 * deleted; and what it tells it: that the result could not be loaded, with the failure, so the page that holds it
 * answers with its status.
 */
export const ResultPageEvents = UiSchema.TaggedEnum({
  FailedLookup: {
    failure: LookupFailureSchema,
  },
  RequestedLibrary: {},
});

/**
 * Props of the result's page: the finished generation its URL addresses.
 */
export const ResultPageProps = Schema.Struct({
  address: GenerationRefSchema,
});

/**
 * The result page's UI state: the viewer's time zone, which the day and moment its image is named by are told in once
 * the browser knows it; its query holds the result and its viewer the state of its actions.
 */
export const ResultPageModel = Schema.Struct({
  zone: ViewerZoneSchema,
});

/**
 * The page's message for the viewer's time zone, as the browser told it.
 */
export const resolvedZone = (zone: DateTime.TimeZone) => {
  return ResultPageMessage.ResolvedZone({
    zone,
  });
};

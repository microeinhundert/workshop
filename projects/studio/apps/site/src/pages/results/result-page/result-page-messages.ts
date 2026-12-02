import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { LookupFailureSchema } from '#src/shared/model/lookup-failure.ts';

/**
 * What the result's page is told: its query of the result wrote a result, "Try again" was pressed after it failed, and its viewer deleted the image.
 */
export const ResultPageMessage = UiSchema.TaggedEnum({
  ChangedResult: {},
  ClickedRetry: {},
  DeletedImageViewer: {},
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
 * The result page's UI state: none, since its query holds the result and its viewer the state of its actions.
 */
export const ResultPageModel = Schema.Struct({});

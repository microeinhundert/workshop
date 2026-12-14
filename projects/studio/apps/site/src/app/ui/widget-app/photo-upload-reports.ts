import { Cause, type Effect, ErrorReporter, Predicate } from 'effect';

import { PhotoUploadFailed } from '#src/app/ui/widget-app/photo-upload-failures.ts';
import { readWidgetFailure } from '#src/app/ui/widget-failure-reading.ts';
import type { HostRequestFailed } from '#src/shared/client/mcp-apps/mcp-apps-failures.ts';

/**
 * The host error of a refusal that carries no error of the host's own, such as a host without file uploads.
 */
const NO_HOST_ERROR = 'None';

/**
 * The host error of an upload the host left unanswered (`UPLOAD_TIMEOUT`).
 */
const TIMED_OUT = 'UploadTimedOut';

/**
 * The type of the host's own error behind a refusal, {@link NO_HOST_ERROR} when the refusal carries none.
 */
const hostErrorOf = ({ cause }: HostRequestFailed) => {
  if (Predicate.isUndefined(cause)) {
    return NO_HOST_ERROR;
  }

  return readWidgetFailure('effect', cause).errorType;
};

/**
 * Reports the failed upload of the chosen photo as the sent one, with the given host error.
 */
const reportFailedUpload = (chosen: File, sent: File, hostError: string) => {
  const failure = PhotoUploadFailed.make({
    chosenSize: chosen.size,
    chosenType: chosen.type,
    hostError,
    sentSize: sent.size,
    sentType: sent.type,
  });

  return ErrorReporter.report(Cause.fail(failure));
};

/**
 * Reports the host's refusal of the upload of the chosen photo as the sent one.
 */
export const reportRefusedUpload = (chosen: File, sent: File) => {
  return (refusal: HostRequestFailed) => {
    return reportFailedUpload(chosen, sent, hostErrorOf(refusal));
  };
};

/**
 * Reports an upload of the chosen photo as the sent one that the host left unanswered.
 */
export const reportUnansweredUpload = (chosen: File, sent: File): Effect.Effect<void> => {
  return reportFailedUpload(chosen, sent, TIMED_OUT);
};

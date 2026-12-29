import { Effect, Schema, SynchronizedRef } from 'effect';

import { functionSpan } from '#src/shared/api/sentry-operations.ts';
import { accepted, readAnswer, stageCall, type StageConnection } from '#src/shared/api/stage-calls.ts';
import { withOutcome } from '#src/shared/api/stage-spans.ts';
import { StageVersionUnsupported } from '#src/shared/model/remote-control-failures.ts';
import type { RemoteControlPort } from '#src/shared/model/remote-control.ts';
import { STAGE_API_VERSION, StageApi } from '#src/shared/model/stage-api.ts';

/**
 * The version in `GetApi`'s answer, and nothing else of it: a stage of another version
 * may answer the rest in another shape, which must not hide that it is another version.
 */
const decodeVersion = Schema.decodeUnknownEffect(
  Schema.Struct({
    ReturnValue: Schema.Struct({
      Version: StageApi.fields.version,
    }),
  }),
);

/**
 * Asks the stage for the version of its API, failing with `StageVersionUnsupported` where it is another than the
 * client's. No other version is taken, a higher one neither: the version is one number, raised with every change a
 * client would see, so none says that it only adds to the client's.
 */
const checkOwnVersion = Effect.fn('StageRemote.checkOwnVersion', functionSpan('GetApi'))(function* (remoteControl: RemoteControlPort) {
  const body = yield* accepted(remoteControl, 'GetApi', stageCall('GetApi', {}));
  const answer = yield* readAnswer('GetApi', decodeVersion, body);
  const stageVersion = answer.ReturnValue.Version;

  if (stageVersion !== STAGE_API_VERSION) {
    return yield* StageVersionUnsupported.make({
      clientVersion: STAGE_API_VERSION,
      message: `The stage speaks version ${stageVersion} of its Remote Control API and this client version ${STAGE_API_VERSION}. Bring both to one version: build the stage again (npm run unreal:build) and restart it, or update the client.`,
      stageVersion,
    });
  }
}, withOutcome);

/**
 * The check of the stage's version for a connection ({@link checkOwnVersion}), which asks once: the first run asks,
 * runs beside it wait for its answer, and every run after a version that fits passes at once. A run that failed settles
 * nothing, so the next one asks again: the stage may have been out of reach or been built again since. A stage that is
 * restarted under an HTTP client that already asked is not asked again; over WebSocket the connection ends with it.
 */
export const versionCheckOf = (remoteControl: RemoteControlPort) => {
  return Effect.map(SynchronizedRef.make(false), (isOwnVersion) => {
    return SynchronizedRef.updateEffect(isOwnVersion, (isKnown) => {
      if (isKnown) {
        return Effect.succeed(true);
      }

      return Effect.as(checkOwnVersion(remoteControl), true);
    });
  });
};

/**
 * The connection to the stage that sends a request only to a stage of the client's
 * own version, which it checks before the first one ({@link versionCheckOf}).
 */
export const checkedConnection = Effect.fnUntraced(function* (remoteControl: RemoteControlPort) {
  const versionCheck = yield* versionCheckOf(remoteControl);

  const stageConnection: StageConnection = {
    send: (request) => {
      return Effect.andThen(versionCheck, remoteControl.send(request));
    },
  };

  return stageConnection;
});

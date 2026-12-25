export { commandRuns } from '#src/features/cli/lib/command-runs.ts';

export { bodyText, createRequests, type FetchStub, firstRequest, formParameters, neverAnswering, type RequestsMatching, respondWith, scriptedFetch } from '#src/features/http/lib/fetch-stub.ts';

export { type Fetcher, stubClient } from '#src/features/http/lib/http-client-stub.ts';

export { printedBy, printedText } from '#src/features/logs/lib/console-output.ts';

export { freshMetricRegistry, withFreshMetrics } from '#src/features/logs/lib/metric-registry.ts';

export { counted, countOf } from '#src/features/logs/lib/metrics.ts';

export { recordedConsole } from '#src/features/logs/lib/recorded-console.ts';

export { structuredLogs } from '#src/features/logs/lib/structured-logs.ts';

export { withEnvironment } from '#src/shared/lib/environment.ts';

export { dyingFileSystem, failingFileSystem, hangingFileSystem } from '#src/shared/lib/failing-file-system.ts';

export { firstOf } from '#src/shared/lib/first-of.ts';

export { fixtureRepository, fixtureTree } from '#src/shared/lib/fixture-repository.ts';

export { runGlobalSetup } from '#src/shared/lib/global-setup.ts';

export { listingUnknown } from '#src/shared/lib/listing-unknown.ts';

export { overridingFileSystem } from '#src/shared/lib/overriding-file-system.ts';

export { exitedWith, exitStatusOf, signalledExit, type StandInExit } from '#src/shared/lib/process-exits.ts';

export { inRealTime } from '#src/shared/lib/real-time.ts';

export { missingAt, mistypedAt, refusalAt, unexpectedAt } from '#src/shared/lib/schema-issues.ts';

export { answerAlways, answerNext, forgetCalls, recordedCalls, scriptedEffect, type ScriptedOperation, scriptedOperation } from '#src/shared/lib/scripted-operation.ts';

export {
  failing,
  HANGING,
  hangingSpawner,
  LOST,
  lostSpawner,
  pausingSpawner,
  printing,
  printingSpawner,
  type ProcessAnswer,
  recordingSpawner,
  recordingStandIn,
  scriptedSpawner,
  signalled,
  signalledSpawner,
  standInSpawner,
  type StartedProcess,
  unspawnableSpawner,
  UNSTARTABLE,
  withoutShell,
} from '#src/shared/lib/scripted-processes.ts';

export { forkUntilSleeping, untilSleeping } from '#src/shared/lib/sleeping-fiber.ts';

export { steppedClock, withRunawayWall } from '#src/shared/lib/stepped-clock.ts';

export { type FileTree, readJson, temporaryDirectory, writeFiles } from '#src/shared/lib/temporary-files.ts';

export { forkUnawaited } from '#src/shared/lib/unawaited-fiber.ts';

export { unusedCrypto } from '#src/shared/lib/unused-crypto.ts';

export { decodeJson, encodeJson, type WireArguments, type WireValue } from '#src/shared/lib/wire.ts';

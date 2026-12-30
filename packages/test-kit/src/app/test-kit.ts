export { commandRuns } from '#src/features/cli/lib/command-runs.ts';

export { commandLineRuns, type ProgramStart, runProgram } from '#src/features/cli/lib/program-runs.ts';

export { bodyText, createRequests, type FetchStub, firstRequest, formParameters, neverAnswering, type RequestsMatching, respondWith, scriptedFetch } from '#src/features/http/lib/fetch-stub.ts';

export { type Fetcher, stubClient } from '#src/features/http/lib/http-client-stub.ts';

export { printedBy, printedText } from '#src/features/logs/lib/console-output.ts';

export { structuredLogs } from '#src/features/logs/lib/structured-logs.ts';

export { freshMetricRegistry, withFreshMetrics } from '#src/features/metrics/lib/metric-registry.ts';

export { counted, countOf } from '#src/features/metrics/lib/metrics.ts';

export { withEnvironment } from '#src/shared/lib/environment.ts';

export { dyingFileSystem, failingFileSystem, hangingFileSystem } from '#src/shared/lib/failing-file-system.ts';

export { firstOf } from '#src/shared/lib/first-of.ts';

export { fixtureRepository, fixtureTree } from '#src/shared/lib/fixture-repository.ts';

export { runGlobalSetup } from '#src/shared/lib/global-setup.ts';

export { HANGING_MODULE, moduleStarted } from '#src/shared/lib/hanging-module.ts';

export { decodeJson, encodeJson, type WireArguments, type WireValue } from '#src/shared/lib/json-text.ts';

export { listingUnknown } from '#src/shared/lib/listing-unknown.ts';

export { overridingFileSystem } from '#src/shared/lib/overriding-file-system.ts';

export { exitedWith, exitStatusOf, signalledExit, type StandInExit } from '#src/shared/lib/process-exits.ts';

export { inRealTime } from '#src/shared/lib/real-time.ts';

export { missingAt, mistypedAt, refusalAt, unexpectedAt } from '#src/shared/lib/schema-issues.ts';

export { answerAlways, answerNext, forgetCalls, recordedCalls, scriptedEffect, type ScriptedOperation, scriptedOperation } from '#src/shared/lib/scripted-operation.ts';

export { failing, HANGING, LOST, printing, type ProcessAnswer, scriptedSpawner, signalled, type StartedProcess, UNSTARTABLE } from '#src/shared/lib/scripted-spawner.ts';

export { forkUntilSleeping, untilSleeping } from '#src/shared/lib/sleeping-fiber.ts';

export { hangingSpawner, hangingSpawnerAfter, lostSpawner, pausingSpawner, printingSpawner, recordingSpawner, recordingStandIn, signalledSpawner, standInSpawner, unspawnableSpawner, withoutShell } from '#src/shared/lib/stand-in-spawners.ts';

export { startSignal, untilWritten } from '#src/shared/lib/start-signal.ts';

export { steppedClock, withRunawayWall } from '#src/shared/lib/stepped-clock.ts';

export { type FileTree, readJson, temporaryDirectory, writeFiles } from '#src/shared/lib/temporary-files.ts';

export { forkUnawaited } from '#src/shared/lib/unawaited-fiber.ts';

export { unusedCrypto } from '#src/shared/lib/unused-crypto.ts';

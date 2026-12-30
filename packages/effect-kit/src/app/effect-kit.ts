export { absentWhenMissing, absentWhenUnreadable, existsWhenReadable } from '#src/shared/lib/absent-when-unreadable.ts';

export { NoVerdict } from '#src/shared/lib/answer-failures.ts';

export { answering, AnswerRecord, failWithoutAnswer } from '#src/shared/lib/answer-record.ts';

export { type AtomicWrite, writeFileAtomic } from '#src/shared/lib/atomic-write.ts';

export { causeProblem } from '#src/shared/lib/cause-problem.ts';

export { crashReporterFor } from '#src/shared/lib/crash-reporter.ts';

export { type Deadline, deadlineAfter, forAtMost, timeLeft } from '#src/shared/lib/deadline.ts';

export { DETACHED_START_SCRIPT } from '#src/shared/lib/detached-start.ts';

export { DigitsNumberSchema } from '#src/shared/lib/digits-number.ts';

export { failClosedTeardown } from '#src/shared/lib/fail-closed-teardown.ts';

export { filesAndLinksBelow, filesBelow, folderEntries } from '#src/shared/lib/folder-walk.ts';

export { matchesAnyGlob } from '#src/shared/lib/glob-match.ts';

export { isJsonArray, isJsonObject } from '#src/shared/lib/json-value.ts';

export { LookupTable } from '#src/shared/lib/lookup-table.ts';

export { ownProcessId } from '#src/shared/lib/own-process-id.ts';

export { ProcessIdRefused, ProcessLost, ProcessNotStarted, ProcessSignalled, ProcessTimedOut, ProcessUnfinished } from '#src/shared/lib/process-failures.ts';

export { provideBuilt } from '#src/shared/lib/provide-built.ts';

export { randomToken } from '#src/shared/lib/random-token.ts';

export { PROCESS_GRACE, runBoundedProcess, WRITE_GRACE } from '#src/shared/lib/run-bounded-process.ts';

export { type ProcessRun, runProcess } from '#src/shared/lib/run-process.ts';

export { ServerOnlyCause } from '#src/shared/lib/server-only-cause.ts';

export { type ProcessSignalOutcome, type ProcessSignalTarget, signalProcess } from '#src/shared/lib/signal-process.ts';

export { changedSource, type HashSource, hashSources } from '#src/shared/lib/source-hashes.ts';

export { streamProcessLines } from '#src/shared/lib/stream-process-lines.ts';

export { systemFailure } from '#src/shared/lib/system-failure.ts';

export { taskVariables } from '#src/shared/lib/task-variables.ts';

export { thrownError } from '#src/shared/lib/thrown-error.ts';

export { thrownText } from '#src/shared/lib/thrown-text.ts';

export { ToolFailed } from '#src/shared/lib/tool-failures.ts';

export { runTool, type ToolRun } from '#src/shared/lib/tool-run.ts';

export { type UnfinishedReport, unfinishedReport } from '#src/shared/lib/unfinished-report.ts';

export { unindent, type UnindentValue } from '#src/shared/lib/unindent.ts';

import { certainFindings, certainLocation, certainShell, type CertainStart, type CertainWalk } from '#src/features/invocation/model/certain-findings.ts';
import { CERTAIN_READING } from '#src/features/invocation/model/certain-reading.ts';
import { startedWalk } from '#src/features/invocation/model/invocations.ts';
import type { Script } from '#src/features/syntax/model/syntax-tree.ts';
import { type Meter, unboundedMeter } from '#src/features/syntax/model/work-meter.ts';

/**
 * Walks a parsed command line from where it starts, for a caller that is told only what is certain
 * (`CERTAIN_READING`): each command and redirection once, with the folder, the values and the file every shell it runs
 * in agrees on. It throws, and stops at the bounds of a `meter`, as `commandLineWalk` does: what it gives then may say
 * more than is certain, since a loop was not followed to its end, so no caller uses it.
 */
export const certainWalk = (script: Script, start: CertainStart, meter: Meter = unboundedMeter()): CertainWalk => {
  const walk = startedWalk(
    {
      location: certainLocation(start),
      meter,
    },
    CERTAIN_READING,
  );

  walk.walkScript(script, [certainShell(start)], walk);

  return certainFindings(walk);
};

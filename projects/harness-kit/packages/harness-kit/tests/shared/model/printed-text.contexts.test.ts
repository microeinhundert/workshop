import { describe, it } from '@effect/vitest';
import { ByteSize, Option } from 'effect';

import { unbuiltReason } from '#src/features/codegraph/model/codegraph-build.ts';
import { buildingContext, lockedContext, lockedIndexContext, skippedContext, staleIndexContext, staleLockContext, syncedContext, unsyncedContext } from '#src/features/codegraph/model/codegraph-context.ts';
import { otherCheckoutRefusal, uncheckedRefusal, unindexedRefusal, uninstalledRefusal } from '#src/features/codegraph/model/codegraph-refusals.ts';
import { misresolvedContext, uncheckedContext } from '#src/features/workspace/model/workspace-links.ts';
import { halfInstalledContext, lowDiskContext, staleBaseContext, uncheckedWorktreeContext } from '#src/features/worktree/model/worktree-health.ts';
import { assertNameShown, HOSTILE_FOLDER, HOSTILE_NAME } from '#tests/helpers/hostile-name.ts';

/**
 * How the codegraph contexts are worded where the agent is also told how to ask.
 */
const WORDING = {
  ask: true,
  exec: Option.some('npx'),
};

/**
 * The package manager that installs and runs the project's programs.
 */
const MANAGER = {
  exec: 'npx',
  install: 'npm ci',
};

/**
 * The text of a refusal, its reason and its fix.
 */
const refusal = ({ fix, reason }: { readonly fix: string; readonly reason: string }) => {
  return `${reason} ${fix}`;
};

describe('the contexts of the kit that name a checkout', () => {
  it.each([
    {
      says: syncedContext(HOSTILE_FOLDER, 'npx'),
      what: 'syncedContext',
    },
    {
      says: unsyncedContext(HOSTILE_FOLDER, 'timed out', WORDING),
      what: 'unsyncedContext',
    },
    {
      says: staleLockContext(HOSTILE_FOLDER, 'timed out', WORDING),
      what: 'staleLockContext',
    },
    {
      says: lockedContext(HOSTILE_FOLDER, 12, WORDING),
      what: 'lockedContext',
    },
    {
      says: lockedIndexContext(HOSTILE_FOLDER, 12),
      what: 'lockedIndexContext',
    },
    {
      says: buildingContext(HOSTILE_FOLDER, `${HOSTILE_FOLDER}/build.log`, {
        ask: true,
        exec: 'npx',
        started: true,
      }),
      what: 'buildingContext',
    },
    {
      says: staleIndexContext(HOSTILE_FOLDER, 'timed out', Option.none()),
      what: 'staleIndexContext',
    },
    {
      says: skippedContext(HOSTILE_FOLDER, 'node_modules/.bin/codegraph', MANAGER),
      what: 'skippedContext',
    },
    {
      says: unbuiltReason(1, `${HOSTILE_FOLDER}/build.log`),
      what: 'unbuiltReason',
    },
    {
      says: refusal(otherCheckoutRefusal(`${HOSTILE_FOLDER}/a`, `${HOSTILE_FOLDER}/b`)),
      what: 'otherCheckoutRefusal',
    },
    {
      says: refusal(
        unindexedRefusal(
          HOSTILE_FOLDER,
          {
            context: 'The last build failed.',
            failed: true,
          },
          'npx',
        ),
      ),
      what: 'unindexedRefusal',
    },
    {
      says: refusal(uncheckedRefusal(HOSTILE_FOLDER, 'timed out')),
      what: 'uncheckedRefusal',
    },
    {
      says: refusal(uninstalledRefusal(HOSTILE_FOLDER, 'node_modules/.bin/codegraph', MANAGER)),
      what: 'uninstalledRefusal',
    },
    {
      says: staleBaseContext(HOSTILE_FOLDER, {
        behind: false,
        current: false,
        head: 'c0ffee00',
        mainHead: 'deadbeef',
        mainRoot: HOSTILE_FOLDER,
        worktree: true,
      }),
      what: 'staleBaseContext',
    },
    {
      says: lowDiskContext(HOSTILE_FOLDER, ByteSize.gibibytes(1), {
        modules: [
          {
            path: `${HOSTILE_FOLDER}/a`,
            size: Option.none(),
          },
          {
            path: `${HOSTILE_FOLDER}/b`,
            size: Option.some(ByteSize.gibibytes(1)),
          },
        ],
        storePrune: Option.none(),
      }),
      what: 'lowDiskContext',
    },
    {
      says: uncheckedWorktreeContext(HOSTILE_FOLDER, 'timed out'),
      what: 'uncheckedWorktreeContext',
    },
    {
      says: halfInstalledContext(
        HOSTILE_FOLDER,
        {
          locked: 4,
          missing: [HOSTILE_NAME],
        },
        'npm ci',
      ),
      what: 'halfInstalledContext',
    },
    {
      says: Option.getOrThrow(
        misresolvedContext(
          HOSTILE_FOLDER,
          {
            foreignModules: Option.some(`${HOSTILE_FOLDER}/a`),
            misresolved: [
              {
                name: HOSTILE_NAME,
                resolved: Option.some(`${HOSTILE_FOLDER}/b`),
              },
            ],
          },
          'npm ci',
        ),
      ),
      what: 'misresolvedContext',
    },
    {
      says: uncheckedContext(Option.none())(HOSTILE_FOLDER, 'timed out'),
      what: 'uncheckedContext',
    },
  ])('$what shows it on one line, with nothing that turns the line', ({ says }) => {
    assertNameShown(says);
  });
});

import { assert, describe, it } from '@effect/vitest';

import { logEventName } from '#src/app/lint/log-event-name.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The diagnostic each log message that names no event reports.
 */
const EVENT_NAME_ERROR = {
  messageId: 'eventName',
};

/**
 * The diagnostic each `log` option of `Effect.ignore` reports.
 */
const IGNORE_LOG_ERROR = {
  messageId: 'ignoreLog',
};

/**
 * The diagnostic each payload argument reports.
 */
const PAYLOAD_ERROR = {
  messageId: 'payload',
};

ruleTester.run('house/log-event-name', logEventName, {
  invalid: [
    {
      code: "import * as Fx from 'effect/Effect'; const logged = Fx.logWarning('reload_mark_unavailable', unavailable);",
      errors: [PAYLOAD_ERROR],
      name: 'a namespace import',
    },
    {
      code: "import { Effect } from 'effect'; const logged = Effect.logWarning('reload_mark_unavailable', unavailable);",
      errors: [PAYLOAD_ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const logged = Effect.logWarning('Library could not read its reload mark');",
      errors: [EVENT_NAME_ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const logged = Effect.logInfo('Saved draft', draftId);",
      errors: [EVENT_NAME_ERROR, PAYLOAD_ERROR],
    },
    {
      code: `import { Effect } from 'effect'; const logged = Effect.log(\`saved_\${kind}\`);`,
      errors: [EVENT_NAME_ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const logged = Effect.logError();",
      errors: [EVENT_NAME_ERROR],
    },
    {
      code: "import { logInfo } from 'effect/Effect'; const logged = logInfo('libraryRequest');",
      errors: [EVENT_NAME_ERROR],
    },
    {
      code: "import * as Fx from 'effect/Effect'; const logged = Fx.logDebug('draft_saved', { draftId });",
      errors: [PAYLOAD_ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const logged = Effect.logInfo(event._tag).pipe(Effect.annotateLogs(fields));",
      errors: [EVENT_NAME_ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const logged = Effect.logInfo(describe(event));",
      errors: [EVENT_NAME_ERROR],
    },
    {
      code: "import { Effect } from 'effect'; let event = 'draft_saved'; const logged = Effect.logInfo(event);",
      errors: [EVENT_NAME_ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const ignored = Effect.ignore({ log: 'Warn', message: 'reload_mark_unavailable' });",
      errors: [IGNORE_LOG_ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const ignored = Effect.ignoreCause(access, { log: true });",
      errors: [IGNORE_LOG_ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const logged = Effect.logWithLevel('Warn')('Library could not read its reload mark');",
      errors: [EVENT_NAME_ERROR],
    },
    {
      code: "import { Effect } from 'effect'; const logged = Effect.logWithLevel('Info')('draft_saved', draft);",
      errors: [PAYLOAD_ERROR],
    },
  ],
  valid: [
    "import { Effect } from 'effect'; const logged = Effect.logInfo('library_request').pipe(Effect.annotateLogs({ requestId }));",
    "import { Effect } from 'effect'; const logged = Effect.logWarning(`preview_preparation_failed`);",
    "import { Effect } from 'effect'; const EVENT = 'reload_mark_unavailable'; const logged = Effect.logWarning(EVENT);",
    "import { Effect } from 'effect'; const logged = Effect.logWithLevel('Warn')('reload_mark_unavailable');",
    "import { Effect } from 'effect'; const ignored = access.pipe(Effect.tapError(logUnavailable), Effect.ignore);",
    "import { Effect } from 'effect'; const ignored = Effect.ignore(access, { message: 'unused' });",
    "import { Console } from 'effect'; const printed = Console.log('Wrote the report to', file);",
    'const logged = logger.log("Saved draft", draftId);',
  ],
});

describe('house/log-event-name message', () => {
  it('shows a cause carried as an annotateLogs field', () => {
    assert.include(messageOf(logEventName, 'payload'), 'Effect.annotateLogs({ cause: Cause.pretty(cause) })');
  });

  it('names the Effect.exit route for a dropped failure', () => {
    assert.include(messageOf(logEventName, 'ignoreLog'), 'Effect.exit');
  });
});

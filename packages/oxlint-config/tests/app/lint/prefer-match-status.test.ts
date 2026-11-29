import { Array } from 'effect';

import { preferMatchStatus } from '#src/app/lint/prefer-match-status.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The code the rule rejects, one report each.
 */
const INVALID_CODE = [
  'if (response.status === 404) handleMissing();',
  'if (response.status !== 200) handleFailure();',
  'if (response.status >= 400) handleFailure();',
  'if (response.status < 300) handleSuccess();',
  'if (response.status <= 299) handleSuccess();',
  'if (response.status > 499) handleFailure();',
  'if (404 === response.status) handleMissing();',
  'const label = response.status === 404 ? "missing" : "found";',
  'if (response?.status === 404) handleMissing();',
  'if (response["status"] === 404) handleMissing();',
  'if (ready && response.status >= 400) handleFailure();',
  'if (!(response.status === 404)) handleFound();',
];

ruleTester.run('prefer-match-status', preferMatchStatus, {
  invalid: [
    ...Array.map(INVALID_CODE, (code) => {
      return {
        code,
        errors: [
          {
            messageId: 'manualStatus',
          },
        ],
      };
    }),
    {
      code: 'if (response.status >= 200 && response.status < 300) handleSuccess();',
      errors: [
        {
          messageId: 'manualStatus',
        },
        {
          messageId: 'manualStatus',
        },
      ],
    },
  ],
  valid: [
    'HttpClientResponse.matchStatus({ "2xx": succeed, orElse: fail })(response);',
    'if (response.statusText === "OK") handleOk();',
    'if (response.status === expected) handleExpected();',
    'if (response.status === "ready") handleReady();',
    'if (response.code === 404) handleMissing();',
    'const isMissing = response.status === 404;',
    'if (response.status == 404) handleMissing();',
    'return response.status === 404;',
  ],
});

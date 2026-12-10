import { Array, String } from 'effect';

import { preferMatchStatus } from '#src/app/lint/prefer-match-status.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The import that makes a module a client of `effect/http`.
 */
const CLIENT_IMPORT = "import { HttpClientResponse } from 'effect/http'; ";

/**
 * The code the rule rejects in such a module, one report each.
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
  'if (isKeyRefusal(response.status)) rejectKey();',
  'if (!Array.contains(KEY_REFUSALS, response.status)) handleOther();',
  'const label = isMissing(response.status) ? "missing" : "found";',
  'if (isRedirect(redirectResponse.status)) follow();',
];

/**
 * The code the rule accepts in a module that imports the client response.
 */
const VALID_CODE = [
  'HttpClientResponse.matchStatus({ "2xx": succeed, orElse: fail })(response);',
  'if (response.statusText === "OK") handleOk();',
  'if (response.status === expected) handleExpected();',
  'if (response.status === "ready") handleReady();',
  'if (response.code === 404) handleMissing();',
  'const isMissing = response.status === 404;',
  'if (response.status == 404) handleMissing();',
  'return response.status === 404;',
  'logStatus(response.status);',
  'const isRefused = isKeyRefusal(response.status);',
  'if (isReady(response.statusText)) handleReady();',
  'if (isGenerationReady(generation.status)) deliver();',
];

ruleTester.run('house/prefer-match-status', preferMatchStatus, {
  invalid: [
    ...Array.map(INVALID_CODE, (code) => {
      return {
        code: String.concat(CLIENT_IMPORT, code),
        errors: [
          {
            messageId: 'manualStatus',
          },
        ],
      };
    }),
    {
      code: "import { HttpClient } from 'effect/http'; if (response.status === 404) handleMissing();",
      errors: [
        {
          messageId: 'manualStatus',
        },
      ],
    },
    {
      code: String.concat(CLIENT_IMPORT, 'if (response.status >= 200 && response.status < 300) handleSuccess();'),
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
    "import { HttpServerResponse } from 'effect/http'; if (response.status === 304) handleNotModified();",
    'if (response.status === 404) handleMissing();',
    "import { HttpClientResponse } from './local'; if (response.status === 404) handleMissing();",
    ...Array.map(VALID_CODE, (code) => {
      return String.concat(CLIENT_IMPORT, code);
    }),
  ],
});

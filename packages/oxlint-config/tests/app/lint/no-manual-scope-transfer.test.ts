import { noManualScopeTransfer } from '#src/app/lint/no-manual-scope-transfer.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'manualScopeTransfer',
};

ruleTester.run('studio/no-manual-scope-transfer', noManualScopeTransfer, {
  invalid: [
    {
      code: 'const answer = HttpEffect.scopeTransferToStream(HttpServerResponse.stream(body));',
      errors: [ERROR],
      name: 'transferring the scope to a stream body',
    },
    {
      code: "import { HttpEffect } from 'effect/http'; const answer = HttpEffect.scopeTransferToStream(response);",
      errors: [ERROR],
      name: 'an import from the http entry point',
    },
    {
      code: "import { HttpEffect as Http } from 'effect/http'; const answer = Http.scopeTransferToStream(response);",
      errors: [ERROR],
      name: 'an aliased import from the http entry point',
    },
    {
      code: 'const answer = response.pipe(HttpEffect.scopeTransferToStream);',
      errors: [ERROR],
      name: 'the transfer as a pipe step',
    },
    {
      code: 'HttpEffect.scopeDisableClose(scope);',
      errors: [ERROR],
      name: 'keeping the request scope open',
    },
  ],
  valid: ['const answer = HttpServerResponse.stream(body, { contentType });', 'const handled = HttpEffect.toHandled(handler, send);', 'const scope = Scope.close(scope, Exit.void);'],
});

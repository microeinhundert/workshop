import { describe, it } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { unindent } from '@microeinhundert/effect-kit';
import { Result, Schema } from 'effect';
import { CliError } from 'effect/cli';

import { requirePatchedPage } from '#src/features/reference/lib/page-patch.ts';
import { ModuleScriptMissing } from '#src/features/reference/model/reference-failures.ts';

/**
 * A page with a classic script before its module script and markup after it, as the vendored page has.
 */
const PAGE = unindent`
  <html><body>
  <script>window.classic = 1</script>
  <script type="module">let view = 0
  loop(last)</script>
  <p>after</p>
  </body></html>
`;

describe('The page patch', () => {
  it('appends the hook to the end of the module script, after the module own code and before its closing tag', () => {
    const patched = requirePatchedPage(PAGE, 'window.__peri = {}');

    assertSuccess(
      patched,
      unindent`
        <html><body>
        <script>window.classic = 1</script>
        <script type="module">let view = 0
        loop(last)
        window.__peri = {}
        </script>
        <p>after</p>
        </body></html>
      `,
    );
  });

  it('fails with ModuleScriptMissing where the page has no module script', () => {
    const failure = Result.flip(requirePatchedPage('<html><script>window.classic = 1</script></html>', 'window.__peri = {}'));

    assertSuccess(Result.map(failure, Schema.is(ModuleScriptMissing)), true);
    assertSuccess(
      Result.map(failure, (missing) => {
        return missing[CliError.userMessage];
      }),
      'The reference page has no closed <script type="module"> to append the hook to.',
    );
  });

  it('fails with ModuleScriptMissing where the module script is never closed', () => {
    const failure = Result.flip(requirePatchedPage('<script type="module">let view = 0', 'window.__peri = {}'));

    assertSuccess(Result.map(failure, Schema.is(ModuleScriptMissing)), true);
  });
});

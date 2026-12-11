import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { workspaceChecksReference } from '#src/shared/lib/generated-pages.ts';
import { unknownDocsNames } from '#src/shared/model/docs-names.ts';

layer(NodeServices.layer)('unknownDocsNames', (it) => {
  it.effect('finds nothing wrong in a page that names only commands, flags, configuration keys and constructors that exist', () => {
    return Effect.gen(function* () {
      const reference = yield* workspaceChecksReference;

      const page = Array.join(
        [
          'Run `npx workspace-checks check --check broken-link --json` and `workspace-checks baseline sync --root .`.',
          '`workspace-checks config check --config central.config.ts` loads it.',
          'Set `layout.projects.folder`, `naming.projectPackage`, `names.retired[].allowedIn`, `checks[].hint` and `projectFiles.glossary.map`; the `baseline` key.',
          "```ts\n{ id: 'links', use: 'broken-link', options: { skip: ['CHANGELOG.md'] } },\n{ id: 'parity', use: 'mcp-parity' },\n```",
        ],
        '\n\n',
      );

      assert.deepStrictEqual(unknownDocsNames(reference, page), []);
    });
  });

  it.effect('names every command, flag, configuration key and constructor a page gives that does not exist', () => {
    return Effect.gen(function* () {
      const reference = yield* workspaceChecksReference;

      const page = Array.join(['Run `workspace-checks fix` and `workspace-checks baseline sync --json`.', 'Set `layout.apps` and `names.retired[].since`; the `presets` key.', "```ts\n{ id: 'links', use: 'dead-link' },\n```"], '\n\n');

      assert.sameMembers(
        [...unknownDocsNames(reference, page)],
        ['workspace-checks has no command fix', 'workspace-checks baseline sync has no flag --json', 'no configuration key layout.apps', 'no configuration key names.retired[].since', 'no configuration key presets', 'no built-in constructor dead-link'],
      );
    });
  });
});

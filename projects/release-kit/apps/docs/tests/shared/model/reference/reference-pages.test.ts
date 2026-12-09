import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, pipe, String } from 'effect';

import { releaseKitReference } from '#src/shared/lib/generated-pages.ts';
import { referencePages } from '#src/shared/model/reference/reference-pages.ts';
import type { ReleaseKitReference } from '#src/shared/model/release-kit-reference.ts';

/**
 * The text of the page generated from a reference at the given path below `content/docs/`. The test reads the
 * reference, which runs release-kit's printer, once and passes it in.
 */
const pageText = Effect.fn('pageText')(function* (reference: ReleaseKitReference, file: string) {
  const pages = yield* referencePages(reference);

  const page = yield* Effect.fromOption(
    Array.findFirst(pages, (candidate) => {
      return candidate.file === file;
    }),
  );

  return page.text;
});

layer(NodeServices.layer)('referencePages', (it) => {
  it.effect('writes a section for every command of the command line, with its flags and arguments', () => {
    return Effect.gen(function* () {
      const reference = yield* releaseKitReference;
      const text = yield* pageText(reference, 'reference/cli.mdx');

      const missing = Array.filter(reference.commands, (command) => {
        return !pipe(text, String.includes(`## \`${Array.join(command.path, ' ')}\``));
      });

      assert.deepStrictEqual(missing, []);
      assert.include(text, '## `release-kit job publish`');
      assert.include(text, '| `--artifacts` | `string` | yes |');
      assert.include(text, '| `reference` | `string` | yes | The version to approve, as &lt;package>@&lt;version> |');
    });
  });

  it.effect('writes every key of release.config.ts with its type, whether it is required and its description', () => {
    return Effect.gen(function* () {
      const reference = yield* releaseKitReference;
      const text = yield* pageText(reference, 'reference/configuration.mdx');

      assert.include(text, '## Top-level keys');
      assert.match(text, /\| `name` \| `string` \| yes \| The Project's name, kebab-case/u);
      assert.match(text, /\| `prerelease` \| `string` \| no \| The pre tag/u);
      assert.include(text, '## `lanes.<lane>`');
      assert.match(text, /\| `source` \| `"dispatch" \\\| "pull_request" \\\| "release" \\\| object` \| yes \|/u);
      assert.include(text, '## `lanes.<lane>.source.push`');
      assert.include(text, "## `targets[]` with `kind: 'npm'`");
      assert.match(text, /\| `distTags` \| `Record<string, string>` \| no \|/u);
      assert.include(text, "## `targets[]` with `kind: 'pages'`");
      assert.match(text, /\| `outputDirectory` \| `string` \| yes \|/u);
      assert.include(text, '## `targets[].secrets`');
      assert.include(text, '## `verify`');
      assert.include(text, '## `github`');
    });
  });

  it.effect("makes the reference folder the sidebar's API reference tab, apart from the guides", () => {
    return Effect.gen(function* () {
      const reference = yield* releaseKitReference;
      const meta = yield* pageText(reference, 'reference/meta.json');

      assert.include(meta, '"root": true');
      assert.include(meta, '"title": "API reference"');
      assert.include(meta, '"pages": [\n    "cli",\n    "configuration"\n  ]');
    });
  });
});

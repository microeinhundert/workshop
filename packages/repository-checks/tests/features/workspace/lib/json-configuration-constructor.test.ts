import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { CheckIdSchema } from '@microeinhundert/workspace-checks';
import { Effect } from 'effect';

import { JSON_CONFIGURATION_CONSTRUCTOR } from '#src/features/workspace/lib/json-configuration-constructor.ts';
import { newViolations } from '#tests/helpers/new-violations.ts';

layer(NodeServices.layer)('JSON configuration', (it) => {
  it.effect('reports each line with an object on one line in a JSON file beside a manifest, and reads no other file and no vendored skill', () => {
    return Effect.gen(function* () {
      const violations = yield* newViolations(JSON_CONFIGURATION_CONSTRUCTOR, {
        '.agents/skills/vendored/package.json': '{ "name": "theirs" }\n',
        '.mcp.json': '{\n  "docs": { "command": "npx" }\n}\n',
        'package.json': {
          name: 'root',
          workspaces: ['packages/*'],
        },
        'packages/box/examples/message.json': '{ "Command": { "View": "Crane" } }\n',
        'packages/box/package.json': {
          name: '@demo/box',
        },
        'packages/box/src/box.ts': 'export const BOX = { width: 1 };\n',
        'packages/box/tsconfig.json': '{\n  "references": [\n    { "path": "./tsconfig.app.json" }\n  ]\n}\n',
        'skills-lock.json': {
          skills: {
            vendored: {},
          },
        },
      });

      const fix = 'Break the line after the `{` and format the file with `npx vp fmt <file>`, which puts each property on a line of its own.';

      assert.deepStrictEqual(violations, [
        {
          entry: CheckIdSchema.make('json-configuration'),
          fix,
          message: 'Line 2 of .mcp.json holds an object whose properties are not each on a line of their own.',
          subject: '.mcp.json:2',
        },
        {
          entry: CheckIdSchema.make('json-configuration'),
          fix,
          message: 'Line 3 of packages/box/tsconfig.json holds an object whose properties are not each on a line of their own.',
          subject: 'packages/box/tsconfig.json:3',
        },
      ]);
    });
  });
});

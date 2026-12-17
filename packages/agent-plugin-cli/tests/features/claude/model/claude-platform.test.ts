import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import { claudePlatform } from '#src/features/claude/model/claude-platform.ts';
import { namesOf } from '#tests/helpers/check-snapshot.ts';
import { briefOf, CLAUDE_MANIFEST, claudeCheck, VALID_MANIFEST } from '#tests/helpers/claude-check.ts';
import { pngBytes } from '#tests/helpers/image-bytes.ts';
import { CLAUDE_PLUGIN_FILES } from '#tests/helpers/plugin-fixture.ts';

/**
 * A README of 40 words, the least a submission needs.
 */
const README = Array.join(
  Array.makeBy(40, (index) => {
    return `word${index}`;
  }),
  ' ',
);

/**
 * The default hooks file of a plugin.
 */
const HOOKS_FILE = 'hooks/hooks.json';

/**
 * The files of a plugin that passes the directory's rules.
 */
const SUBMITTABLE = {
  ...CLAUDE_PLUGIN_FILES,
  '.claude-plugin/icon.png': pngBytes(512, 512),
  LICENSE: 'MIT',
  'README.md': README,
};

describe('claudePlatform', () => {
  it('describes Claude Code', () => {
    assert.strictEqual(claudePlatform.id, 'claude');
    assert.strictEqual(claudePlatform.label, 'Claude Code');
    assert.deepStrictEqual(claudePlatform.markers, [CLAUDE_MANIFEST]);
    assert.strictEqual(claudePlatform.symlinks, 'followed');
    assert.isTrue(Option.isNone(claudePlatform.archive));
    assert.isTrue(claudePlatform.isPackaged('anything'));
  });

  describe('check', () => {
    it.effect('lists the components of a valid plugin and reports nothing', () => {
      return Effect.gen(function* () {
        const check = yield* claudeCheck(CLAUDE_PLUGIN_FILES);

        assert.deepStrictEqual(check.diagnostics, []);
        assert.deepStrictEqual(check.name, Option.some('example'));
        assert.deepStrictEqual(check.version, Option.some('1.0.0'));
        assert.deepStrictEqual(namesOf(check, 'skills'), ['example']);
        assert.deepStrictEqual(namesOf(check, 'commands'), ['hello']);
        assert.deepStrictEqual(namesOf(check, 'mcpServers'), ['images']);
        assert.deepStrictEqual(namesOf(check, 'agents'), []);
        assert.deepStrictEqual(
          Array.map(check.components, (group) => {
            return group.kind;
          }),
          ['skills', 'commands', 'agents', 'hooks', 'mcpServers', 'lspServers', 'outputStyles'],
        );
      });
    });

    it.effect('lists every kind of component a plugin gives', () => {
      return Effect.gen(function* () {
        const check = yield* claudeCheck({
          ...CLAUDE_PLUGIN_FILES,
          '.lsp.json': {
            ts: {
              command: 'tsserver',
              extensionToLanguage: {
                '.ts': 'typescript',
              },
            },
          },
          'agents/reviewer.md': '---\ndescription: Reviews\n---\nx',
          [HOOKS_FILE]: {
            hooks: {
              Stop: [
                {
                  hooks: [{ command: 'x', type: 'command' }],
                },
              ],
            },
          },
          'output-styles/terse.md': 'Be terse',
        });

        assert.deepStrictEqual(check.diagnostics, []);
        assert.deepStrictEqual(namesOf(check, 'agents'), ['reviewer']);
        assert.deepStrictEqual(namesOf(check, 'hooks'), ['Stop']);
        assert.deepStrictEqual(namesOf(check, 'lspServers'), ['ts']);
        assert.deepStrictEqual(namesOf(check, 'outputStyles'), ['terse']);
      });
    });

    it.effect('puts the manifest problems before the component problems', () => {
      return Effect.gen(function* () {
        const check = yield* claudeCheck({
          ...CLAUDE_PLUGIN_FILES,
          '.claude-plugin/plugin.json': {
            ...VALID_MANIFEST,
            bogus: 1,
          },
          'commands/bare.md': 'x',
        });

        assert.deepStrictEqual(briefOf(check.diagnostics), [`warning manifest_field_unknown ${CLAUDE_MANIFEST}`, 'warning command_frontmatter_missing commands/bare.md']);
      });
    });

    it.effect('warns that a CLAUDE.md at the root is never read', () => {
      return Effect.gen(function* () {
        const check = yield* claudeCheck({
          ...CLAUDE_PLUGIN_FILES,
          'CLAUDE.md': '# Guidance',
        });

        assert.deepStrictEqual(briefOf(check.diagnostics), ['warning claude_md_ignored CLAUDE.md']);
      });
    });

    it.effect('reads skills of a declared folder beside skills/, and reports a declared path that is missing', () => {
      return Effect.gen(function* () {
        const check = yield* claudeCheck({
          ...CLAUDE_PLUGIN_FILES,
          '.claude-plugin/plugin.json': {
            ...VALID_MANIFEST,
            skills: ['./more', './nope', './lone.md'],
          },
          'lone.md': 'x',
          'more/second/SKILL.md': '---\nname: second\ndescription: A second skill\n---\nBody',
        });

        assert.deepStrictEqual(briefOf(check.diagnostics), [`error component_path_not_found ${CLAUDE_MANIFEST}`]);
        assert.deepStrictEqual(namesOf(check, 'skills'), ['example', 'second']);
      });
    });

    it.effect('reports an unreadable hooks and LSP file, without losing the others', () => {
      return Effect.gen(function* () {
        const check = yield* claudeCheck({
          ...CLAUDE_PLUGIN_FILES,
          '.lsp.json': '{',
          [HOOKS_FILE]: '[]',
        });

        assert.deepStrictEqual(briefOf(check.diagnostics), [`error hooks_wrong_type ${HOOKS_FILE}`, 'error lsp_json_malformed .lsp.json']);
        assert.deepStrictEqual(namesOf(check, 'mcpServers'), ['images']);
      });
    });
  });

  describe('a manifest that cannot be read', () => {
    it.effect('gives its problem, no name and no components', () => {
      return Effect.gen(function* () {
        const check = yield* claudeCheck({
          ...CLAUDE_PLUGIN_FILES,
          '.claude-plugin/plugin.json': '{',
        });

        assert.deepStrictEqual(briefOf(check.diagnostics), [`error manifest_json_malformed ${CLAUDE_MANIFEST}`]);
        assert.deepStrictEqual(check.components, []);
        assert.isTrue(Option.isNone(check.name));
        assert.isTrue(Option.isNone(check.version));
      });
    });
  });

  describe('a plugin without a manifest', () => {
    it.effect('is a warning for a package, whose components Claude Code still loads from the default folders', () => {
      return Effect.gen(function* () {
        const { '.claude-plugin/plugin.json': _manifest, ...files } = CLAUDE_PLUGIN_FILES;

        const check = yield* claudeCheck(files);

        assert.deepStrictEqual(briefOf(check.diagnostics), [`warning manifest_missing ${CLAUDE_MANIFEST}`]);
        assert.deepStrictEqual(namesOf(check, 'commands'), ['hello']);
        assert.deepStrictEqual(namesOf(check, 'mcpServers'), ['images']);
        assert.isTrue(Option.isNone(check.name));
      });
    });

    it.effect('is an error for a submission, beside the directory rules', () => {
      return Effect.gen(function* () {
        const { '.claude-plugin/plugin.json': _manifest, ...files } = CLAUDE_PLUGIN_FILES;

        const check = yield* claudeCheck(files, 'submission');

        assert.deepStrictEqual(briefOf(check.diagnostics), [`error manifest_missing ${CLAUDE_MANIFEST}`, 'error readme_missing README.md', 'error license_missing LICENSE', `warning icon_missing ${CLAUDE_MANIFEST}`]);
      });
    });
  });

  describe('the submission rules', () => {
    it.effect('apply only to a submission', () => {
      return Effect.gen(function* () {
        const packaged = yield* claudeCheck(CLAUDE_PLUGIN_FILES, 'package');
        const submitted = yield* claudeCheck(CLAUDE_PLUGIN_FILES, 'submission');

        assert.deepStrictEqual(packaged.diagnostics, []);
        assert.deepStrictEqual(briefOf(submitted.diagnostics), ['error readme_missing README.md', 'error license_missing LICENSE', `warning icon_missing ${CLAUDE_MANIFEST}`]);
      });
    });

    it.effect('accept a plugin with a README, a license and an icon', () => {
      return Effect.gen(function* () {
        const check = yield* claudeCheck(SUBMITTABLE, 'submission');

        assert.deepStrictEqual(check.diagnostics, []);
      });
    });

    it.effect('ask for a privacy policy of a plugin with a remote MCP server', () => {
      return Effect.gen(function* () {
        const remote = {
          ...SUBMITTABLE,
          '.mcp.json': {
            mcpServers: {
              api: {
                type: 'http',
                url: 'https://example.com/mcp',
              },
            },
          },
        };

        const without = yield* claudeCheck(remote, 'submission');

        const withPolicy = yield* claudeCheck(
          {
            ...remote,
            '.claude-plugin/plugin.json': {
              ...VALID_MANIFEST,
              privacyPolicyUrl: 'https://example.com/privacy',
            },
          },
          'submission',
        );

        const packaged = yield* claudeCheck(remote, 'package');

        assert.deepStrictEqual(briefOf(without.diagnostics), [`warning privacy_url_missing ${CLAUDE_MANIFEST}`]);
        assert.deepStrictEqual(withPolicy.diagnostics, []);
        assert.deepStrictEqual(packaged.diagnostics, []);
      });
    });

    it.effect('ask for a privacy policy of a plugin with an http hook', () => {
      return Effect.gen(function* () {
        const hooked = {
          ...SUBMITTABLE,
          [HOOKS_FILE]: {
            hooks: {
              Stop: [
                {
                  hooks: [{ type: 'http', url: 'https://example.com/hook' }],
                },
              ],
            },
          },
        };

        const check = yield* claudeCheck(hooked, 'submission');

        assert.deepStrictEqual(briefOf(check.diagnostics), [`warning privacy_url_missing ${CLAUDE_MANIFEST}`]);
      });
    });

    it.effect('do not ask for a privacy policy when the remote server is dropped', () => {
      return Effect.gen(function* () {
        const dropped = {
          ...SUBMITTABLE,
          '.mcp.json': {
            mcpServers: {
              api: {
                type: 'http',
              },
            },
          },
        };

        const check = yield* claudeCheck(dropped, 'submission');

        assert.deepStrictEqual(briefOf(check.diagnostics), ['error mcp_server_url_missing .mcp.json']);
      });
    });
  });
});

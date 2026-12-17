import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { checkClaudeManifest } from '#src/features/claude/model/claude-manifest.ts';
import type { Target } from '#src/features/plugin/model/check-options.ts';
import { messagesOf } from '#tests/helpers/check-snapshot.ts';
import { briefOf, CLAUDE_MANIFEST, expectEqual, manifestSnapshot } from '#tests/helpers/claude-check.ts';

/**
 * The brief diagnostics of the manifest rules for the valid manifest with some fields replaced.
 */
const briefOfFields = (fields: Parameters<typeof manifestSnapshot>[0], target: Target = 'package') => {
  return Effect.map(manifestSnapshot(fields), (snapshot) => {
    return briefOf(checkClaudeManifest(snapshot, target).diagnostics);
  });
};

describe('Claude manifest rules (fields and listings)', () => {
  describe('field names', () => {
    it.effect('warns of unknown, misplaced and experimental fields', () => {
      return Effect.gen(function* () {
        yield* expectEqual(
          briefOfFields({
            bogus: 1,
          }),
          [`warning manifest_field_unknown ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            category: 'x',
          }),
          [`warning manifest_field_misplaced ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            monitors: [],
          }),
          [`warning manifest_field_experimental ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            displayName: 'x',
            license: 'MIT',
          }),
          [],
        );
      });
    });
  });

  describe('component fields', () => {
    it.effect('require a path or a list of paths, and for hooks, MCP and LSP also an object', () => {
      return Effect.gen(function* () {
        yield* expectEqual(
          briefOfFields({
            commands: 1,
          }),
          [`error manifest_commands_wrong_type ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            agents: {
              alpha: 1,
            },
          }),
          [`error manifest_agents_wrong_type ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            skills: [1],
          }),
          [`error manifest_skills_wrong_type ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            hooks: true,
          }),
          [`error manifest_hooks_wrong_type ${CLAUDE_MANIFEST}`],
        );
        yield* expectEqual(
          briefOfFields({
            mcpServers: 1,
          }),
          [`error manifest_mcp_servers_wrong_type ${CLAUDE_MANIFEST}`],
        );
      });
    });

    it.effect('name the form in the message', () => {
      return Effect.gen(function* () {
        const snapshot = yield* manifestSnapshot({
          commands: 1,
          hooks: 1,
        });

        const messages = messagesOf(checkClaudeManifest(snapshot, 'package').diagnostics);

        assert.deepStrictEqual(messages, ['commands must be a path or an array of paths, not number', 'hooks must be a path, an array of paths or an object, not number']);
      });
    });
  });

  describe('listing URLs', () => {
    it.effect('warn of a URL that is not HTTPS only for a submission', () => {
      return Effect.gen(function* () {
        const fields = {
          homepage: 'http://example.com',
          privacyPolicyUrl: 'ftp://example.com',
          repository: 'https://example.com',
        };

        yield* expectEqual(briefOfFields(fields, 'package'), []);
        yield* expectEqual(briefOfFields(fields, 'submission'), [`warning listing_url_scheme ${CLAUDE_MANIFEST}`, `warning listing_url_scheme ${CLAUDE_MANIFEST}`]);
      });
    });
  });
});

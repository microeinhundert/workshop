import { assert, describe, it } from '@effect/vitest';
import { Effect, String } from 'effect';

import type { PackageEntry } from '#src/features/plugin/model/plugin-snapshot.ts';
import { pngBytes, svgBytes } from '#tests/helpers/image-bytes.ts';
import { pluginSnapshot } from '#tests/helpers/plugin-snapshot.ts';
import { gifBytes } from '#tests/helpers/raster-bytes.ts';
import { checkOf, checkSkillsOf, codesOf, expectEqual } from '#tests/helpers/skill-check.ts';

/**
 * Where the example skill's agent file is.
 */
const AGENT = 'skills/example/agents/openai.yaml';

/**
 * A valid interface mapping of the agent file.
 */
const INTERFACE = 'interface:\n  display_name: Example\n  short_description: Does things\n';

/**
 * The diagnostic codes of the example plugin with the given agent file text, and any further files.
 */
const agentCodes = (
  agent: string | Uint8Array,
  files: {
    readonly [path: string]: string | Uint8Array;
  } = {},
) => {
  return Effect.map(
    pluginSnapshot({
      ...files,
      [AGENT]: agent,
    }),
    (snapshot) => {
      return codesOf(checkSkillsOf(snapshot).diagnostics);
    },
  );
};

describe('agents/openai.yaml', () => {
  it.effect('is optional', () => {
    return Effect.gen(function* () {
      const check = yield* checkOf({});

      assert.deepStrictEqual(check.diagnostics, []);
    });
  });

  it.effect('accepts a full interface, policy and dependencies', () => {
    return Effect.gen(function* () {
      const text = `${INTERFACE}  default_prompt: Do it\n  brand_color: "#1ABCFE"\n  icon_small: assets/small.png\n  icon_large: assets/large.svg\npolicy:\n  allow_implicit_invocation: false\n  products: [CHAT, CODEX]\ndependencies:\n  tools: []\n`;

      const codes = yield* agentCodes(text, {
        'skills/example/assets/large.svg': svgBytes(64, 64),
        'skills/example/assets/small.png': pngBytes(64, 64),
      });

      assert.deepStrictEqual(codes, []);
    });
  });

  it.effect('refuses a file that is not a regular file', () => {
    return Effect.gen(function* () {
      const link: PackageEntry = {
        path: AGENT,
        type: 'symlink',
      };

      const snapshot = yield* pluginSnapshot().pipe(
        Effect.map((base) => {
          return {
            entries: [...base.entries, link],
          };
        }),
      );

      assert.deepStrictEqual(codesOf(checkSkillsOf(snapshot).diagnostics), ['skill_agent_not_regular_file']);
    });
  });

  it.effect('refuses bytes that are not UTF-8', () => {
    return expectEqual(agentCodes(new Uint8Array([0xff, 0xfe, 0xfd])), ['skill_agent_invalid_utf8']);
  });

  it.effect('refuses malformed YAML', () => {
    return expectEqual(agentCodes('interface: [oops'), ['skill_agent_yaml_malformed']);
  });

  it.effect('requires a mapping at the top', () => {
    return expectEqual(agentCodes('- a\n- b'), ['skill_agent_top_level_wrong_type']);
  });

  it.effect('requires an interface mapping', () => {
    return Effect.gen(function* () {
      yield* expectEqual(agentCodes('policy:\n  products: [CHAT]\n'), ['skill_agent_interface_missing']);
      yield* expectEqual(agentCodes('interface: text'), ['skill_agent_interface_wrong_type']);
    });
  });

  it.effect('requires a display name and a short description', () => {
    return expectEqual(agentCodes('interface:\n  other: 1\n'), ['skill_agent_display_name_missing', 'skill_agent_short_description_missing']);
  });

  it.effect('limits and checks the text fields', () => {
    return Effect.gen(function* () {
      const long = `interface:\n  display_name: ${String.repeat('n', 81)}\n  short_description: ${String.repeat('s', 241)}\n  default_prompt: ${String.repeat('p', 513)}\n`;

      yield* expectEqual(agentCodes(long), ['skill_agent_display_name_too_long', 'skill_agent_short_description_too_long', 'skill_agent_default_prompt_too_long']);
      yield* expectEqual(agentCodes(`${INTERFACE}  brand_color: red\n`), ['skill_agent_brand_color_format']);
      yield* expectEqual(agentCodes('interface:\n  display_name: 5\n  short_description: Fine\n'), ['skill_agent_display_name_wrong_type']);
    });
  });

  it.effect('checks icons: type, blankness, existence, regular file and image', () => {
    return Effect.gen(function* () {
      yield* expectEqual(agentCodes(`${INTERFACE}  icon_small: 5\n`), ['skill_agent_icon_small_wrong_type']);
      yield* expectEqual(agentCodes(`${INTERFACE}  icon_large: "  "\n`), ['skill_agent_icon_large_empty']);
      yield* expectEqual(agentCodes(`${INTERFACE}  icon_small: assets/none.png\n`), ['declared_asset_file_missing']);
      yield* expectEqual(agentCodes(`${INTERFACE}  icon_small: references\n`), ['declared_asset_not_regular_file']);
      yield* expectEqual(agentCodes(`${INTERFACE}  icon_small: ../../../x.png\n`), ['declared_asset_path_outside_package']);

      const gif = yield* agentCodes(`${INTERFACE}  icon_small: assets/icon.png\n`, {
        'skills/example/assets/icon.png': gifBytes(64, 64),
      });

      assert.deepStrictEqual(gif, ['raster_image_decode_failed']);
    });
  });

  it.effect('limits the policy to its two keys with the right types', () => {
    return Effect.gen(function* () {
      yield* expectEqual(agentCodes(`${INTERFACE}policy: 5\n`), ['skill_agent_policy_wrong_type']);
      yield* expectEqual(agentCodes(`${INTERFACE}policy:\n  products: [OTHER]\n`), ['skill_agent_allow_implicit_invocation_wrong_type']);
      yield* expectEqual(agentCodes(`${INTERFACE}policy:\n  products: CHAT\n`), ['skill_agent_allow_implicit_invocation_wrong_type']);
      yield* expectEqual(agentCodes(`${INTERFACE}policy:\n  allow_implicit_invocation: "yes"\n`), ['skill_agent_allow_implicit_invocation_wrong_type']);
      yield* expectEqual(agentCodes(`${INTERFACE}policy:\n  extra: true\n`), ['skill_agent_allow_implicit_invocation_wrong_type']);
      yield* expectEqual(agentCodes(`${INTERFACE}policy:\n  extra: null\n`), ['skill_agent_allow_implicit_invocation_wrong_type']);
      yield* expectEqual(agentCodes(`${INTERFACE}policy: {}\n`), []);
      yield* expectEqual(agentCodes(`${INTERFACE}policy:\n  products: [CHAT, CODEX]\n  allow_implicit_invocation: null\n`), []);
    });
  });

  it.effect('supports only dependencies.tools', () => {
    return Effect.gen(function* () {
      yield* expectEqual(agentCodes(`${INTERFACE}dependencies: 5\n`), ['skill_agent_dependencies_wrong_type']);
      yield* expectEqual(agentCodes(`${INTERFACE}dependencies:\n  skills: []\n`), ['skill_agent_dependency_unsupported']);
    });
  });
});

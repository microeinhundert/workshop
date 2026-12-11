import { Array, Effect, Option, Path } from 'effect';

import type { RuleRun } from '#src/features/config/lib/built-in-constructor.ts';
import { ConfigChain } from '#src/features/config/model/config-chain.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { describeArea, type SelfProtectionOptions } from '#src/features/protection/lib/self-protection-constructor.ts';
import { editedFile, projectFolder, type ToolCall } from '#src/features/protection/lib/tool-call-writes.ts';
import { type ProtectedArea, ProtectedAreaSchema, type ProtectedPlaces, type ProtectedWrite, protectedWrite } from '#src/features/protection/model/protected-areas.ts';
import { findCheckout } from '#src/features/session/api/git-checkout.ts';
import { STATE_FOLDER, temporaryStateRoot } from '#src/features/session/api/state-entry.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';

/**
 * The settings files of the project and of the user (`CLAUDE_CONFIG_DIR`, else `~/.claude`).
 */
const settingsFiles = Effect.fnUntraced(function* (project: string) {
  const path = yield* Path.Path;
  const home = yield* sessionVariable('HOME');
  const configured = yield* sessionVariable('CLAUDE_CONFIG_DIR');

  const userFolder = Option.orElse(configured, () => {
    return Option.map(home, (folder) => {
      return path.join(folder, '.claude');
    });
  });

  return Array.flatMap([path.join(project, '.claude'), ...Option.toArray(userFolder)], (folder) => {
    return [path.join(folder, 'settings.json'), path.join(folder, 'settings.local.json')];
  });
});

/**
 * The state folders of the project's working copy and of the temporary folder.
 */
const stateFolders = Effect.fnUntraced(function* (project: string) {
  const path = yield* Path.Path;
  const checkout = yield* findCheckout(project);
  const temporaryRoot = yield* temporaryStateRoot;

  const checkoutFolder = Option.map(checkout, ({ gitDir }) => {
    return path.join(gitDir, STATE_FOLDER);
  });

  return [...Option.toArray(checkoutFolder), temporaryRoot];
});

/**
 * Where the protected areas lie for a call: the loaded configuration's files, the settings of the project and of the
 * user, the hooks of the plugin that runs the hook (`CLAUDE_PLUGIN_ROOT`), and the state folders.
 */
const protectedPlaces = Effect.fnUntraced(function* (input: HookInput) {
  const path = yield* Path.Path;
  const configChain = yield* ConfigChain;
  const project = yield* projectFolder(input);
  const pluginRoot = yield* sessionVariable('CLAUDE_PLUGIN_ROOT');
  const settings = yield* settingsFiles(project);
  const state = yield* stateFolders(project);

  const pluginHooks = Option.map(pluginRoot, (root) => {
    return path.join(root, 'hooks', 'hooks.json');
  });

  const places: ProtectedPlaces = {
    config: [...configChain.files, ...configChain.allowFiles],
    pluginHooks: Option.toArray(pluginHooks),
    settings,
    state,
  };

  return places;
});

/**
 * The areas a configuration guards.
 */
const guardedAreas = (options: SelfProtectionOptions) => {
  return Array.filter(ProtectedAreaSchema.literals, (area) => {
    return options[area];
  });
};

/**
 * The refusal of a write into a protected area.
 */
const writeRefusal = ({ area, write }: ProtectedWrite) => {
  return DecisionSchema.cases.Deny.make({
    fix: `Leave ${write.path} as it is and hand the change to the person running the session; reading it is unaffected. Only they may change ${describeArea(area)}: they edit the harness configuration and run \`harness-kit settings sync\`.`,
    reason: `${write.form} would write ${write.path}, ${describeArea(area)}, which harness-kit protects from the agent.`,
  });
};

/**
 * The Decision of self-protection for an editing tool call: a deny when the file it writes lies in a guarded area,
 * else an allow.
 */
const decideCall = Effect.fnUntraced(function* (call: ToolCall, guarded: readonly ProtectedArea[]) {
  const edited = yield* editedFile(call);

  if (Option.isNone(edited)) {
    return DecisionSchema.cases.Allow.make({});
  }

  const places = yield* protectedPlaces(call);

  return Option.match(protectedWrite(places, guarded, [edited.value]), {
    onNone: () => {
      return DecisionSchema.cases.Allow.make({});
    },
    onSome: writeRefusal,
  });
});

/**
 * Self-protection's rule: it decides calls of the editing tools (`self-protection-constructor.ts`); an allow while
 * every area is off.
 */
export const selfProtectionRule = (options: SelfProtectionOptions): RuleRun => {
  const guarded = guardedAreas(options);

  return (input: HookInput) => {
    if (!Array.isReadonlyArrayNonEmpty(guarded) || !HookInputSchema.isAnyOf(['PreToolUse'])(input)) {
      return Effect.succeed(DecisionSchema.cases.Allow.make({}));
    }

    return decideCall(input, guarded);
  };
};

import { Array, Config, Duration, Effect, Function, Match, Option, Path, pipe, Result, Schema } from 'effect';

import { ConfigChain } from '#src/features/config/model/config-chain.ts';
import { PolicyConstructorNameSchema } from '#src/features/config/model/harness-config.ts';
import { policyConstructor, type PolicyRule } from '#src/features/config/model/policy-constructor.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { type FileWrite, mentionsArea, PROTECTED_AREAS, type ProtectedArea, type ProtectedPlaces, type ProtectedWrite, protectedWrite } from '#src/features/protection/model/protected-areas.ts';
import { type ShellWrites, shellWrites } from '#src/features/protection/model/shell-writes.ts';
import { findCheckout } from '#src/features/session/api/git-checkout.ts';
import { STATE_FOLDER, temporaryStateRoot } from '#src/features/session/api/state-entry.ts';

/**
 * The tools that edit one file, named by `file_path` or `notebook_path`.
 */
const EDITING_TOOLS = ['Edit', 'MultiEdit', 'NotebookEdit', 'Write'];

/**
 * A word in raw command text that may write a file: a redirection, or a program that writes the files it is given.
 */
const WRITE_MARKER = />|\b(?:cp|dd|gsed|install|ln|mv|perl|rm|rsync|ruby|sed|shred|tee|truncate|unlink)\b/u;

/**
 * An area that is guarded unless the configuration switches it off.
 */
const GUARDED = Schema.Boolean.pipe(Schema.withDecodingDefaultKey(Effect.succeed(true)));

/**
 * The options of `self-protection`: one switch per protected area, each on unless set to `false`.
 */
const SelfProtectionOptionsSchema = Schema.Struct({
  config: GUARDED,
  pluginHooks: GUARDED,
  settings: GUARDED,
  state: GUARDED,
});

/**
 * The decoded options of `self-protection`.
 */
type SelfProtectionOptions = typeof SelfProtectionOptionsSchema.Type;

/**
 * A `PreToolUse` call.
 */
type ToolCall = Extract<
  HookInput,
  {
    readonly event: 'PreToolUse';
  }
>;

/**
 * What each protected area is, as a refusal names it.
 */
const describeArea = Match.type<ProtectedArea>().pipe(
  Match.when('config', Function.constant('a file of the harness configuration')),
  Match.when('settings', Function.constant("Claude Code's settings, which register the hooks")),
  Match.when('pluginHooks', Function.constant("a plugin's hook registration")),
  Match.when('state', Function.constant("the harness's session state")),
  Match.exhaustive,
);

/**
 * A variable of the environment the hook runs in, if it is set.
 */
const variable = (name: string) => {
  return Config.option(Config.String(name)).pipe(Effect.orElseSucceed(Option.none<string>));
};

/**
 * The folder the session works in: `CLAUDE_PROJECT_DIR`, else the call's folder.
 */
const projectFolder = Effect.fnUntraced(function* (input: HookInput) {
  const path = yield* Path.Path;
  const project = yield* variable('CLAUDE_PROJECT_DIR');

  return path.resolve(Option.getOrElse(project, Function.constant(input.cwd)));
});

/**
 * The settings files of the project and of the user (`CLAUDE_CONFIG_DIR`, else `~/.claude`).
 */
const settingsFiles = Effect.fnUntraced(function* (project: string) {
  const path = yield* Path.Path;
  const home = yield* variable('HOME');
  const configured = yield* variable('CLAUDE_CONFIG_DIR');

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
  const pluginRoot = yield* variable('CLAUDE_PLUGIN_ROOT');
  const settings = yield* settingsFiles(project);
  const state = yield* stateFolders(project);

  const pluginHooks = Option.map(pluginRoot, (root) => {
    return path.join(root, 'hooks', 'hooks.json');
  });

  return {
    config: [...configChain.files, ...configChain.allowFiles],
    pluginHooks: Option.toArray(pluginHooks),
    settings,
    state,
  } satisfies ProtectedPlaces;
});

/**
 * The environment a Bash command's words are expanded in: the project folder, and the home folder when it is known.
 */
const lineEnvironment = Effect.fnUntraced(function* (call: ToolCall) {
  const project = yield* projectFolder(call);
  const home = yield* variable('HOME');

  return Option.match(home, {
    onNone: () => {
      return {
        CLAUDE_PROJECT_DIR: project,
      };
    },
    onSome: (folder) => {
      return {
        CLAUDE_PROJECT_DIR: project,
        HOME: folder,
      };
    },
  });
});

/**
 * The file an editing tool call writes, if the call is one.
 */
const editedFile = Effect.fnUntraced(function* (call: ToolCall) {
  const path = yield* Path.Path;

  const target = Option.orElse(call.toolInput.filePath, () => {
    return call.toolInput.notebookPath;
  });

  return pipe(
    target,
    Option.filter(() => {
      return Array.contains(EDITING_TOOLS, call.toolName);
    }),
    Option.map((file): FileWrite => {
      return {
        form: `the ${call.toolName} tool`,
        path: path.resolve(call.cwd, file),
        removal: false,
      };
    }),
  );
});

/**
 * The files a tool call would write and, for a Bash command the parser cannot read completely, its raw text.
 */
const callWrites = Effect.fnUntraced(function* (call: ToolCall) {
  if (call.toolName !== 'Bash') {
    const edited = yield* editedFile(call);

    return {
      unparsed: Option.none<string>(),
      writes: Option.toArray(edited),
    } satisfies ShellWrites;
  }

  const environment = yield* lineEnvironment(call);

  return shellWrites(Option.getOrElse(call.toolInput.command, Function.constant('')), {
    cwd: call.cwd,
    environment,
  });
});

/**
 * The step that clears a refused write into an area.
 */
const refusalFix = (area: ProtectedArea, file: string) => {
  return `Leave ${file} as it is and hand the change to the person running the session; reading it is unaffected. Only they may let the agent write ${describeArea(area)}: with \`${area}: false\` in the options of the \`self-protection\` entry of the harness configuration, or through an override that entry declares.`;
};

/**
 * The areas a configuration guards.
 */
const guardedAreas = (options: SelfProtectionOptions) => {
  return Array.filter(PROTECTED_AREAS, (area) => {
    return options[area];
  });
};

/**
 * The refusal of a write into a protected area.
 */
const writeRefusal = ({ area, write }: ProtectedWrite) => {
  return DecisionSchema.cases.Deny.make({
    fix: refusalFix(area, write.path),
    reason: `${write.form} would write ${write.path}, ${describeArea(area)}, which harness-kit protects from the agent.`,
  });
};

/**
 * The refusal of a command the parser could not read completely whose raw text mentions a protected area.
 */
const rawRefusal = (area: ProtectedArea) => {
  return DecisionSchema.cases.Deny.make({
    fix: `Write the command so the shell parser reads it completely (close every quote and substitution). ${refusalFix(area, 'the file')}`,
    reason: `harness-kit could not parse the command completely and matched its raw text: it mentions ${describeArea(area)} next to a word that may write it.`,
  });
};

/**
 * The guarded area raw text mentions next to a word that may write, for a command the parser could not read
 * completely.
 */
const mentionedArea = (places: ProtectedPlaces, guarded: readonly ProtectedArea[], unparsed: Option.Option<string>) => {
  return pipe(
    unparsed,
    Option.filter((raw) => {
      return WRITE_MARKER.test(raw);
    }),
    Option.flatMap((raw) => {
      return Array.findFirst(guarded, mentionsArea(places, raw));
    }),
  );
};

/**
 * The Decision of self-protection for a tool call: a deny for the first write into a guarded area, or, for a Bash
 * command the parser cannot read completely, for raw text that mentions a guarded area next to a word that may write.
 */
const protectionDecision = (options: SelfProtectionOptions) => {
  const guarded = guardedAreas(options);

  return Effect.fnUntraced(function* (call: ToolCall) {
    const places = yield* protectedPlaces(call);
    const found = yield* callWrites(call);

    return Option.match(protectedWrite(places, guarded, found.writes), {
      onNone: () => {
        return Option.match(mentionedArea(places, guarded, found.unparsed), {
          onNone: () => {
            return DecisionSchema.cases.Allow.make({});
          },
          onSome: rawRefusal,
        });
      },
      onSome: writeRefusal,
    });
  });
};

/**
 * The ways local options loosen the extended configuration's: each area it switches off.
 */
const areaLoosenings = (central: SelfProtectionOptions, local: SelfProtectionOptions) => {
  return Array.filterMap(PROTECTED_AREAS, (area) => {
    if (!central[area] || local[area]) {
      return Result.failVoid;
    }

    return Result.succeed(`no longer protects ${describeArea(area)} (${area})`);
  });
};

/**
 * Self-protection's rule: it decides tool calls of Bash and the editing tools.
 */
const protectionRule = (options: SelfProtectionOptions) => {
  const decide = protectionDecision(options);

  return {
    events: ['PreToolUse'],
    run: (input: HookInput) => {
      return Option.match(Option.liftPredicate(input, HookInputSchema.isAnyOf(['PreToolUse'])), {
        onNone: () => {
          return Effect.succeed(DecisionSchema.cases.Allow.make({}));
        },
        onSome: decide,
      });
    },
    tools: ['Bash', ...EDITING_TOOLS],
  } satisfies PolicyRule;
};

/**
 * `self-protection`, on by default: the agent may not write the harness configuration (every file of its `extend`
 * chain and the allow files of its overrides), Claude Code's settings, a plugin's `hooks/hooks.json` or the kit's
 * session state, through the edit tools or Bash (redirections, `tee`, `sed -i`, `perl -pi`, `cp`, `mv`, `install`,
 * `rsync`, `ln`, `dd of=`, `rm`, `truncate`, also behind wrappers and in `sh -c`); reading stays free. A configuration
 * switches an area off with `<area>: false`; an extending configuration may not.
 */
export const SELF_PROTECTION = policyConstructor({
  defaultId: PolicyIdSchema.make('self-protection'),
  failMode: 'closed',
  loosenings: areaLoosenings,
  make: protectionRule,
  name: PolicyConstructorNameSchema.make('self-protection'),
  options: SelfProtectionOptionsSchema,
  timeout: Duration.seconds(2),
});

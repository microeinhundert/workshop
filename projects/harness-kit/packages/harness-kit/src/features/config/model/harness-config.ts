// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Duration, Predicate, Schema } from 'effect';

import { GatesConfigSchema } from '#src/features/gate/model/gate.ts';
import { HookEventSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { FailModeSchema, type Policy, PolicyIdSchema, PolicyOverrideSchema } from '#src/features/hook/model/policy.ts';
import { SupportedPackageManagerSchema } from '#src/features/package-manager/model/package-manager-layout.ts';
import { PermissionsConfigSchema, SandboxConfigSchema } from '#src/features/permissions/model/native-permissions.ts';
import type { PolicyServices } from '#src/features/project/model/policy-root.ts';
import { ProjectsConfigSchema } from '#src/features/project/model/project-settings.ts';
import { StacksSchema } from '#src/features/project/model/stacks.ts';
import { TrackerSettingsSchema } from '#src/features/tracker/model/tracker-settings.ts';

/**
 * The name a Policy constructor is known by in a configuration entry's `use`, such as `command`.
 */
export const PolicyConstructorNameSchema = Schema.NonEmptyString.annotate({
  description: "The name of the kit's Policy constructor that builds the Policy.",
  examples: ['stop-command'],
}).pipe(Schema.brand('PolicyConstructorName'));

/**
 * The name of a Policy constructor.
 */
export type PolicyConstructorName = typeof PolicyConstructorNameSchema.Type;

/**
 * Where any entry's Policy runs: `stack`, a stack of the configuration's `stacks`, or `whenFile`, a file
 * name. The Policy then runs only where the nearest folder up to the repository root, from each file a
 * tool call touches, else from the session's folder, holds a marker of that stack, or that file, and
 * works in that folder; without either it runs everywhere and works in the repository root. `projectKind`
 * (a kind name or a list) beside or instead of them limits the Policy to a repository the project catalog
 * resolves to a project of one of those kinds; it requires both when combined with `stack` or `whenFile`.
 */
const SCOPE_FIELDS = {
  projectKind: Schema.Union([Schema.NonEmptyString, Schema.NonEmptyArray(Schema.NonEmptyString)])
    .annotate({
      description:
        'A kind of the project catalog, or a list of them; the Policy runs only in a repository the catalog resolves to a project of one of those kinds, and then works at the repository root. Combined with `stack` or `whenFile`, both must hold. Everywhere when absent.',
      examples: ['service', ['service', 'library']],
    })
    .pipe(Schema.optionalKey),
  stack: Schema.NonEmptyString.annotate({
    description: "A stack of the configuration's `stacks`; the Policy runs only where the nearest folder holds a marker of that stack. Everywhere when absent; give at most one of `stack` and `whenFile`.",
    examples: ['node'],
  }).pipe(Schema.optionalKey),
  whenFile: Schema.NonEmptyString.annotate({
    description: 'A file name; the Policy runs only where the nearest folder holds that file. Everywhere when absent; give at most one of `stack` and `whenFile`.',
    examples: ['package.json'],
  }).pipe(Schema.optionalKey),
};

/**
 * A configuration entry that builds a Policy with one of the
 * kit's constructors, as data a JSON configuration can hold too:
 *
 * - `use`: the constructor's name.
 * - `id`: the Policy's id, unique in the configuration; an entry of a configuration
 *   that `extend`s another one with the id of one of its Policies tightens that Policy.
 * - `failMode`, `timeoutMillis`: override the constructor's defaults.
 * - `options`: the constructor's options, which it decodes.
 * - `override`: how a person may loosen the Policy on purpose (`PolicyOverrideSchema`).
 * - `hint`, `ruleDoc`: the text of every refusal and question the
 *   entry gives: `hint` replaces the fix, `ruleDoc` names a document.
 * - `stack`, `whenFile` (at most one): {@link SCOPE_FIELDS}.
 */
export const PolicyEntrySchema = Schema.Struct({
  ...SCOPE_FIELDS,
  failMode: FailModeSchema.pipe(Schema.optionalKey),
  hint: Schema.NonEmptyString.annotate({
    description:
      "Text that replaces the fix of every refusal and question the entry gives, so that the refusal teaches your own procedure; the reason stays the kit's own. It may hold `{command}` (the Bash call's command line), `{path}` (the file an editing tool writes) and `{branch}` (the branch the working copy is on), and the placeholders its Policy documents. A Policy's own option (`hint`, `message`, `createHint`, `transitionHint`) wins for its case.",
    examples: ['Open a branch first: `git switch -c <type>/<issue>-<slug>`.'],
  }).pipe(Schema.optionalKey),
  id: PolicyIdSchema,
  options: Schema.Json.annotate({
    description: "The constructor's options, which it decodes.",
  }).pipe(Schema.optionalKey),
  override: PolicyOverrideSchema.annotate({
    description: 'How a person may loosen the Policy on purpose: an environment variable or a user-level allow file.',
  }).pipe(Schema.optionalKey),
  ruleDoc: Schema.NonEmptyString.annotate({
    description: 'A document every refusal and question of the entry names, such as the page that explains the rule.',
    examples: ['docs/branching.md'],
  }).pipe(Schema.optionalKey),
  timeoutMillis: Schema.Int.check(Schema.isGreaterThan(0))
    .annotate({
      description: "How many milliseconds the Policy may run before it counts as failed; the constructor's default when absent.",
      examples: [5000],
    })
    .pipe(Schema.optionalKey),
  use: PolicyConstructorNameSchema,
}).annotate({
  examples: [
    {
      failMode: 'closed',
      id: PolicyIdSchema.make('work-saved'),
      stack: 'node',
      timeoutMillis: 5000,
      use: PolicyConstructorNameSchema.make('work-saved'),
    },
  ],
});

/**
 * A configuration entry that names a constructor.
 */
export type PolicyEntry = typeof PolicyEntrySchema.Type;

/**
 * Whether a value is a Policy's `run`: any function, since a function's type cannot be checked when it runs.
 */
const isPolicyRun = (value: unknown): value is Policy<PolicyServices>['run'] => {
  return Predicate.isFunction(value);
};

/**
 * A Policy's timeout: a finite duration, since the hook entries `settings sync` writes give Claude Code a timeout of
 * whole seconds longer than the longest Policy of the event.
 */
const FiniteDurationSchema = Schema.Duration.check(
  Schema.makeFilter((duration) => {
    return Duration.isFinite(duration) || 'is not a finite duration';
  }),
);

/**
 * A Policy written in code and placed in a TypeScript configuration beside the entries that name constructors. Its
 * `run` may read the kit's `PolicyRoot` and `ProjectResolver`, and it takes `stack` or `whenFile` as an entry does.
 */
export const CustomPolicySchema = Schema.Struct({
  ...SCOPE_FIELDS,
  agentTypes: Schema.String.annotate({
    examples: ['code-reviewer'],
  })
    .pipe(Schema.Array)
    .annotate({
      description: "The agent types the Policy runs for (the payload's `agent_type`, which only subagents have); every agent and the main session when absent.",
    })
    .pipe(Schema.optionalKey),
  events: Schema.Array(HookEventSchema).annotate({
    description: 'The Claude Code events the Policy runs for.',
  }),
  failMode: FailModeSchema,
  id: PolicyIdSchema,
  override: PolicyOverrideSchema.annotate({
    description: 'How a person may loosen the Policy on purpose: an environment variable or a user-level allow file.',
  }).pipe(Schema.optionalKey),
  run: Schema.declare(isPolicyRun, {
    title: 'a function from a hook call to an Effect of a Decision',
  }).annotateKey({
    description: 'The function that decides one hook call: it takes the call and returns an Effect of a Decision.',
  }),
  timeout: FiniteDurationSchema.annotateKey({
    description: 'How long the Policy may run before it counts as failed, a finite Duration.',
  }),
  tools: Schema.String.annotate({
    examples: ['Bash'],
  })
    .pipe(Schema.Array)
    .annotate({
      description: 'The tools the Policy runs for on `PreToolUse`, `PostToolUse` and `PostToolUseFailure`, each an exact name or a name with `*` for any run of characters, such as `mcp__tracker__*` or `mcp__*__createIssue`; every tool when absent.',
    })
    .pipe(Schema.optionalKey),
});

/**
 * One configuration entry: a constructor's entry or a Policy written in code.
 */
export const ConfigEntrySchema = Schema.Union([PolicyEntrySchema, CustomPolicySchema]);

/**
 * One configuration entry.
 */
export type ConfigEntry = typeof ConfigEntrySchema.Type;

/**
 * An adapter the configuration names, an executable that speaks the kit's protocol (`<executable> <operation>`):
 *
 * - `executable`: its path, relative to the configuration's folder when
 *   it starts with `.`, else a program on `PATH` or an absolute path.
 * - `timeoutMillis`: how long one call may take; 10 seconds when absent.
 */
export const ExternalAdapterEntrySchema = Schema.Struct({
  executable: Schema.NonEmptyString.annotate({
    description: "The adapter's path, relative to the configuration's folder when it starts with `.`, else a program on `PATH` or an absolute path.",
    examples: ['./adapters/linear.mjs'],
  }),
  timeoutMillis: Schema.Int.check(Schema.isGreaterThan(0))
    .annotate({
      description: 'How many milliseconds one call may take; 10 seconds when absent.',
      examples: [10_000],
    })
    .pipe(Schema.optionalKey),
});

/**
 * An adapter the configuration names, an executable of the protocol.
 */
export type ExternalAdapterEntry = typeof ExternalAdapterEntrySchema.Type;

/**
 * The kit's own adapters, which run in process: `github` (the
 * forge or the GitHub Issues tracker) and `jira` (the tracker).
 */
export const BuiltInAdapterNameSchema = Schema.Literals(['github', 'jira']);

/**
 * The name of one of the kit's own adapters.
 */
export type BuiltInAdapterName = typeof BuiltInAdapterNameSchema.Type;

/**
 * One of the kit's own adapters chosen for a contract (`forge` or `tracker`): `use` names it and `options` configure
 * it, decoded by the adapter when the configuration loads (`github` takes `repository`, `timeoutMillis`, and
 * `finishMarker` as the forge or `statuses` and `mcpWriteTools` as the tracker; `jira` takes `JiraConfigSchema`).
 */
export const BuiltInAdapterEntrySchema = Schema.Struct({
  options: Schema.Json.annotate({
    description: 'The adapter\'s options, decoded by the adapter when the configuration loads, such as `{ "repository": "acme/shop" }` for `github`.',
  }),
  use: BuiltInAdapterNameSchema.annotate({
    description: "The kit's own adapter to run in process: `github` (the forge or the GitHub Issues tracker) or `jira` (the tracker).",
  }),
});

/**
 * One of the kit's own adapters as the configuration names it.
 */
export type BuiltInAdapterEntry = typeof BuiltInAdapterEntrySchema.Type;

/**
 * An adapter as the configuration names it: an executable of the
 * protocol, or, for `forge` and `tracker`, one of the kit's own.
 */
export const AdapterEntrySchema = Schema.Union([ExternalAdapterEntrySchema, BuiltInAdapterEntrySchema]);

/**
 * An adapter as the configuration names it.
 */
export type AdapterEntry = typeof AdapterEntrySchema.Type;

/**
 * What a `hookRuntime` looks like: an absolute path or one that starts with an environment variable (`$HOME/…`,
 * `${CLAUDE_PLUGIN_ROOT}/…`), without a quote, backtick, backslash, parenthesis, space or line break, so the entry's
 * double quotes hold it as one word that the shell expands but does not run.
 */
const HOOK_RUNTIME_PATTERN = /^(?:\/|\$\{?[A-Za-z_])[^\s"'`\\()]*$/u;

/**
 * A harness configuration, the default export of `harness.config.ts` or the content of `harness.config.json`:
 *
 * - `adapters`: the adapters by name, each an executable that answers `capabilities`, or, for the `forge` and the
 *   `tracker` the Policies read, one of the kit's own (`{ use: 'github' | 'jira', options }`); a configuration that
 *   extends another may add adapters but not change one of its.
 * - `gates`: the gates the working copy calls for (`derived`), added after a project's own or its kind's by
 *   `harness-kit gates resolve`; a configuration that sets it replaces the one of the configuration it extends.
 * - `extend`: the path of a central configuration, relative to this file, that this one tightens: its Policies all
 *   stay, an entry with the id of one of them may only tighten it, and the other entries add Policies.
 * - `hookBin`: the kit's bundled bin the hook entries `harness-kit settings sync` writes run, relative to the folder
 *   the settings belong to (the repository root, or the plugin's folder) or absolute, in place of the installed
 *   package's `dist/cli.mjs`; a configuration that sets it replaces the one of the configuration it extends.
 * - `hookRuntime`: the Node program the hook entries run (an absolute path, or one that starts with an environment
 *   variable the shell expands), `node` when absent; the entry tests that it exists and refuses when it does not; a
 *   configuration that sets it replaces the one of the configuration it extends.
 * - `permissions`: Claude Code permission rules (`deny`, `ask`) that
 *   `harness-kit settings sync` writes into the project's settings file beside the kit's
 *   own deny rules; a configuration that extends another adds rules and never drops one.
 * - `packageManager`: the project's package manager (`npm`, `pnpm` or `bun`) in place of the
 *   one the kit detects from the `packageManager` field of `package.json` and the lockfiles;
 *   a configuration that sets it replaces the one of the configuration it extends.
 * - `policies`: the entries, in the order their Decisions merge in.
 * - `projects`: where the projects come from and how a repository is named in them (`ProjectResolver`); a
 *   configuration that sets it replaces the one of the configuration it extends.
 * - `sandbox`: Claude Code's sandbox settings, written as they are into the project's settings file; a configuration
 *   that extends another may set it only where that one sets none.
 * - `stacks`: the stacks by name and the markers that detect them, in detection order, in place of the defaults; a
 *   configuration that sets them replaces those of the configuration it extends.
 * - `tracker`: what `harness-kit tracker` reads beside the tracker itself (`TrackerSettingsSchema`: `titleRule`,
 *   `dedupeWindowMinutes`); a configuration that sets it replaces the one of the configuration it extends.
 *
 * Any other key is an error, so a misspelt key does not pass unnoticed.
 */
export const HarnessConfigSchema = Schema.Struct({
  adapters: Schema.Record(Schema.String, AdapterEntrySchema)
    .annotate({
      description: "The adapters by name, such as `forge` or `tracker`, each an executable that answers `capabilities` or one of the kit's own (`{ use: 'github', options }`). A configuration that extends another may add adapters but not change one of its.",
      examples: [
        {
          tracker: {
            executable: './adapters/linear.mjs',
          },
        },
      ],
    })
    .pipe(Schema.optionalKey),
  extend: Schema.NonEmptyString.annotate({
    description: 'The path of a central configuration, relative to this file, that this one tightens: its Policies all stay, an entry with the id of one of them may only tighten it, and the other entries add Policies.',
    examples: ['./central/harness.config.json'],
  }).pipe(Schema.optionalKey),
  gates: GatesConfigSchema.annotate({
    description: 'The gates the working copy calls for, added by `harness-kit gates resolve`; replaces those of the configuration it extends.',
  }).pipe(Schema.optionalKey),
  hookBin: Schema.NonEmptyString.annotate({
    description: "The kit's bundled bin the hook entries `harness-kit settings sync` writes run, relative to the folder the settings belong to or absolute, in place of the installed package's `dist/cli.mjs`; replaces the one of the configuration it extends.",
    examples: ['./node_modules/@acme/harness/dist/cli.mjs'],
  }).pipe(Schema.optionalKey),
  hookRuntime: Schema.NonEmptyString.check(Schema.isPattern(HOOK_RUNTIME_PATTERN))
    .annotate({
      description:
        'The Node program every hook entry `harness-kit settings sync` writes runs, `node` when absent: an absolute path or one that starts with an environment variable, which the shell expands. Where it does not exist, the entry prints a note that names it and the call goes on; replaces the one of the configuration it extends.',
      examples: ['$HOME/.harness/node/bin/node', `\${CLAUDE_PLUGIN_ROOT}/node/bin/node`],
    })
    .pipe(Schema.optionalKey),
  packageManager: SupportedPackageManagerSchema.pipe(Schema.optionalKey),
  permissions: PermissionsConfigSchema.annotate({
    description:
      "Claude Code permission rules that `harness-kit settings sync` writes into `permissions.deny` and `permissions.ask` of the project's settings file, beside the kit's own deny rules. A configuration that extends another adds rules and never drops one.",
  }).pipe(Schema.optionalKey),
  policies: Schema.Array(ConfigEntrySchema).annotate({
    description: 'The Policy entries, in the order their Decisions merge in.',
  }),
  projects: ProjectsConfigSchema.annotate({
    description: 'Where the projects come from and how a repository is named in them; replaces the one of the configuration it extends.',
  }).pipe(Schema.optionalKey),
  sandbox: SandboxConfigSchema.annotate({
    description: "Claude Code's sandbox settings, written as they are into `sandbox` of the project's settings file. A configuration that extends another may set it only where that one sets none.",
  }).pipe(Schema.optionalKey),
  stacks: StacksSchema.annotate({
    description: 'The stacks by name and the markers that detect them, in detection order, in place of the defaults; replaces those of the configuration it extends.',
  }).pipe(Schema.optionalKey),
  tracker: TrackerSettingsSchema.annotate({
    description: 'What `harness-kit tracker` reads beside the tracker itself; replaces the one of the configuration it extends.',
  }).pipe(Schema.optionalKey),
});

/**
 * A decoded harness configuration.
 */
export type HarnessConfig = typeof HarnessConfigSchema.Type;

/**
 * A harness configuration as it is written.
 */
export type HarnessConfigInput = typeof HarnessConfigSchema.Encoded;

/**
 * Whether a configuration entry names a constructor rather than being a Policy written in code.
 */
export const isPolicyEntry = Schema.is(PolicyEntrySchema);

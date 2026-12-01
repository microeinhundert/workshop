import { Schema } from 'effect';

import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * A list of a command table: its items written in the configuration, or `{ file }`, a list file (one item per line, `#`
 * starts a comment) whose path is relative to the Policy's root, absolute, or in the home folder (`~/`).
 */
export const CommandListSchema = Schema.Union([
  Schema.Array(Schema.NonEmptyString),
  Schema.Struct({
    file: Schema.NonEmptyString,
  }),
]);

/**
 * A list of a command table.
 */
export type CommandList = typeof CommandListSchema.Type;

/**
 * A list file, whose path is relative to the Policy's root, absolute, or in the home folder (`~/`).
 */
export type CommandListFile = Extract<
  CommandList,
  {
    readonly file: string;
  }
>;

/**
 * The production patterns of a command table: regular expressions written in the configuration, each checked to
 * compile when the configuration loads, or `{ file }`, a list file whose lines are checked when it is read.
 */
export const ProductionListSchema = Schema.Union([
  Schema.Array(RegExpTextSchema),
  Schema.Struct({
    file: Schema.NonEmptyString,
  }),
]);

/**
 * The production patterns of a command table.
 */
export type ProductionList = typeof ProductionListSchema.Type;

/**
 * Where a tool's context (the cluster it talks to) comes from:
 *
 * - `flag`: the option that names it on the command line (`--context`, also as `--context=<name>`), read anywhere in it.
 * - `command`: without the flag, the command that prints it (`kubectl config current-context`), run once per command
 *   line; a failed or empty answer leaves it unknown.
 * - `passFlags`: options of the screened command copied into that command, after its program (`--kubeconfig`).
 * - `unknown`: the context an unknown one counts as, matched against the production patterns; without it an unknown
 *   context counts as production.
 */
export const CommandContextSchema = Schema.Struct({
  command: Schema.String.pipe(Schema.NonEmptyArray, Schema.optionalKey),
  flag: Schema.optionalKey(Schema.NonEmptyString),
  passFlags: Schema.NonEmptyString.pipe(Schema.Array, Schema.optionalKey),
  unknown: Schema.optionalKey(Schema.NonEmptyString),
});

/**
 * Where a tool's context comes from.
 */
export type CommandContext = typeof CommandContextSchema.Type;

/**
 * A word refused wherever it stands, before every list, context and override: with `anywhere`, in any word of any
 * command the line runs (`echo "argocd app list"` holds `argocd`), except where it starts or ends a path or a longer
 * name (`argocd/apps`, `argocd-apps`, `docs/argocd`); without it, as any argument of the tool's own commands
 * (`kubectl -n web apply`).
 */
export const DenyTokenSchema = Schema.Struct({
  anywhere: Schema.optionalKey(Schema.Boolean),
  token: Schema.NonEmptyString,
});

/**
 * A word refused wherever it stands.
 */
export type DenyToken = typeof DenyTokenSchema.Type;

/**
 * When a command of the tool is exempt from the table: `outsideRepository`, when it surely runs in another git
 * repository than the session's (a worktree of the same repository is the same one), through a chain of plain `cd`s
 * joined by `;` or `&&` before it, or through one of its `folderFlags` (`--prefix <folder>`). A command whose folder is
 * in doubt is not exempt.
 */
export const CommandExemptionSchema = Schema.Struct({
  outsideRepository: Schema.Struct({
    folderFlags: Schema.NonEmptyString.pipe(Schema.Array, Schema.optionalKey),
  }),
});

/**
 * When a command of the tool is exempt from the table.
 */
export type CommandExemption = typeof CommandExemptionSchema.Type;

/**
 * What a command on no list gets: `allow`, `ask` (the user confirms it) or `deny`.
 */
export const CommandDefaultSchema = Schema.Literals(['allow', 'ask', 'deny']);

/**
 * What a command on no list gets.
 */
export type CommandDefault = typeof CommandDefaultSchema.Type;

/**
 * The fields of a command table, the rules one Policy applies to the commands of one tool, or of every program:
 *
 * - `tool`: the program the table is about (`kubectl`), matched by the last segment of the command's first word; without
 *   it the table is about every command, and its items start with the program (`git status`), as an allow-list for an
 *   agent type is written.
 * - `aliases`: other names of the tool (`k`). `launchers`: word sequences that run the tool (`bundle exec`, `python`).
 * - `globalValueFlags`: the options that take the next word as their value (`-n`; the context flag always does); every other word that
 *   starts with `-` is an option on its own. The words that are left are the command's words.
 * - `subcommandAliases`: a first word that stands for others (`kl` for `k8s logs`). `subcommandPrefix`: words a command
 *   of the tool must start with to be screened (`k8s`); a command without them is not the table's, and they are not
 *   part of its words.
 * - `context`, `production`: where the context comes from, and the patterns that make it a production context.
 * - `local`, `deny`, `allow`: the lists, each item matched as a prefix of the command's words (`rollout status`).
 * - `default`: what a command on no list gets (`allow` when absent).
 * - `denyBare`: refuses the tool run without words (a bare `yarn`, which installs), with the deny list.
 * - `denyAssignments`: refuses a line that sets a variable for what it runs (`PATH=… npm …`, `env NAME=…`, `env -i`,
 *   `export`, `unset`, an assignment on its own or in a script `sh -c` runs), before every list, so an allow-listed
 *   command never runs another program or loads other code through its environment.
 * - `denyWrites`: refuses a line that writes a file (a redirection, `tee`, an in-place edit, a copy, a move or a
 *   removal, read as self-protection reads them; `/dev/null` aside), before every list, as an agent that may only read
 *   needs.
 * - `alwaysDenyTokens`, `denyArgs`: words refused before anything else; `denyArgs` are patterns an argument must match
 *   whole (`db:drop`).
 * - `exemptWhen`: when a command of the tool is exempt.
 * - `message`: the fix the agent reads with a refusal, in place of the table's own.
 * - `agentTypes`: the agent types the Policy runs for (`verifier`); every agent and the main session when absent.
 */
const COMMAND_TABLE_FIELDS = {
  agentTypes: Schema.NonEmptyString.pipe(Schema.Array)
    .annotate({
      description: 'The agent types the Policy runs for, such as `verifier`; every agent and the main session when absent.',
    })
    .pipe(Schema.optionalKey),
  aliases: Schema.NonEmptyString.pipe(Schema.Array)
    .annotate({
      description: 'Other names of the tool, such as `k`.',
    })
    .pipe(Schema.optionalKey),
  allow: Schema.optionalKey(
    CommandListSchema.annotate({
      description: "The commands allowed, each a prefix of the command's words (`rollout status`, `*` for every command), inline or `{ file }` with one item per line.",
    }),
  ),
  alwaysDenyTokens: DenyTokenSchema.pipe(Schema.Array)
    .annotate({
      description: "Words refused before anything else, among the tool's arguments or, with `anywhere`, in any word of any command.",
    })
    .pipe(Schema.optionalKey),
  context: Schema.optionalKey(
    CommandContextSchema.annotate({
      description: 'Where the context comes from: a flag (`context.flag`) or a command (`context.command`).',
    }),
  ),
  default: Schema.optionalKey(
    CommandDefaultSchema.annotate({
      description: 'What a command on no list gets: `allow` (the default), `ask` or `deny`.',
    }),
  ),
  deny: Schema.optionalKey(
    CommandListSchema.annotate({
      description: 'The commands refused, as `allow` writes them.',
    }),
  ),
  denyArgs: RegExpTextSchema.pipe(Schema.Array)
    .annotate({
      description: 'Patterns an argument must match whole to be refused before anything else, such as `db:drop`.',
    })
    .pipe(Schema.optionalKey),
  denyAssignments: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: 'Refuses a line that sets a variable for what it runs (`PATH=… npm …`, `env NAME=…`, `env -i`, `export`), so no allowed command runs another program through `PATH` or `NODE_OPTIONS`.',
    }),
  ),
  denyBare: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: 'Refuses the tool run without words (a bare `yarn`, which installs), with the deny list.',
    }),
  ),
  denyWrites: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: 'Refuses a line that writes a file (a redirection, `tee`, an in-place edit, a copy, a move or a removal), `/dev/null` aside.',
    }),
  ),
  exemptWhen: Schema.optionalKey(
    CommandExemptionSchema.annotate({
      description: 'When a refused command is let through: `outsideRepository`, when it surely runs in another repository.',
    }),
  ),
  globalValueFlags: Schema.NonEmptyString.pipe(Schema.Array)
    .annotate({
      description: 'The options that take the next word as their value, such as `-n`; every other word that starts with `-` is an option on its own.',
    })
    .pipe(Schema.optionalKey),
  launchers: Schema.NonEmptyString.pipe(Schema.Array)
    .annotate({
      description: 'Word sequences that run the tool, such as `bundle exec`.',
    })
    .pipe(Schema.optionalKey),
  local: Schema.optionalKey(
    CommandListSchema.annotate({
      description: 'Commands allowed without the context being looked up, as `allow` writes them.',
    }),
  ),
  message: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: "The fix the agent reads with every refusal, in place of the table's own.",
    }),
  ),
  production: Schema.optionalKey(
    ProductionListSchema.annotate({
      description: 'Patterns of production contexts, in which everything is refused.',
    }),
  ),
  subcommandAliases: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.NonEmptyString).annotate({
      description: 'A first word that stands for others, such as `kl` for `k8s logs`.',
    }),
  ),
  subcommandPrefix: Schema.NonEmptyString.pipe(Schema.Array)
    .annotate({
      description: 'Words a command of the tool must start with to be screened, such as `k8s`; they are not part of its words.',
    })
    .pipe(Schema.optionalKey),
  tool: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: 'The program the table screens, by the last part of its path, such as `kubectl`; without it the table screens every command.',
    }),
  ),
};

/**
 * A command table.
 */
export const CommandTableSchema = Schema.Struct(COMMAND_TABLE_FIELDS);

/**
 * A command table.
 */
export type CommandTable = typeof CommandTableSchema.Type;

/**
 * The package managers the kit knows the commands of.
 */
export const PackageManagerNameSchema = Schema.Literals(['bun', 'npm', 'pnpm', 'yarn']);

/**
 * A package manager the kit knows the commands of.
 */
export type PackageManagerName = typeof PackageManagerNameSchema.Type;

/**
 * The names of the kit's presets: the single tables of `COMMAND_PRESETS`, and `package-manager`, the tables of every
 * package manager but the repository's own.
 */
export const CommandPresetNameSchema = Schema.Literals(['argocd', 'bun', 'django-db', 'helm', 'kubectl', 'npm', 'package-manager', 'pnpm', 'prisma-db', 'rails-db', 'yarn']);

/**
 * The name of a preset table.
 */
export type CommandPresetName = typeof CommandPresetNameSchema.Type;

/**
 * The options of the command Policy: a command table, or `preset`, a preset of the kit, whose fields the ones written
 * beside it replace (`{ "preset": "kubectl", "production": ["^prod-"] }`). The preset `package-manager` refuses the
 * commands of every package manager but the repository's own: `packageManager` names it (`{ "preset":
 * "package-manager", "packageManager": "yarn" }` refuses those of npm, pnpm and bun), or the kit detects it.
 */
export const CommandPolicyOptionsSchema = Schema.Struct({
  ...COMMAND_TABLE_FIELDS,
  packageManager: Schema.optionalKey(
    PackageManagerNameSchema.annotate({
      description: "With the preset `package-manager`, the repository's own package manager, whose commands are not refused; detected when absent.",
    }),
  ),
  preset: Schema.optionalKey(
    CommandPresetNameSchema.annotate({
      description: 'A command table of the kit, whose fields the ones written beside it replace, such as `kubectl` or `package-manager`.',
    }),
  ),
});

/**
 * The options of the command Policy.
 */
export type CommandPolicyOptions = typeof CommandPolicyOptionsSchema.Type;

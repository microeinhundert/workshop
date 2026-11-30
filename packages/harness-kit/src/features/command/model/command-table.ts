import { Predicate, Result, Schema } from 'effect';

/**
 * A regular expression as a configuration writes it, checked to compile (with the `u` flag).
 */
export const CommandPatternSchema = Schema.NonEmptyString.check(
  Schema.makeFilter(
    (pattern: string) => {
      return Result.isSuccess(
        Result.try(() => {
          return new RegExp(pattern, 'u');
        }),
      );
    },
    {
      expected: 'a regular expression',
    },
  ),
);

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
  Schema.Array(CommandPatternSchema),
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
  agentTypes: Schema.NonEmptyString.pipe(Schema.Array, Schema.optionalKey),
  aliases: Schema.NonEmptyString.pipe(Schema.Array, Schema.optionalKey),
  allow: Schema.optionalKey(CommandListSchema),
  alwaysDenyTokens: DenyTokenSchema.pipe(Schema.Array, Schema.optionalKey),
  context: Schema.optionalKey(CommandContextSchema),
  default: Schema.optionalKey(CommandDefaultSchema),
  deny: Schema.optionalKey(CommandListSchema),
  denyArgs: CommandPatternSchema.pipe(Schema.Array, Schema.optionalKey),
  denyAssignments: Schema.optionalKey(Schema.Boolean),
  denyBare: Schema.optionalKey(Schema.Boolean),
  denyWrites: Schema.optionalKey(Schema.Boolean),
  exemptWhen: Schema.optionalKey(CommandExemptionSchema),
  globalValueFlags: Schema.NonEmptyString.pipe(Schema.Array, Schema.optionalKey),
  launchers: Schema.NonEmptyString.pipe(Schema.Array, Schema.optionalKey),
  local: Schema.optionalKey(CommandListSchema),
  message: Schema.optionalKey(Schema.NonEmptyString),
  production: Schema.optionalKey(ProductionListSchema),
  subcommandAliases: Schema.optionalKey(Schema.Record(Schema.String, Schema.NonEmptyString)),
  subcommandPrefix: Schema.NonEmptyString.pipe(Schema.Array, Schema.optionalKey),
  tool: Schema.optionalKey(Schema.NonEmptyString),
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
 * beside it replace (`{ "preset": "kubectl", "production": ["^prod-"] }`). The preset `package-manager` takes
 * `packageManager`, the repository's own manager: `{ "preset": "package-manager", "packageManager": "pnpm" }` refuses
 * the install commands of npm, yarn and bun.
 */
export const CommandPolicyOptionsSchema = Schema.Struct({
  ...COMMAND_TABLE_FIELDS,
  packageManager: Schema.optionalKey(PackageManagerNameSchema),
  preset: Schema.optionalKey(CommandPresetNameSchema),
}).check(
  Schema.makeFilter(
    (options) => {
      return options.preset !== 'package-manager' || Predicate.isNotUndefined(options.packageManager);
    },
    {
      expected: "the preset package-manager with the repository's packageManager",
    },
  ),
);

/**
 * The options of the command Policy.
 */
export type CommandPolicyOptions = typeof CommandPolicyOptionsSchema.Type;

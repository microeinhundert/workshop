// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Schema } from 'effect';

import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * A list of a command table: its items written in the configuration, or `{ file }`, a list file (one item per line, `#`
 * starts a comment) whose path is relative to the configuration file that names it when it starts with `./` or `../`,
 * else to the Policy's root, absolute, or in the home folder (`~/`).
 */
export const CommandListSchema = Schema.Union([
  Schema.Array(
    Schema.NonEmptyString.annotate({
      examples: ['rollout status'],
    }),
  ),
  Schema.Struct({
    file: Schema.NonEmptyString.annotate({
      description: "The path of a list file with one item per line, relative to the configuration file that names it when it starts with `./` or `../`, else to the Policy's root, absolute, or in the home folder (`~/`).",
      examples: ['config/commands.txt'],
    }),
  }),
]);

/**
 * A list of a command table.
 */
export type CommandList = typeof CommandListSchema.Type;

/**
 * A list file, whose path is relative to the configuration file that names it when it starts with `./` or `../`, else
 * to the Policy's root, absolute, or in the home folder (`~/`).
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
  Schema.Array(
    RegExpTextSchema.annotate({
      examples: [RegExpTextSchema.make('prod')],
    }),
  ),
  Schema.Struct({
    file: Schema.NonEmptyString.annotate({
      description: "The path of a list file with one pattern per line, relative to the configuration file that names it when it starts with `./` or `../`, else to the Policy's root, absolute, or in the home folder (`~/`).",
      examples: ['config/production-contexts.txt'],
    }),
  }),
]);

/**
 * The production patterns of a command table.
 */
export type ProductionList = typeof ProductionListSchema.Type;

/**
 * Where a tool's context (the cluster it talks to) comes from:
 *
 * - `flag`: the option that names it on the command line (`--context`, also as `--context=<name>`), read anywhere in
 *   it.
 * - `command`: without the flag, the command that prints it (`kubectl config current-context`), run once per command
 *   line; a failed or empty answer leaves it unknown.
 * - `passFlags`: options of the screened command copied into that command, after its program (`--kubeconfig`).
 * - `unknown`: the context an unknown one counts as, matched against the production patterns; without it an unknown
 *   context counts as production.
 */
export const CommandContextSchema = Schema.Struct({
  command: Schema.String.annotate({
    examples: ['kubectl'],
  })
    .pipe(Schema.NonEmptyArray)
    .annotate({
      description: 'The command that prints the context, its program and arguments, run once per command line when the flag is absent; a failed or empty answer leaves the context unknown.',
    })
    .pipe(Schema.optionalKey),
  flag: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: 'The option that names the context on the command line, such as `--context`, also as `--context=<name>`; it is read anywhere in the command.',
      examples: ['--context'],
    }),
  ),
  passFlags: Schema.NonEmptyString.annotate({
    examples: ['--kubeconfig'],
  })
    .pipe(Schema.Array)
    .annotate({
      description: 'Options of the screened command copied into the command that prints the context, after its program.',
    })
    .pipe(Schema.optionalKey),
  unknown: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: 'The context an unknown one counts as, matched against the production patterns; without it an unknown context counts as production.',
      examples: ['staging'],
    }),
  ),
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
  anywhere: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: "Whether the word is refused in any word of any command the line runs, not only among the tool's arguments.",
    }),
  ),
  token: Schema.NonEmptyString.annotate({
    description: 'The word that is refused wherever it stands.',
    examples: ['argocd'],
  }),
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
    folderFlags: Schema.NonEmptyString.annotate({
      examples: ['--prefix'],
    })
      .pipe(Schema.Array)
      .annotate({
        description: 'Options that name the folder a command runs in, such as `--prefix <folder>`.',
      })
      .pipe(Schema.optionalKey),
  }).annotate({
    description: "Exempts a command that surely runs in another git repository than the session's, through a chain of plain `cd`s joined by `;` or `&&` before it, or through one of the `folderFlags`; a command whose folder is in doubt is not exempt.",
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
 * - `tool`: the program the table is about (`kubectl`), matched by the last segment of the command's first word;
 *   without it the table is about every command, and its items start with the program (`git status`), as an allow-list
 *   for an agent type is written.
 * - `aliases`: other names of the tool (`k`). `launchers`: word sequences that run the tool (`bundle exec`, `python`).
 * - `globalValueFlags`: the options that take the next word as their value (`-n`; the context flag always does); every
 *   other word that starts with `-` is an option on its own. The words that are left are the command's words.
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
  agentTypes: Schema.NonEmptyString.annotate({
    examples: ['verifier'],
  })
    .pipe(Schema.Array)
    .annotate({
      description: 'The agent types the Policy runs for, such as `verifier`; every agent and the main session when absent.',
    })
    .pipe(Schema.optionalKey),
  aliases: Schema.NonEmptyString.annotate({
    examples: ['k'],
  })
    .pipe(Schema.Array)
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
  denyArgs: RegExpTextSchema.annotate({
    examples: [RegExpTextSchema.make('db:drop')],
  })
    .pipe(Schema.Array)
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
  globalValueFlags: Schema.NonEmptyString.annotate({
    examples: ['-n'],
  })
    .pipe(Schema.Array)
    .annotate({
      description: 'The options that take the next word as their value, such as `-n`; every other word that starts with `-` is an option on its own.',
    })
    .pipe(Schema.optionalKey),
  launchers: Schema.NonEmptyString.annotate({
    examples: ['bundle exec'],
  })
    .pipe(Schema.Array)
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
      examples: ['Ask the user to run it against production.'],
    }),
  ),
  production: Schema.optionalKey(
    ProductionListSchema.annotate({
      description: 'Patterns of production contexts, in which everything is refused.',
    }),
  ),
  subcommandAliases: Schema.optionalKey(
    Schema.Record(
      Schema.String,
      Schema.NonEmptyString.annotate({
        examples: ['k8s logs'],
      }),
    ).annotate({
      description: 'A first word that stands for others, such as `kl` for `k8s logs`.',
      examples: [
        {
          kl: 'k8s logs',
        },
      ],
    }),
  ),
  subcommandPrefix: Schema.NonEmptyString.annotate({
    examples: ['k8s'],
  })
    .pipe(Schema.Array)
    .annotate({
      description: 'Words a command of the tool must start with to be screened, such as `k8s`; they are not part of its words.',
    })
    .pipe(Schema.optionalKey),
  tool: Schema.optionalKey(
    Schema.NonEmptyString.annotate({
      description: 'The program the table screens, by the last part of its path, such as `kubectl`; without it the table screens every command.',
      examples: ['kubectl'],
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
 * The options of the command Policy: a command table, or a `preset` of the kit with fields beside it, as a
 * configuration writes them. Each option's meaning and default are on the option itself, its `description` annotation
 * and decoding default, which the reference (`optionsReference`) and the docs site's option tables render.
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

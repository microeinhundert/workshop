// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Match, Option, pipe, Result, Struct } from 'effect';

import type { CommandPolicyOptions, CommandPresetName, CommandTable, PackageManagerName } from '#src/features/command/model/command-table.ts';
import { RegExpTextSchema } from '#src/shared/model/regexp-text.ts';

/**
 * The patterns that make a context a production context in the cluster presets, unless an entry gives its own.
 */
const PRODUCTION_CONTEXTS = [RegExpTextSchema.make('prod')];

/**
 * The command that prints kubectl's current context, which the cluster presets look up without a context flag.
 */
const CURRENT_CONTEXT: readonly [string, ...string[]] = ['kubectl', 'config', 'current-context'];

/**
 * The fix a package-manager preset gives, unless an entry writes the repository's own.
 */
const OTHER_PACKAGE_MANAGER = 'This repository uses another package manager: run the command with the one it uses.';

/**
 * kubectl's options that take the next word as their value.
 */
const KUBECTL_VALUE_FLAGS = [
  '--as',
  '--as-group',
  '--cache-dir',
  '--certificate-authority',
  '--client-certificate',
  '--client-key',
  '--cluster',
  '--context',
  '--kubeconfig',
  '--profile',
  '--profile-output',
  '--request-timeout',
  '--server',
  '--tls-server-name',
  '--token',
  '--user',
  '--v',
  '--vmodule',
  '-c',
  '--config',
  '--container',
  '-f',
  '--filename',
  '-l',
  '--selector',
  '-n',
  '--namespace',
  '-o',
  '--output',
  '-s',
  '-v',
];

/**
 * kubectl read-only against a cluster: reads pass, writes, `exec` and context switches are refused, any other verb too
 * (an override file may allow one), every non-local verb in a production context, and `apply` wherever it stands.
 */
const KUBECTL: CommandTable = {
  aliases: ['k'],
  allow: ['api-resources', 'api-versions', 'auth can-i', 'cluster-info', 'describe', 'diff', 'events', 'explain', 'get', 'logs', 'rollout history', 'rollout status', 'top', 'wait'],
  alwaysDenyTokens: [
    {
      token: 'apply',
    },
  ],
  context: {
    command: CURRENT_CONTEXT,
    flag: '--context',
    passFlags: ['--kubeconfig'],
  },
  default: 'deny',
  deny: [
    'annotate',
    'apply',
    'attach',
    'autoscale',
    'certificate',
    'config delete-cluster',
    'config delete-context',
    'config delete-user',
    'config rename-context',
    'config set',
    'config set-cluster',
    'config set-context',
    'config set-credentials',
    'config unset',
    'config use-context',
    'cordon',
    'cp',
    'create',
    'debug',
    'delete',
    'drain',
    'edit',
    'exec',
    'expose',
    'label',
    'patch',
    'port-forward',
    'proxy',
    'replace',
    'rollout pause',
    'rollout restart',
    'rollout resume',
    'rollout undo',
    'run',
    'scale',
    'set',
    'taint',
    'uncordon',
  ],
  globalValueFlags: KUBECTL_VALUE_FLAGS,
  local: ['completion', 'config current-context', 'config get-clusters', 'config get-contexts', 'help', 'kustomize', 'options', 'version'],
  production: PRODUCTION_CONTEXTS,
  tool: 'kubectl',
};

/**
 * helm read-only against a cluster, in the context kubectl reads: releases are listed and shown, never installed,
 * upgraded, rolled back or removed.
 */
const HELM: CommandTable = {
  allow: ['get', 'history', 'list', 'ls', 'status'],
  context: {
    command: CURRENT_CONTEXT,
    flag: '--kube-context',
    passFlags: ['--kubeconfig'],
  },
  default: 'deny',
  deny: ['delete', 'install', 'plugin install', 'push', 'repo add', 'repo remove', 'rollback', 'uninstall', 'upgrade'],
  globalValueFlags: ['--kube-context', '--kubeconfig', '-n', '--namespace', '-o', '--output', '-f', '--values', '--set', '--set-string', '--version', '--registry-config', '--repository-cache', '--repository-config'],
  local: ['completion', 'dependency list', 'env', 'help', 'lint', 'repo list', 'search', 'show', 'template', 'version'],
  production: PRODUCTION_CONTEXTS,
  tool: 'helm',
};

/**
 * No Argo CD command line: a deployment syncs from the repository, so `argocd` is refused wherever it runs, while a
 * path or a name that holds the word (`argocd/apps`, `argocd-apps`) passes.
 */
const ARGOCD: CommandTable = {
  alwaysDenyTokens: [
    {
      anywhere: true,
      token: 'argocd',
    },
  ],
  default: 'deny',
  message: 'Change the manifests in the repository and let the deployment sync them; ask the developer for anything else.',
  tool: 'argocd',
};

/**
 * Rails and rake tasks that drop or reload a database, at any position in a task list.
 */
const RAILS_DB: CommandTable = {
  aliases: ['rake'],
  denyArgs: [RegExpTextSchema.make('db:(?:drop|reset|purge|migrate:reset|schema:load|structure:load|setup)(?::all)?')],
  launchers: ['bundle exec'],
  message: 'It drops or reloads a database, and an agent never destroys local data: use a migration or a targeted fixture reload, or ask the developer to run it by hand.',
  tool: 'rails',
};

/**
 * Prisma commands that reset a database or accept losing its data.
 */
const PRISMA_DB: CommandTable = {
  deny: ['migrate reset'],
  denyArgs: [RegExpTextSchema.make('--force-reset'), RegExpTextSchema.make('--accept-data-loss')],
  launchers: ['bun x', 'bunx', 'npm exec', 'npx', 'pnpm dlx', 'pnpm exec', 'pnpm', 'yarn'],
  message: 'It drops a database or loses its data, and an agent never destroys local data: write a migration, or ask the developer to run it by hand.',
  tool: 'prisma',
};

/**
 * Django management commands that empty or drop a database.
 */
const DJANGO_DB: CommandTable = {
  aliases: ['django-admin'],
  deny: ['flush', 'reset_db', 'reset_schema', 'sqlflush'],
  launchers: ['python', 'python3', 'uv run', 'poetry run'],
  message: 'It empties or drops a database, and an agent never destroys local data: write a migration, or ask the developer to run it by hand.',
  tool: 'manage.py',
};

/**
 * What sets one package manager's table apart: its name, its install commands, whether the manager on its own installs
 * (`yarn`), its options that take a value, and the options that move it to another folder.
 */
interface PackageManagerCommands {
  readonly deny: readonly string[];
  readonly denyBare: boolean;
  readonly folderFlags: readonly string[];
  readonly globalValueFlags: readonly string[];
  readonly tool: PackageManagerName;
}

/**
 * A package manager's commands that change what is installed, refused in this repository and exempt in another one.
 */
const packageManager = ({ deny, denyBare, folderFlags, globalValueFlags, tool }: PackageManagerCommands): CommandTable => {
  return {
    deny,
    denyBare,
    exemptWhen: {
      outsideRepository: {
        folderFlags,
      },
    },
    globalValueFlags,
    message: OTHER_PACKAGE_MANAGER,
    tool,
  };
};

/**
 * The table of each package manager: its commands that change what is installed, refused in this repository.
 */
export const PACKAGE_MANAGER_TABLES = LookupTable.make<PackageManagerName, CommandTable>({
  bun: packageManager({
    deny: ['a', 'add', 'i', 'install', 'link', 'remove', 'rm', 'unlink', 'update'],
    denyBare: false,
    folderFlags: ['--cwd'],
    globalValueFlags: ['--cwd', '-c', '--config', '--registry'],
    tool: 'bun',
  }),
  npm: packageManager({
    deny: ['add', 'ci', 'clean-install', 'ddp', 'dedupe', 'i', 'in', 'ins', 'install', 'install-clean', 'isntall', 'link', 'ln', 'prune', 'r', 'remove', 'rm', 'un', 'uninstall', 'unlink', 'up', 'update', 'upgrade'],
    denyBare: false,
    folderFlags: ['--prefix'],
    globalValueFlags: ['-w', '-C', '--workspace', '--filter', '--dir', '--prefix', '--registry', '--cache', '--userconfig', '--globalconfig'],
    tool: 'npm',
  }),
  pnpm: packageManager({
    deny: ['add', 'dedupe', 'fetch', 'i', 'import', 'install', 'link', 'ln', 'prune', 'remove', 'rm', 'un', 'uninstall', 'unlink', 'up', 'update', 'upgrade'],
    denyBare: false,
    folderFlags: ['-C', '--dir'],
    globalValueFlags: ['-C', '--dir', '-F', '--filter', '--registry', '--store-dir'],
    tool: 'pnpm',
  }),
  yarn: packageManager({
    deny: ['add', 'dedupe', 'import', 'install', 'link', 'remove', 'unlink', 'up', 'upgrade', 'upgrade-interactive'],
    denyBare: true,
    folderFlags: ['--cwd'],
    globalValueFlags: ['--cwd', '--registry', '--cache-folder', '--modules-folder'],
    tool: 'yarn',
  }),
});

/**
 * The package-manager enforcement for a repository that uses the given manager: the tables of every other manager, each
 * telling the agent which one to use. The entry names the manager, or the command Policy detects the project's own
 * (`projectPackageManager`) and passes it in.
 */
export const packageManagerTables = (allowed: PackageManagerName) => {
  const message = `This repository uses ${allowed}: run the command with ${allowed} instead.`;

  return pipe(
    PACKAGE_MANAGER_TABLES.toEntries(),
    Array.filterMap(([name, table]) => {
      if (name === allowed) {
        return Result.failVoid;
      }

      return Result.succeed(
        Struct.assign(table, {
          message,
        }),
      );
    }),
  );
};

/**
 * The kit's single-table presets by name: the cluster command lines, the destructive database tasks, and each package
 * manager on its own.
 */
export const COMMAND_PRESETS = LookupTable.make<Exclude<CommandPresetName, 'package-manager'>, CommandTable>({
  ...PACKAGE_MANAGER_TABLES.entries,
  argocd: ARGOCD,
  'django-db': DJANGO_DB,
  helm: HELM,
  kubectl: KUBECTL,
  'prisma-db': PRISMA_DB,
  'rails-db': RAILS_DB,
});

/**
 * The tables a preset gives: `package-manager` those of every manager but the repository's own (none without it), any
 * other preset its table.
 */
const presetTables = (preset: CommandPresetName, allowed: Option.Option<PackageManagerName>): readonly CommandTable[] => {
  return Match.value(preset).pipe(
    Match.when('package-manager', () => {
      return Option.match(allowed, {
        onNone: Array.empty<CommandTable>,
        onSome: packageManagerTables,
      });
    }),
    Match.when(COMMAND_PRESETS.isKey, (name) => {
      return [COMMAND_PRESETS.get(name)];
    }),
    Match.exhaustive,
  );
};

/**
 * The tables the command Policy's options give, each field written beside a preset in place of the preset's: the
 * preset `package-manager` gives the tables of every manager but `packageManager`, any other preset its table, and
 * options without a preset the table they write.
 */
export const optionsTables = (options: CommandPolicyOptions): readonly CommandTable[] => {
  const { packageManager: allowed, preset, ...fields } = options;

  const bases = Option.match(Option.fromUndefinedOr(preset), {
    onNone: (): readonly CommandTable[] => {
      return [{}];
    },
    onSome: (name) => {
      return presetTables(name, Option.fromUndefinedOr(allowed));
    },
  });

  return Array.map(bases, (base): CommandTable => {
    return Struct.assign(base, fields);
  });
};

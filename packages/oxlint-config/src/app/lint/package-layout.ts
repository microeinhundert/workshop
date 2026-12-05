import { existsSync, readdirSync } from 'node:fs';
import { basename, join, relative, sep } from 'node:path';

import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { mirroredSources } from '../../shared/lib/mirrored-sources.ts';
import { packageRoot } from '../../shared/lib/package-root.ts';

/**
 * The folders of a package that hold TypeScript modules: its source (test support included), its tests, the commands
 * its `package.json` scripts run and the modules its configuration files import.
 */
const CODE_FOLDERS: readonly string[] = ['scripts', 'src', 'tests', 'tooling'];

/**
 * The TypeScript module extensions Oxlint lints.
 */
const TYPESCRIPT_FILE = /\.[cm]?tsx?$/u;

/**
 * The ending of a configuration file at the package root.
 */
const CONFIG_SUFFIX = '.config.ts';

/**
 * The layers directly below `src/`, lowest first: what no single slice owns, the domain slices, the pages placed by
 * their route and the composition root with its adapters.
 */
export const LAYERS: readonly string[] = ['shared', 'features', 'pages', 'app'];

/**
 * The segments, the only folders directly below `shared/` and a slice.
 */
export const SEGMENTS: readonly string[] = ['model', 'lib', 'api', 'ui', 'client'];

/**
 * The adapters, the only folders directly below `app/`.
 */
export const ADAPTERS: readonly string[] = ['cli', 'http', 'lint', 'mcp', 'rpc', 'ui', 'views', 'vite', 'lib'];

/**
 * A kebab-case name: lowercase words and digits joined by single hyphens. A file's dotted suffixes (`.test.ts`,
 * `.module.css.d.ts`) are not part of the name.
 */
const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

/**
 * The most path parts below a segment, an adapter, `scripts/` or `tooling/`: one folder and the module.
 */
const MAX_DEPTH = 2;

/**
 * A clause of the layout a module breaks: the message it is reported with and the data that message names.
 */
interface Violation {
  readonly data: {
    readonly allowed: string;
    readonly found: string;
    readonly name: string;
    readonly path: string;
  };
  readonly messageId: 'looseFile' | 'misfiled' | 'misplaced' | 'notKebabCase' | 'tooDeep' | 'unknownAdapter' | 'unknownSegment' | 'unmirrored' | 'wrongLayer';
}

/**
 * The folders directly below `app/` or below `shared/` and a slice: the names they allow and the message that reports
 * any other name.
 */
interface FolderClause {
  readonly allowed: readonly string[];
  readonly messageId: 'unknownAdapter' | 'unknownSegment';
}

/**
 * The adapters of `app/`.
 */
const ADAPTER_CLAUSE: FolderClause = {
  allowed: ADAPTERS,
  messageId: 'unknownAdapter',
};

/**
 * The segments of `shared/` and of a slice.
 */
const SEGMENT_CLAUSE: FolderClause = {
  allowed: SEGMENTS,
  messageId: 'unknownSegment',
};

/**
 * A violation with the data its message names; what a message does not name is empty.
 */
const violated = (messageId: Violation['messageId'], data: Partial<Violation['data']>): Option.Option<Violation> => {
  return Option.some({
    data: {
      allowed: '',
      found: '',
      name: '',
      path: '',
      ...data,
    },
    messageId,
  });
};

/**
 * The first path part that is not kebab-case: a folder's name, or a file's name before its first dot.
 */
const unkebabbed = (parts: readonly string[]): Option.Option<string> => {
  return Array.findFirst(parts, (part) => {
    const stem = pipe(part, String.split('.'), Array.headNonEmpty);

    return !KEBAB_CASE.test(stem);
  });
};

/**
 * The violation of the depth clause: more than one folder between a segment, an adapter, `scripts/` or `tooling/` and
 * the module.
 */
const depthViolation = (below: readonly string[]): Option.Option<Violation> => {
  if (!Predicate.isTupleOfAtLeast(below, MAX_DEPTH + 1)) {
    return Option.none();
  }

  return violated('tooDeep', {
    path: Array.join(below, sep),
  });
};

/**
 * The violation of the folders from a segment or an adapter down: a module loose where only folders go, a folder the
 * clause does not allow, or a path nested too deep. `whole` is the path from the layer down, named by a loose module.
 */
const folderViolation = (clause: FolderClause, parts: readonly string[], whole: readonly string[]): Option.Option<Violation> => {
  const name = pipe(parts, Array.head, Option.getOrElse(Function.constant('')));

  if (!Predicate.isTupleOfAtLeast(parts, 2)) {
    return violated('looseFile', {
      allowed: Array.join(SEGMENTS, ', '),
      path: Array.join(whole, sep),
    });
  }

  if (!Array.contains(clause.allowed, name)) {
    return violated(clause.messageId, {
      allowed: Array.join(clause.allowed, ', '),
      name,
    });
  }

  return depthViolation(Array.drop(parts, 1));
};

/**
 * The violation of a path below `app/`: a module directly in `app/` is an entry point, anything deeper sits in an adapter.
 */
const appViolation = (below: readonly string[], parts: readonly string[]): Option.Option<Violation> => {
  if (!Predicate.isTupleOfAtLeast(below, 2)) {
    return Option.none();
  }

  return folderViolation(ADAPTER_CLAUSE, below, parts);
};

/**
 * The violation of the layout below `src/`, checked clause by clause: the layer, then loose modules, the segment or
 * adapter, and the depth.
 */
const sourceViolation = (parts: readonly string[]): Option.Option<Violation> => {
  const [layer, ...below] = parts;

  return Match.value(layer).pipe(
    Match.when('pages', Function.constant(Option.none())),
    Match.when('app', () => {
      return appViolation(below, parts);
    }),
    Match.when('shared', () => {
      return folderViolation(SEGMENT_CLAUSE, below, parts);
    }),
    Match.when('features', () => {
      return folderViolation(SEGMENT_CLAUSE, Array.drop(below, 1), parts);
    }),
    Match.orElse(() => {
      return violated('wrongLayer', {
        allowed: Array.join(LAYERS, ', '),
        path: Array.join(parts, sep),
      });
    }),
  );
};

/**
 * The violation of the names along a path, once its structure holds.
 */
const nameViolation = (parts: readonly string[]): Option.Option<Violation> => {
  return Option.flatMap(unkebabbed(parts), (name) => {
    return violated('notKebabCase', {
      name,
    });
  });
};

/**
 * The structural violation of a path below a folder of the package, by the grammar of that folder.
 */
const structureViolation = (folder: string, rest: readonly string[]): Option.Option<Violation> => {
  return Match.value(folder).pipe(
    Match.when('src', () => {
      return sourceViolation(rest);
    }),
    Match.when('tests', Function.constant(Option.none())),
    Match.orElse(() => {
      return depthViolation(rest);
    }),
  );
};

/**
 * The violation of a file at the package root: only a configuration file may sit there.
 */
const rootViolation = (relativePath: string): Option.Option<Violation> => {
  if (pipe(relativePath, String.endsWith(CONFIG_SUFFIX))) {
    return Option.none();
  }

  return violated('misplaced', {
    path: relativePath,
  });
};

/**
 * The violation of a path relative to its package root, if any: its structure first, then its names. The structure of
 * `src/pages/` (placed by `house/page-placement`) and of `tests/` (checked by `mirrorViolation`) is left to those
 * checks, but their folder and module names are kebab-case like any other.
 */
const violation = (relativePath: string): Option.Option<Violation> => {
  const [folder, ...rest] = String.split(relativePath, sep);

  if (Array.isReadonlyArrayEmpty(rest)) {
    return rootViolation(relativePath);
  }

  if (!Array.contains(CODE_FOLDERS, folder)) {
    return violated('misplaced', {
      path: relativePath,
    });
  }

  const structural = structureViolation(folder, rest);

  return Option.orElse(structural, () => {
    return nameViolation(rest);
  });
};

/**
 * The folders of a package whose modules a test can mirror.
 */
const MIRRORED_FOLDERS: readonly string[] = ['scripts', 'src', 'tooling'];

/**
 * The paths, relative to the package, of the modules named `name.ts` in the folders a test mirrors.
 */
const modulesNamed = (root: string, name: string): readonly string[] => {
  return Array.flatMap(MIRRORED_FOLDERS, (folder) => {
    if (!existsSync(join(root, folder))) {
      return [];
    }

    const paths = readdirSync(join(root, folder), {
      encoding: 'utf8',
      recursive: true,
    });

    return Array.flatMap(paths, (path) => {
      if (basename(path) !== `${name}.ts`) {
        return [];
      }

      return [pipe(join(folder, path), String.split(sep), Array.join('/'))];
    });
  });
};

/**
 * The path a test file belongs at when its module exists elsewhere: the test's own file name, in the folder that mirrors
 * the module (`src/shared/lib/format.ts` is tested in `tests/shared/lib/`, `tooling/lint/plugin.ts` in
 * `tests/tooling/lint/`).
 */
const mirroredTestPaths = (root: string, relativePath: string): readonly string[] => {
  const testName = basename(relativePath);
  const moduleName = pipe(testName, String.split('.'), Array.headNonEmpty);

  return Array.map(modulesNamed(root, moduleName), (modulePath) => {
    const folder = pipe(modulePath, String.replace(/^src\//u, ''), String.split('/'), Array.dropRight(1), Array.join('/'));

    return Array.join(Array.filter(['tests', folder, testName], String.isNonEmpty), '/');
  });
};

/**
 * The violation of a test file with no source module at its mirrored path: none for a file that is no test file, or
 * whose mirrored module exists in the package.
 */
const mirrorViolation = (root: string, relativePath: string): Option.Option<Violation> => {
  const candidates = pipe(relativePath, String.split(sep), Array.join('/'), mirroredSources, Option.getOrElse(Array.empty<string>));

  const mirrored = Array.some(candidates, (candidate) => {
    return existsSync(join(root, candidate));
  });

  if (mirrored || !Array.isReadonlyArrayNonEmpty(candidates)) {
    return Option.none();
  }

  const belongsAt = mirroredTestPaths(root, relativePath);

  if (Array.isReadonlyArrayNonEmpty(belongsAt)) {
    return violated('misfiled', {
      allowed: Array.join(candidates, ', '),
      found: Array.join(belongsAt, ' or '),
      path: relativePath,
    });
  }

  return violated('unmirrored', {
    allowed: Array.join(candidates, ', '),
    path: relativePath,
  });
};

/**
 * Keeps every TypeScript module of a workspace package at a path of the one source layout (ADR 0007). Below `src/`:
 * `app/<module>.ts`, `app/<adapter>/[<folder>/]<module>.ts` (adapters: cli, http, lint, mcp, rpc, ui, views, vite,
 * lib), `pages/…` (placed by `house/page-placement`), `features/<slice>/<segment>/[<folder>/]<module>.ts` and
 * `shared/<segment>/[<folder>/]<module>.ts` (segments: model, lib, api, ui, client). `shared/` and a slice hold segments
 * only, nothing nests more than one folder below a segment or an adapter, and every folder and module name is
 * kebab-case (dotted suffixes such as `.test.ts` allowed). `scripts/` and `tooling/` allow one folder; `tests/` mirrors the
 * source: a `<module>[.<aspect>].test.ts` there needs its module at the mirrored path (`src/`, `tooling/` or `scripts/`),
 * and only `helpers/` files and the tests of non-module files in `tests/files/` have no source counterpart. At the package root only configuration files
 * (`*.config.ts`) may sit. A file outside any package (no `package.json` above it) is not checked.
 */
export const packageLayout = defineRule({
  create: (context) => {
    return {
      Program: (node) => {
        if (!TYPESCRIPT_FILE.test(context.filename)) {
          return;
        }

        const root = packageRoot(context.filename);

        const found = Option.flatMap(root, (directory) => {
          const relativePath = relative(directory, context.filename);

          return Option.orElse(violation(relativePath), () => {
            return mirrorViolation(directory, relativePath);
          });
        });

        if (Option.isNone(found)) {
          return;
        }

        context.report({
          data: found.value.data,
          messageId: found.value.messageId,
          node,
        });
      },
    };
  },
  meta: {
    docs: {
      description: 'Require every TypeScript module of a package to sit at a path of the one source layout: src/{app,pages,features,shared}, scripts/, tooling/, tests/ or a root *.config.ts.',
    },
    messages: {
      looseFile: '`src/{{path}}` sits loose in `shared/` or a slice. Put it in a segment folder: {{allowed}}.',
      misfiled: "`{{path}}` is in the wrong test folder: none of {{allowed}} exists, but a module of that name does, and its test belongs at {{found}}. Move the file there, mirroring the module's path.",
      misplaced: '`{{path}}` is outside the package layout. Keep source in `src/`, tests in `tests/`, commands in `scripts/` and modules that configuration files import in `tooling/`; only `*.config.ts` files sit at the package root.',
      notKebabCase: '`{{name}}` is not kebab-case. Name every folder and module with lowercase words joined by hyphens (dotted suffixes such as `.test.ts` are allowed).',
      tooDeep: '`{{path}}` nests too deep. Below a segment, an adapter, `scripts/` or `tooling/` a module sits directly or in exactly one folder.',
      unknownAdapter: '`{{name}}` is not an adapter of `app/`. Use one of: {{allowed}}, or put the module directly in `app/`.',
      unknownSegment: '`{{name}}` is not a segment. Use one of: {{allowed}}.',
      unmirrored:
        '`{{path}}` tests no module: none of {{allowed}} exists. Name a test file after the module it tests (`tests/<path>/<module>[.<aspect>].test.ts` tests `src/<path>/<module>.ts`; `tests/tooling/…` and `tests/scripts/…` test `tooling/…` and `scripts/…`, `tests/helpers/<module>.test.ts` tests the helper `tests/helpers/<module>.ts`). A test of files, configuration or any other subject that is no module (a stylesheet, a manifest, a document) goes in `tests/files/`; otherwise move or rename the file.',
      wrongLayer: '`src/{{path}}` is not in a layer of `src/`. Use one of: {{allowed}}, as `src/<layer>/…`.',
    },
    type: 'problem',
  },
});

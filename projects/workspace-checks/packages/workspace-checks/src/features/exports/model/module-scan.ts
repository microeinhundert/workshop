import { Array, Function, Option, pipe, Result, String } from 'effect';

/**
 * The name that stands for every export of a module: a namespace import, a dynamic import and `export * as` reach all
 * of them.
 */
export const ALL_NAMES = '*';

/**
 * A name a module takes from another one by an import.
 */
interface ImportedName {
  readonly name: string;
  readonly specifier: string;
}

/**
 * A name a module exports from another one: `export { imported as exported } from specifier`.
 */
interface ReExport {
  readonly exported: string;
  readonly imported: string;
  readonly specifier: string;
}

/**
 * What the check reads of one module: the names it declares and exports, the names it imports, the names it re-exports
 * and the modules it re-exports in full (`export * from`).
 */
export interface ModuleScan {
  readonly declared: readonly string[];
  readonly imports: readonly ImportedName[];
  readonly reExports: readonly ReExport[];
  readonly stars: readonly string[];
}

/**
 * The named groups of one match of a pattern.
 */
type Groups = { readonly [Key in string]: string | undefined };

/**
 * A declaration at the start of a line: `export const name`, `export function name`, `export type name`, …
 */
const DECLARATION = /^export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:const\s+enum|function\s*\*?|class|const|let|var|interface|type|enum|namespace)\s+(?<name>[A-Za-z_$][\w$]*)/gmu;

/**
 * `export default`.
 */
const DEFAULT_EXPORT = /^export\s+default\b/mu;

/**
 * `export { a, b as c } from 'specifier'` and `export type { … }`, the `from` part optional.
 */
const NAMED_EXPORT = /^export\s+(?:type\s+)?\{(?<list>[^}]*)\}(?:\s*from\s*['"](?<specifier>[^'"]+)['"])?/gmu;

/**
 * `export * from 'specifier'`, `export type * from 'specifier'` and `export * as name from 'specifier'`.
 */
const STAR_EXPORT = /^export\s+(?:type\s+)?\*\s*(?:as\s+(?<namespace>[A-Za-z_$][\w$]*)\s*)?from\s*['"](?<specifier>[^'"]+)['"]/gmu;

/**
 * `import … from 'specifier'` with its clause, `import type` included; a bare `import 'specifier'` imports no name.
 */
const IMPORT = /^import\s+(?:type\s+)?(?<clause>(?:[^;'"]|'[^'\n]*'|"[^"\n]*")*?)\s*from\s*['"](?<specifier>[^'"]+)['"]/gmu;

/**
 * `import('specifier')`, also of a template literal without substitutions.
 */
const DYNAMIC_IMPORT = /\bimport\(\s*['"`](?<specifier>[^'"`]+)['"`]\s*\)/gu;

/**
 * `export const { a, b: c } = …` and `export const [a, b] = …`: a destructured declaration at the start of a line.
 */
const DESTRUCTURED = /^export\s+(?:const|let|var)\s+(?:\{(?<object>[^}]*)\}|\[(?<array>[^\]]*)\])/gmu;

/**
 * The braces of an import clause.
 */
const BRACES = /\{(?<list>[^}]*)\}/u;

/**
 * The default binding of an import clause: an identifier first, followed by a comma or the end.
 */
const DEFAULT_BINDING = /^[A-Za-z_$][\w$]*\s*(?:,|$)/u;

/**
 * One member of a braced list: `name`, `type name`, `name as alias`, a name or an alias possibly a string.
 */
const MEMBER = /^(?:type\s+)?(?<name>[A-Za-z_$][\w$]*|'[^']+'|"[^"]+")(?:\s+as\s+(?<alias>[A-Za-z_$][\w$]*|'[^']+'|"[^"]+"))?$/u;

/**
 * A comment, a string literal (the group `string`), a template literal (the group `template` where it is one line
 * without substitutions, which keeps a specifier; its substitutions may hold strings, braces and a template of their
 * own, two levels deep) or a regex literal, whichever starts first: the parts of the text in
 * which an `import` or an `export` is no statement. A `/` starts a regex literal where the previous significant
 * character is no identifier character, `)`, `]` or quote, or a keyword such as `return` comes before it; its body
 * holds escapes and character classes, where a `/` ends nothing.
 */
const OPAQUE =
  /\/\/[^\n]*|\/\*[\s\S]*?\*\/|(?<string>'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*")|(?<template>`[^`\\$\n]*`)|`(?:\\.|\$\{(?:'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|\$\{[^{}`]*\}|[^`\\])*`|\{(?:[^{}`]|`(?:\\.|\$\{[^{}`]*\}|[^`\\])*`)*\}|[^{}`'"])*\}|[^`\\])*`|(?:(?<=(?:^|[^\w$)\]'"`\s])\s*)|(?<=\b(?:await|case|delete|do|else|in|instanceof|new|of|return|throw|typeof|void|yield)\s*))\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/gu;

/**
 * The text of a module without its comments, template literals and regex literals; string literals stay, since a
 * specifier is one.
 */
const withoutComments = (text: string): string => {
  return pipe(text, String.replaceAll(OPAQUE, '$<string>$<template>'));
};

/**
 * The text a named group captured, or nothing.
 */
const captured = (groups: Groups, key: string): string => {
  return pipe(Option.fromNullishOr(groups[key]), Option.getOrElse(Function.constant('')));
};

/**
 * The named groups of every match of a pattern in a text.
 */
const groupsOf = (text: string, pattern: RegExp): readonly Groups[] => {
  return Array.map([...pipe(text, String.matchAll(pattern))], (match) => {
    return {
      ...match.groups,
    };
  });
};

/**
 * One member of a braced list: the name it takes, and the name it gives (the same without an `as`).
 */
interface Member {
  readonly alias: string;
  readonly name: string;
}

/**
 * A name without the quotes of a string-named member.
 */
const unquoted = (name: string): string => {
  return pipe(name, String.replaceAll(/^['"]|['"]$/gu, ''));
};

/**
 * The member a matched item of a braced list is.
 */
const memberOf = (groups: Groups): Member => {
  const name = unquoted(captured(groups, 'name'));
  const alias = unquoted(captured(groups, 'alias'));

  return {
    alias: String.isEmpty(alias) ? name : alias,
    name,
  };
};

/**
 * The members of a braced list.
 */
const members = (list: string): readonly Member[] => {
  return pipe(
    list,
    String.split(','),
    Array.flatMap((item) => {
      return pipe(
        item,
        String.trim,
        String.match(MEMBER),
        Option.flatMapNullishOr((match) => {
          return match.groups;
        }),
        Option.map(memberOf),
        Option.toArray,
      );
    }),
  );
};

/**
 * The names an import clause takes: its default binding, its members, or every name for a namespace.
 */
const clauseNames = (clause: string): readonly string[] => {
  if (pipe(clause, String.includes('*'))) {
    return [ALL_NAMES];
  }

  const defaultName = pipe(clause, String.trim, String.match(DEFAULT_BINDING), Option.as('default'), Option.toArray);

  const braced = pipe(
    clause,
    String.match(BRACES),
    Option.flatMapNullishOr((match) => {
      return match.groups?.list;
    }),
    Option.toArray,
    Array.flatMap(members),
    Array.map(({ name }) => {
      return name;
    }),
  );

  return [...defaultName, ...braced];
};

/**
 * The imports of a module text: those of its import statements and its dynamic imports, which reach every name.
 */
const importsOf = (code: string): readonly ImportedName[] => {
  const statements = Array.flatMap(groupsOf(code, IMPORT), (groups) => {
    return Array.map(clauseNames(captured(groups, 'clause')), (name): ImportedName => {
      return {
        name,
        specifier: captured(groups, 'specifier'),
      };
    });
  });

  const dynamic = Array.map(groupsOf(code, DYNAMIC_IMPORT), (groups): ImportedName => {
    return {
      name: ALL_NAMES,
      specifier: captured(groups, 'specifier'),
    };
  });

  return [...statements, ...dynamic];
};

/**
 * What the braced `export { … } from` statements of a module text re-export.
 */
const namedReExportsOf = (code: string): readonly ReExport[] => {
  return Array.flatMap(groupsOf(code, NAMED_EXPORT), (groups) => {
    const specifier = captured(groups, 'specifier');

    if (String.isEmpty(specifier)) {
      return [];
    }

    return Array.map(members(captured(groups, 'list')), (member): ReExport => {
      return {
        exported: member.alias,
        imported: member.name,
        specifier,
      };
    });
  });
};

/**
 * The names the braced `export { … }` statements without a `from` export from the module itself.
 */
const namedLocalExportsOf = (code: string): readonly string[] => {
  return Array.flatMap(groupsOf(code, NAMED_EXPORT), (groups) => {
    if (String.isNonEmpty(captured(groups, 'specifier'))) {
      return [];
    }

    return Array.map(members(captured(groups, 'list')), ({ alias }) => {
      return alias;
    });
  });
};

/**
 * What the `export * as name from` statements of a module text export: the name, which reaches every name of the
 * module.
 */
const namespaceExportsOf = (code: string): readonly ReExport[] => {
  return Array.flatMap(groupsOf(code, STAR_EXPORT), (groups): readonly ReExport[] => {
    const namespace = captured(groups, 'namespace');

    if (String.isEmpty(namespace)) {
      return [];
    }

    return [
      {
        exported: namespace,
        imported: ALL_NAMES,
        specifier: captured(groups, 'specifier'),
      },
    ];
  });
};

/**
 * The modules the `export * from` statements of a module text re-export in full.
 */
const starsOf = (code: string): readonly string[] => {
  return Array.flatMap(groupsOf(code, STAR_EXPORT), (groups) => {
    if (String.isNonEmpty(captured(groups, 'namespace'))) {
      return [];
    }

    return [captured(groups, 'specifier')];
  });
};

/**
 * The name a pattern item binds: `a`, `b: c`, `d = 1` and `...rest` bind `a`, `c`, `d` and `rest`.
 */
const boundName = (item: string): string => {
  return pipe(item, String.split('='), Array.headNonEmpty, String.split(':'), Array.lastNonEmpty, String.replace(/^\s*\.\.\./u, ''), String.trim);
};

/**
 * A name a binding can have.
 */
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/u;

/**
 * The names the destructured exports of a module text declare. A nested pattern or a default holding a comma splits
 * into items that name no identifier, which are left out: the check then misses a name rather than reporting a wrong
 * one.
 */
const destructuredOf = (code: string): readonly string[] => {
  return Array.flatMap(groupsOf(code, DESTRUCTURED), (groups) => {
    return pipe(
      captured(groups, 'object') + captured(groups, 'array'),
      String.split(','),
      Array.filterMap((item) => {
        const name = boundName(item);

        if (!IDENTIFIER.test(name)) {
          return Result.failVoid;
        }

        return Result.succeed(name);
      }),
    );
  });
};

/**
 * The names a module text declares and exports: its declarations at the start of a line, its default export and its
 * braced exports without a `from`.
 */
const declaredOf = (code: string): readonly string[] => {
  const declarations = Array.map(groupsOf(code, DECLARATION), (groups) => {
    return captured(groups, 'name');
  });

  const defaults = DEFAULT_EXPORT.test(code) ? ['default'] : [];

  return [...declarations, ...destructuredOf(code), ...defaults, ...namedLocalExportsOf(code)];
};

/**
 * What a module text exports and imports, read from its statements at the start of a line (the formatter puts each one
 * there), with comments left out and template literals emptied.
 */
export const scanModule = (text: string): ModuleScan => {
  const code = withoutComments(text);

  return {
    declared: declaredOf(code),
    imports: importsOf(code),
    reExports: [...namedReExportsOf(code), ...namespaceExportsOf(code)],
    stars: starsOf(code),
  };
};

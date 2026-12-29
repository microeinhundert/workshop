import { Array, Effect, MutableHashSet, Option, pipe, Predicate, Schema, String } from 'effect';
import { type Context, defineRule, type ESTree } from 'vite-plus/lint/plugins';

import type { LiteralNode } from '../../shared/lib/node-types.ts';
import { ruleOptions } from '../../shared/lib/rule-options.ts';
import { exportedNames, isWorkedWith, pathBelowSource, quotedMention, type VendorMention } from '../../shared/lib/vendor-mentions.ts';
import { type Vendor, VENDORS } from '../../shared/model/vendors.ts';

/**
 * A module an adapter takes the failures or the records of its vendor from: `github-failures.ts`.
 */
const VENDOR_CONTRACT = /(?:^|\/)(?<owner>[a-z\d-]+)-(?:failures|records)\.ts$/u;

/**
 * An adapter's place: directly in a folder `api/`.
 */
const ADAPTER = /(?:^|\/)api\/[^/]+$/u;

/**
 * Reports each vendor a text names, or is tied to as the string it is.
 */
type MentionReport = (mention: VendorMention, trait: 'named' | 'written') => void;

/**
 * The rule options: the vendors the package is about, which its modules need not name.
 */
const readOptions = ruleOptions(
  Schema.Struct({
    subjects: Schema.String.pipe(Schema.Array, Schema.withDecodingDefaultKey(Effect.succeed([]))),
  }),
);

/**
 * Reports the first mention of each of the given vendors in a module.
 */
const mentionReport = (context: Context, vendors: readonly Vendor[]): MentionReport => {
  const reported = MutableHashSet.empty<string>();

  return (mention, trait) => {
    const { node, text } = mention;

    const mentioned = Array.filter(vendors, (vendor) => {
      return !MutableHashSet.has(reported, vendor.key) && vendor[trait].test(text);
    });

    // Asked only where a vendor stands in the string, since it walks up to the module.
    if (Array.isArrayEmpty(mentioned) || (trait === 'written' && !isWorkedWith(mention))) {
      return;
    }

    Array.forEach(mentioned, (vendor) => {
      MutableHashSet.add(reported, vendor.key);
      context.report({
        data: {
          text: quotedMention(text, vendor[trait]),
          vendor: vendor.label,
        },
        messageId: 'vendorUnnamed',
        node,
      });
    });
  };
};

/**
 * The visitors of the places a vendor is mentioned in: the names a module exports and its strings.
 */
const mentionVisitors = (report: MentionReport) => {
  /**
   * Reports the vendors of a string.
   */
  const reportString = (node: ESTree.Node, text: string): void => {
    report(
      {
        node,
        text,
      },
      'written',
    );
  };

  return {
    ExportNamedDeclaration: (node: ESTree.ExportNamedDeclaration) => {
      Array.forEach(exportedNames(node), (mention) => {
        report(mention, 'named');
      });
    },
    JSXText: (node: ESTree.JSXText) => {
      reportString(node, String.trim(node.value));
    },
    Literal: (node: LiteralNode) => {
      if (Predicate.isString(node.value)) {
        reportString(node, node.value);
      }
    },
    TemplateElement: (node: ESTree.TemplateElement) => {
      reportString(node, node.value.cooked ?? node.value.raw);
    },
  };
};

/**
 * The visitor that reports an adapter which takes the failures or the records of a vendor its path does not name.
 */
const contractVisitor = (context: Context, unnamed: readonly Vendor[]) => {
  return ({ source }: ESTree.ImportDeclaration): void => {
    const owner = pipe(
      source.value,
      String.match(VENDOR_CONTRACT),
      Option.flatMapNullishOr(({ groups }) => {
        return groups?.owner;
      }),
    );

    const vendors = Array.filter(unnamed, ({ named }) => {
      return Option.exists(owner, (name) => {
        return named.test(name);
      });
    });

    Array.forEach(vendors, ({ label }) => {
      context.report({
        data: {
          module: source.value,
          vendor: label,
        },
        messageId: 'adapterUnnamed',
        node: source,
      });
    });
  };
};

/**
 * Requires a module that holds one vendor's code to say so: where the name of an export or
 * a string names a vendor of `VENDORS`, the file's name or a folder below `src/` names it
 * too. So code that works for any vendor stays apart from the code of one, which is a value
 * handed in or a module of its own (`stage-control.ts` beside `unreal-stage-control.ts`).
 *
 * Not a mention: a comment, the path of an import, a bare lower-case name (`'github'`), by which code chooses among
 * vendors, and the documentation of a schema, a command or a flag (`description`, `withDescription`). A package that is
 * about a vendor lists it in the option `subjects`. Its adapters say whose they are all the same: a module directly in
 * a folder `api/` that imports a vendor's `<vendor>-failures.ts` or `<vendor>-records.ts` names that vendor.
 */
export const vendorModuleName = defineRule({
  create: (context) => {
    const { subjects } = readOptions(context.options[0]);
    const path = pathBelowSource(context.filename);

    const unnamed = Array.filter(VENDORS, ({ named }) => {
      return !named.test(path);
    });

    const foreign = Array.filter(unnamed, ({ key }) => {
      return !Array.contains(subjects, key);
    });

    const visitors = mentionVisitors(mentionReport(context, foreign));

    if (!ADAPTER.test(path)) {
      return visitors;
    }

    return {
      ...visitors,
      ImportDeclaration: contractVisitor(context, unnamed),
    };
  },
  meta: {
    defaultOptions: [
      {
        subjects: [],
      },
    ],
    docs: {
      description: "Require a module that names a vendor in an export or a string to name it in its file's name or a folder's.",
    },
    messages: {
      adapterUnnamed: "This adapter takes {{vendor}}'s failures or records from `{{module}}`, so it is {{vendor}}'s, which neither its file name nor a folder below `src/` says. Name it for {{vendor}}.",
      vendorUnnamed:
        "`{{text}}` ties this module to {{vendor}}, which neither its file name nor a folder below `src/` says. Keep what works for any vendor here and take {{vendor}}'s part (commands, addresses, paths, wording) as values from a module named for {{vendor}}, or name this module for {{vendor}} where all of it is {{vendor}}'s.",
    },
    schema: [
      {
        additionalProperties: false,
        properties: {
          subjects: {
            items: {
              enum: Array.map(VENDORS, ({ key }) => {
                return key;
              }),
              type: 'string',
            },
            type: 'array',
          },
        },
        type: 'object',
      },
    ],
    type: 'suggestion',
  },
});

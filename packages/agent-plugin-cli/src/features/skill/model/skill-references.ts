import { Array, HashSet, Option, pipe, Record, Result, Schema, String } from 'effect';

import { entriesBelow, fileAt, type PluginSnapshot, textAt } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure, warning } from '#src/shared/model/diagnostic.ts';
import { markdownDocument, type MarkdownDocument } from '#src/shared/model/markdown-document.ts';
import { folderOf, resolvePath } from '#src/shared/model/package-path.ts';

/**
 * The skill whose Markdown documents are checked: its package folder and the package it sits in.
 */
export interface ReferenceScope {
  readonly folder: string;
  readonly snapshot: PluginSnapshot;
}

/**
 * A skill being checked together with its Markdown documents, keyed by package path.
 */
interface ReadScope extends ReferenceScope {
  readonly documents: {
    readonly [key: string]: MarkdownDocument;
  };
}

/**
 * What one document's local links give: the problems found and the documents they reach.
 */
interface DocumentLinks {
  readonly diagnostics: readonly Diagnostic[];
  readonly targets: readonly string[];
}

/**
 * A local link resolved to the package path of its document and the section it names, if any.
 */
interface ResolvedLink {
  readonly anchor: Option.Option<string>;
  readonly target: string;
}

/**
 * One link of a document: the document it sits in and its destination as written.
 */
interface LinkSite {
  readonly destination: string;
  readonly document: MarkdownDocument;
}

/**
 * A destination with a scheme or a protocol-relative host, which the check leaves alone.
 */
const EXTERNAL_DESTINATION = /^(?:[a-z][a-z\d+.-]*:|\/\/)/iu;

/**
 * Decodes a percent-encoded link destination.
 */
const decodeDestination = Schema.decodeResult(Schema.StringFromUriComponent);

/**
 * The skill's Markdown documents that hold valid UTF-8, read for their links and headings.
 */
const readDocuments = (
  scope: ReferenceScope,
): {
  readonly [key: string]: MarkdownDocument;
} => {
  const documents = Array.flatMap(entriesBelow(scope.snapshot, scope.folder), (entry) => {
    return pipe(
      Option.liftPredicate(entry.path, String.endsWith('.md')),
      Option.flatMap((path) => {
        return textAt(scope.snapshot, path);
      }),
      Option.map((text) => {
        return markdownDocument(entry.path, text);
      }),
      Option.toArray,
    );
  });

  return Record.fromIterableBy(documents, (document) => {
    return document.file;
  });
};

/**
 * The diagnostic of one broken link in a document.
 */
const linkFailure = (site: LinkSite, code: string, message: string) => {
  return failure(code, site.document.file, `link ${site.destination} ${message}`);
};

/**
 * The package path a link's file part names: the document itself when empty, none when root-absolute (a package has no
 * root a link could start from), else resolved from the document's folder.
 */
const targetOf = (document: MarkdownDocument, file: string) => {
  if (String.isEmpty(file)) {
    return Option.some(document.file);
  }

  if (String.startsWith(file, '/')) {
    return Option.none();
  }

  return resolvePath(folderOf(document.file), file);
};

/**
 * Requires a local destination to decode and to name a path inside the skill's folder.
 */
const requireLink = (scope: ReferenceScope, site: LinkSite): Result.Result<ResolvedLink, Diagnostic> => {
  return pipe(
    decodeDestination(site.destination),
    Result.mapError(() => {
      return linkFailure(site, 'skill_link_encoding_invalid', 'is not a valid percent-encoded destination');
    }),
    Result.flatMap((decoded) => {
      const parts = String.split(decoded, '#');

      const target = pipe(targetOf(site.document, Array.headNonEmpty(parts)), Option.filter(String.startsWith(`${scope.folder}/`)));

      return Result.fromOption(
        Option.map(target, (path) => {
          return {
            anchor: pipe(Array.get(parts, 1), Option.filter(String.isNonEmpty)),
            target: path,
          };
        }),
        () => {
          return linkFailure(site, 'skill_link_outside', 'leaves the skill folder');
        },
      );
    }),
  );
};

/**
 * Checks that a resolved link's file exists and, when it is a Markdown document, holds the section it names; a file
 * of another kind, such as an image, only has to exist.
 */
const checkTarget = (scope: ReadScope, site: LinkSite, link: ResolvedLink): DocumentLinks => {
  const target = Record.get(scope.documents, link.target);

  if (Option.isNone(target)) {
    return {
      diagnostics: Option.isSome(fileAt(scope.snapshot, link.target)) ? [] : [linkFailure(site, 'skill_link_target_missing', 'names a file the skill does not hold')],
      targets: [],
    };
  }

  if (Option.isSome(link.anchor) && !Array.contains(target.value.anchors, link.anchor.value)) {
    return {
      diagnostics: [linkFailure(site, 'skill_link_section_missing', 'names a section its document does not have')],
      targets: [link.target],
    };
  }

  return {
    diagnostics: [],
    targets: [link.target],
  };
};

/**
 * Whether a destination points into the package rather than at another site.
 */
const isLocalDestination = (destination: string) => {
  return !EXTERNAL_DESTINATION.test(destination);
};

/**
 * Checks one local link: its form, then its document and section.
 */
const checkLink = (scope: ReadScope, site: LinkSite): DocumentLinks => {
  return Result.match(requireLink(scope, site), {
    onFailure: (diagnostic) => {
      return {
        diagnostics: [diagnostic],
        targets: [],
      };
    },
    onSuccess: (link) => {
      return checkTarget(scope, site, link);
    },
  });
};

/**
 * Checks every local link of one document.
 */
const documentLinks = (scope: ReadScope, document: MarkdownDocument): DocumentLinks => {
  const links = pipe(
    document.links,
    Array.flatMap((destination) => {
      return pipe(
        Option.liftPredicate(destination, isLocalDestination),
        Option.map((local) => {
          return checkLink(scope, {
            destination: local,
            document,
          });
        }),
        Option.toArray,
      );
    }),
  );

  return {
    diagnostics: Array.flatMap(links, (link) => {
      return link.diagnostics;
    }),
    targets: Array.flatMap(links, (link) => {
      return link.targets;
    }),
  };
};

/**
 * The documents reachable from one document along the links, ending cycles and back-links.
 */
const reachableDocuments = (file: string, edges: { readonly [key: string]: DocumentLinks }, visited: HashSet.HashSet<string>): HashSet.HashSet<string> => {
  if (HashSet.has(visited, file)) {
    return visited;
  }

  const targets = pipe(
    Record.get(edges, file),
    Option.map((links) => {
      return links.targets;
    }),
    Option.getOrElse(Array.empty<string>),
  );

  return Array.reduce(targets, HashSet.add(visited, file), (found, target) => {
    return reachableDocuments(target, edges, found);
  });
};

/**
 * The warnings of the documents no chain of links reaches from `SKILL.md`, none when the skill has no `SKILL.md`.
 */
const orphanDiagnostics = (scope: ReadScope, edges: { readonly [key: string]: DocumentLinks }) => {
  const entrypoint = `${scope.folder}/SKILL.md`;

  if (!Record.has(scope.documents, entrypoint)) {
    return [];
  }

  const reachable = reachableDocuments(entrypoint, edges, HashSet.empty());

  return pipe(
    Record.keys(scope.documents),
    Array.flatMap((file) => {
      return pipe(
        Option.liftPredicate(file, (path) => {
          return !HashSet.has(reachable, path);
        }),
        Option.map((path) => {
          return warning('skill_document_unreachable', path, 'is not linked from SKILL.md, directly or through other documents');
        }),
        Option.toArray,
      );
    }),
  );
};

/**
 * Checks a skill's Markdown documents: every local link decodes, stays in the skill and finds its document and
 * section, and every document is reachable from `SKILL.md`.
 */
export const referenceDiagnostics = (scope: ReferenceScope): readonly Diagnostic[] => {
  const read: ReadScope = {
    ...scope,
    documents: readDocuments(scope),
  };

  const edges = Record.map(read.documents, (document) => {
    return documentLinks(read, document);
  });

  const linkDiagnostics = Array.flatMap(Record.values(edges), (links) => {
    return links.diagnostics;
  });

  return Array.appendAll(linkDiagnostics, orphanDiagnostics(read, edges));
};

import { Array, Effect, FileSystem, Function, HashSet, Option, Path, pipe, Record, Schema, String } from 'effect';

import { directoryFiles } from '#src/shared/api/directory-files.ts';
import { markdownDocument, type MarkdownDocument } from '#src/shared/model/markdown-document.ts';
import { type ValidationFailed, validationFailed } from '#src/shared/model/validation-failed.ts';

/**
 * The validated outgoing document edges and diagnostics of one guide.
 */
interface DocumentLinks {
  readonly errors: readonly string[];
  readonly file: string;
  readonly targets: readonly string[];
}

/**
 * The reference graph's file boundary and loaded documents.
 */
interface ReferenceContext {
  readonly documents: Record.ReadonlyRecord<string, MarkdownDocument>;
  readonly root: string;
}

/**
 * The resolved local file and optional section named by a Markdown destination.
 */
interface ResolvedLink {
  readonly anchor: Option.Option<string>;
  readonly label: string;
  readonly target: string;
}

/**
 * Decodes percent-escaped Markdown destinations with a typed failure for malformed escapes.
 */
const decodeDestination = Schema.decodeEffect(Schema.StringFromUriComponent);

/**
 * Reads the packaged Markdown files; traversal never skips unreadable directories.
 */
const readDocuments = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const files = yield* directoryFiles(root);

  const documents = yield* Effect.forEach(
    Array.filter(files, (file) => {
      return pipe(file, String.endsWith('.md'));
    }),
    (file) => {
      return Effect.gen(function* () {
        const source = yield* fileSystem.readFileString(file);

        return markdownDocument(file, source);
      });
    },
    {
      concurrency: 1,
    },
  );

  return Record.fromIterableBy(documents, (document) => {
    return document.file;
  });
});

/**
 * Resolves a local destination, leaving external URLs out of the dependency graph.
 */
const resolveLink = Effect.fnUntraced(function* (root: string, document: MarkdownDocument, destination: string): Effect.fn.Return<ResolvedLink, ValidationFailed, Path.Path> {
  const path = yield* Path.Path;

  const decoded = yield* decodeDestination(destination).pipe(
    Effect.mapError(() => {
      return validationFailed(`${path.relative(root, document.file)} -> ${destination}: invalid encoded destination`);
    }),
  );

  const parts = String.split(decoded, '#');

  const file = Option.getOrElse(Array.head(parts), Function.constant(''));

  const target = Option.match(Option.liftPredicate(file, String.isNonEmpty), {
    onNone: () => {
      return document.file;
    },
    onSome: (value) => {
      return path.resolve(path.dirname(document.file), value);
    },
  });

  return {
    anchor: Array.get(parts, 1),
    label: `${path.relative(root, document.file)} -> ${destination}`,
    target,
  };
});

/**
 * Checks a resolved target's presence and section against loaded documents.
 */
const checkTarget = (link: ResolvedLink, documents: Record.ReadonlyRecord<string, MarkdownDocument>) => {
  const target = Record.get(documents, link.target);

  if (Option.isNone(target)) {
    return {
      errors: [`${link.label}: missing document`],
      targets: [],
    };
  }

  if (Option.isSome(link.anchor) && String.isNonEmpty(link.anchor.value) && !Array.contains(target.value.anchors, link.anchor.value)) {
    return {
      errors: [`${link.label}: missing section`],
      targets: [link.target],
    };
  }

  return {
    errors: [],
    targets: [link.target],
  };
};

/**
 * Checks one local dependency against the distributable skill boundary before looking up its target.
 */
const checkLink = Effect.fnUntraced(function* ({ documents, root }: ReferenceContext, document: MarkdownDocument, destination: string) {
  const path = yield* Path.Path;
  const link = yield* resolveLink(root, document, destination);
  const relative = path.relative(root, link.target);

  if (relative === '..' || pipe(relative, String.startsWith(`..${path.sep}`)) || path.isAbsolute(relative)) {
    return {
      errors: [`${link.label}: outside skill`],
      targets: [],
    };
  }

  return checkTarget(link, documents);
});

/**
 * Resolves all local links from one document, preserving diagnostics and reachable target files.
 */
const documentLinks = Effect.fnUntraced(function* (root: string, document: MarkdownDocument, documents: Record.ReadonlyRecord<string, MarkdownDocument>): Effect.fn.Return<DocumentLinks, ValidationFailed, Path.Path> {
  const local = Array.filter(document.links, (destination) => {
    return !/^(?:[a-z][a-z\d+.-]*:|\/\/)/iu.test(destination);
  });

  const links = yield* Effect.forEach(
    local,
    (destination) => {
      return checkLink(
        {
          documents,
          root,
        },
        document,
        destination,
      );
    },
    {
      concurrency: 1,
    },
  );

  return {
    errors: Array.flatMap(links, (link) => {
      return link.errors;
    }),
    file: document.file,
    targets: Array.flatMap(links, (link) => {
      return link.targets;
    }),
  };
});

/**
 * Traverses immutable document edges while terminating cycles and back-links.
 */
const reachableDocuments = (file: string, edges: Record.ReadonlyRecord<string, DocumentLinks>, visited: HashSet.HashSet<string>): HashSet.HashSet<string> => {
  if (HashSet.has(visited, file)) {
    return visited;
  }

  const targets = Option.map(Record.get(edges, file), (links) => {
    return links.targets;
  });

  return Array.reduce(Option.getOrElse(targets, Array.empty<string>), HashSet.add(visited, file), (found, target) => {
    return reachableDocuments(target, edges, found);
  });
};

/**
 * Requires valid local targets/sections and every packaged guide reachable from SKILL.md.
 */
const requireConnectedDocuments = Effect.fnUntraced(function* ({ documents, root }: ReferenceContext, links: readonly DocumentLinks[]) {
  const path = yield* Path.Path;
  const entrypoint = path.join(root, 'SKILL.md');

  const edges = Record.fromIterableBy(links, (link) => {
    return link.file;
  });

  const orphans = Array.difference(Record.keys(documents), Array.fromIterable(reachableDocuments(entrypoint, edges, HashSet.empty())));

  const errors = Array.appendAll(
    Array.flatMap(links, (link) => {
      return link.errors;
    }),
    Array.map(orphans, (file) => {
      return `${path.relative(root, file)}: unreachable from SKILL.md`;
    }),
  );

  if (Option.isNone(Record.get(documents, entrypoint))) {
    return yield* validationFailed('Missing SKILL.md');
  }

  if (Array.isArrayNonEmpty(errors)) {
    return yield* validationFailed(Array.join(errors, '\n'));
  }

  return yield* Effect.void;
});

/**
 * Validates every guide's local links and entrypoint reachability.
 */
export const validateReferences = Effect.fn('validateReferences')(function* (directory: string) {
  const path = yield* Path.Path;
  const root = path.resolve(directory);
  const documents = yield* readDocuments(root);

  const links = yield* Effect.forEach(
    Record.values(documents),
    (document) => {
      return documentLinks(root, document, documents);
    },
    {
      concurrency: 1,
    },
  );

  return yield* requireConnectedDocuments(
    {
      documents,
      root,
    },
    links,
  );
});

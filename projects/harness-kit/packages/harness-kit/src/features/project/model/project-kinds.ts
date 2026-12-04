import { Array, Function, Option, pipe, Predicate, Record, Result, Schema } from 'effect';

import { ProjectSource } from '#src/features/project/model/project-settings.ts';

/**
 * Where an entry says the project kinds it runs for: its `projectKind`, a kind name or a list of them.
 */
export interface KindFields {
  readonly projectKind?: readonly string[] | string;
}

/**
 * The kinds an entry's `projectKind` names, in the order it names them; none without one.
 */
export const projectKindNames = (fields: KindFields): Option.Option<readonly string[]> => {
  const { projectKind } = fields;

  if (Predicate.isUndefined(projectKind)) {
    return Option.none();
  }

  return Option.some(Array.ensure(projectKind));
};

/**
 * The part of a project catalog that names its kinds.
 */
const KindsOfCatalogSchema = Schema.Struct({
  kinds: Schema.Record(Schema.String, Schema.Unknown),
});

/**
 * Reads the kinds a written catalog defines; none for a value that is not a catalog with kinds.
 */
const decodeKindsOfCatalog = Schema.decodeUnknownOption(KindsOfCatalogSchema);

/**
 * The kinds a project source defines itself, which is known for an inline `catalog` only: a file or a command is not
 * read when the configuration loads.
 */
const definedKinds = (source: Option.Option<ProjectSource>) => {
  return pipe(
    source,
    Option.filter(ProjectSource.$is('Catalog')),
    Option.flatMap((inline) => {
      return decodeKindsOfCatalog(inline.catalog);
    }),
    Option.map((catalog) => {
      return Record.keys(catalog.kinds);
    }),
  );
};

/**
 * The kinds an entry's `projectKind` names against the project source, or the problem when the source defines its kinds
 * inline and the entry names one it does not.
 */
export const requireKinds = (source: Option.Option<ProjectSource>, fields: KindFields): Result.Result<Option.Option<readonly string[]>, string> => {
  const kinds = projectKindNames(fields);
  const defined = definedKinds(source);

  const unknown = Option.flatMap(Option.all([kinds, defined]), ([named, known]) => {
    return Array.findFirst(named, (name) => {
      return !Array.contains(known, name);
    });
  });

  return Option.match(unknown, {
    onNone: Function.constant(Result.succeed(kinds)),
    onSome: (name) => {
      return Result.fail(`its projectKind ${name} is not a kind of the project catalog (${pipe(Option.getOrElse(defined, Function.constant<readonly string[]>([])), Array.join(', '))})`);
    },
  });
};

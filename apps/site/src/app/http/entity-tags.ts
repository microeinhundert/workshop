import { Array, Filter, pipe, Result, Schema, SchemaGetter, String } from 'effect';

/**
 * An entity tag as a header lists it: quoted, unless it is the `*` wildcard.
 */
const quoted = (tag: string) => {
  if (tag === '*' || /^(?:W\/)?".*"$/u.test(tag)) {
    return tag;
  }

  return `"${tag}"`;
};

/**
 * The entity tags a header lists, quoted.
 */
const tagsOf = (header: string) => {
  return Array.filterMap(String.split(header, ','), (tag) => {
    return pipe(tag, String.trim, Filter.fromPredicate(String.isNonEmpty), Result.map(quoted));
  });
};

/**
 * The entity tags of an `If-Match` or `If-None-Match` header, decoded from its text. Every text decodes: a header
 * without tags lists none.
 */
export const EntityTagsFromString = Schema.String.pipe(
  Schema.decodeTo(Schema.Array(Schema.String), {
    decode: SchemaGetter.transform(tagsOf),
    encode: SchemaGetter.forbiddenEncoding,
  }),
);

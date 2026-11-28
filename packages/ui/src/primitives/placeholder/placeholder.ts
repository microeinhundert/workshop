import { Data, Function, Option, type Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

/**
 * A value a view shows: a stand-in drawn while the real value loads, or the value itself once it has loaded. Both
 * carry a value of the same type, so a component draws both with one view, and the stand-in takes the real value's
 * place and size.
 */
export type Shown<Value> = Data.TaggedEnum<{
  readonly Loaded: {
    readonly value: Value;
  };
  readonly Placeholder: {
    readonly value: Value;
  };
}>;

/**
 * {@link Shown} over any value type, for its constructors.
 */
interface ShownDefinition extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: Shown<this['A']>;
}

/**
 * The constructors and predicates of {@link Shown}.
 */
const SHOWN = Data.taggedEnum<ShownDefinition>();

/**
 * The stand-in for a value of the given schema that is still loading: a value of that schema's type, which the type
 * checker holds to the schema, chosen so that its view takes the size the real value will, such as a title of typical
 * length. The schema names what the stand-in stands for; it is not run.
 */
const make = <Codec extends Schema.Top>(_schema: Codec, value: Codec['Type']): Shown<Codec['Type']> => {
  return SHOWN.Placeholder({
    value,
  });
};

/**
 * A value that has loaded.
 */
const loaded = <Value>(value: Value): Shown<Value> => {
  return SHOWN.Loaded({
    value,
  });
};

/**
 * What a view shows for a query's result (`h.queries.<name>`): the value once the query holds one, kept while a
 * refetch is waiting, and the stand-in until then, while the query has no result yet or failed before it held one.
 * The model never holds a copy of fetched data, so a view derives this from the result on every render.
 */
const of = <Value, Failure>(result: AsyncResult.AsyncResult<Value, Failure>, standIn: Shown<Value>): Shown<Value> => {
  return Option.match(AsyncResult.value(result), {
    onNone: Function.constant(standIn),
    onSome: loaded,
  });
};

/**
 * Whether a shown value is a stand-in that is still loading.
 */
const isPlaceholder = SHOWN.$is('Placeholder');

/**
 * Stand-ins for values that are still loading ({@link make}), the values once loaded ({@link loaded}), what a view
 * shows for a query's result ({@link of}) and which of the two a shown value is ({@link isPlaceholder}).
 */
export const Placeholder = {
  isPlaceholder,
  loaded,
  make,
  of,
};

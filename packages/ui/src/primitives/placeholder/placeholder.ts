import { Data, Schema } from 'effect';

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
 * The schema of a {@link Shown} value of the given schema's type, for a component's model: the model holds the value
 * as a stand-in until it has loaded.
 */
const shown = <Codec extends Schema.Top>(schema: Codec) => {
  return Schema.Union([
    Schema.TaggedStruct('Loaded', {
      value: schema,
    }),
    Schema.TaggedStruct('Placeholder', {
      value: schema,
    }),
  ]);
};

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
const loaded = <Value>(value: Value) => {
  return SHOWN.Loaded({
    value,
  });
};

/**
 * Whether a shown value is a stand-in that is still loading.
 */
const isPlaceholder = SHOWN.$is('Placeholder');

/**
 * Stand-ins for values that are still loading ({@link make}), the values once loaded ({@link loaded}), which of the
 * two a shown value is ({@link isPlaceholder}) and the schema of a model field that holds either ({@link shown}).
 */
export const Placeholder = {
  isPlaceholder,
  loaded,
  make,
  shown,
};

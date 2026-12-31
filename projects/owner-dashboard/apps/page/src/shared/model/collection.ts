import { Data, Function } from 'effect';

/**
 * The documents of one kind, as far as the page has them: it still waits for them, has them, or lost them.
 */
export type Collection<Item> = Data.TaggedEnum<{
  readonly Failed: { readonly [Key in never]: never };
  readonly Loaded: {
    readonly documents: readonly Item[];
  };
  readonly Loading: { readonly [Key in never]: never };
}>;

/**
 * Keeps the kind of the documents a parameter.
 */
interface CollectionDefinition extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: Collection<this['A']>;
}

/**
 * Makes a collection and tells its states apart.
 */
export const Collection = Data.taggedEnum<CollectionDefinition>();

/**
 * The documents that are there to be shown.
 */
export const documentsOf = <Item>(collection: Collection<Item>): readonly Item[] => {
  return Collection.$match(collection, {
    Failed: Function.constant<readonly Item[]>([]),
    Loaded: ({ documents }) => {
      return documents;
    },
    Loading: Function.constant<readonly Item[]>([]),
  });
};

/**
 * Whether it has arrived and holds something. The sessions never leave one bare that the owner relies on.
 */
export const hasDocuments = (collection: Collection<unknown>): boolean => {
  return documentsOf(collection).length > 0;
};

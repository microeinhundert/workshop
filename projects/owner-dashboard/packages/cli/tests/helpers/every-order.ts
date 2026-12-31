import { Array, Function, HashSet, Option } from 'effect';

/**
 * A moment of one order: how the world is, and what is still to come of each that acts in it.
 */
interface Moment<World, Step> {
  readonly left: readonly (readonly Step[])[];
  readonly world: World;
}

/**
 * How a step changes the world, and what no step may do to it.
 */
interface Laws<World, Step> {
  readonly afterStep: (world: World, step: Step) => World;
  readonly assertKept: (before: World, after: World) => void;
}

/**
 * Every moment that can follow, since any of them may be the next to go on.
 */
const following = <World, Step>({ left, world }: Moment<World, Step>, { afterStep, assertKept }: Laws<World, Step>): readonly Moment<World, Step>[] => {
  return Array.getSomes(
    Array.map(left, (steps, turn) => {
      return Option.map(Array.head(steps), (step) => {
        const after = afterStep(world, step);

        assertKept(world, after);

        return {
          left: Array.modify(left, turn, Array.drop(1)).pipe(Option.getOrElse(Function.constant(left))),
          world: after,
        };
      });
    }),
  );
};

/**
 * How the world can be once each of these moments has come to
 * its end. Orders that have led to the same moment go on as one.
 */
const endsOf = <World, Step>(moments: readonly Moment<World, Step>[], laws: Laws<World, Step>): readonly World[] => {
  const next = Array.flatMap(moments, (moment) => {
    return following(moment, laws);
  });

  if (Array.isReadonlyArrayEmpty(next)) {
    return Array.map(moments, ({ world }) => {
      return world;
    });
  }

  return endsOf(Array.fromIterable(HashSet.fromIterable(next)), laws);
};

/**
 * Goes through every order in which what happens side by side can happen, and gives how the world can be at the end.
 */
export const everyEnd = <World, Step>(start: Moment<World, Step>, laws: Laws<World, Step>) => {
  return endsOf([start], laws);
};

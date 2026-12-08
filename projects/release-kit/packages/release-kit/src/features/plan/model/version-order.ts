import { Array, Function, Number, Option, Order, pipe, String, Tuple } from 'effect';

/**
 * A numeric identifier of a version: digits only.
 */
const NUMERIC = /^\d+$/u;

/**
 * The number a numeric identifier stands for, none for an alphanumeric one.
 */
const numeric = (identifier: string) => {
  return Option.liftPredicate(identifier, String.isNonEmpty).pipe(
    Option.filter((candidate) => {
      return NUMERIC.test(candidate);
    }),
    Option.flatMap(Number.parse),
  );
};

/**
 * One dot-separated identifier of a prerelease: numeric ones compare as numbers and before alphanumeric ones, which
 * compare as text.
 */
const identifierOrder = Order.make<string>((first, second) => {
  const left = numeric(first);
  const right = numeric(second);

  if (Option.isSome(left) && Option.isSome(right)) {
    return Order.Number(left.value, right.value);
  }

  if (Option.isSome(left) && Option.isNone(right)) {
    return -1;
  }

  if (Option.isNone(left) && Option.isSome(right)) {
    return 1;
  }

  return Order.String(first, second);
});

/**
 * Lists of prerelease identifiers compared one by one, the shorter list first where one is a prefix of the other.
 */
const identifiersOrder = Array.makeOrder(identifierOrder);

/**
 * Prerelease identifiers in semver's order: a version without any comes after one with some, and otherwise
 * {@link identifiersOrder}.
 */
const preOrder = Order.make<readonly string[]>((first, second) => {
  if (Array.isReadonlyArrayEmpty(first) && Array.isReadonlyArrayNonEmpty(second)) {
    return 1;
  }

  if (Array.isReadonlyArrayNonEmpty(first) && Array.isReadonlyArrayEmpty(second)) {
    return -1;
  }

  return identifiersOrder(first, second);
});

/**
 * A version split into its numeric release part and its prerelease identifiers, build metadata left out.
 */
const split = (version: string) => {
  const withoutBuild = pipe(version, String.split('+'), Array.headNonEmpty);

  const pre = pipe(
    withoutBuild,
    String.indexOf('-'),
    Option.match({
      onNone: Function.constant(Tuple.make(withoutBuild, Array.empty<string>())),
      onSome: (index) => {
        return Tuple.make(pipe(withoutBuild, String.slice(0, index)), pipe(withoutBuild, String.slice(index + 1), String.split('.')));
      },
    }),
  );

  const release = Array.map(String.split(pre[0], '.'), (part) => {
    return Option.getOrElse(numeric(part), Function.constant(0));
  });

  return Tuple.make(release, pre[1]);
};

/**
 * Versions in semver's precedence: `major.minor.patch` numerically, then a prerelease before its release
 * (`1.3.0-next.1` before `1.3.0`), its identifiers compared one by one. Build metadata does not count.
 */
export const VersionOrder: Order.Order<string> = Order.mapInput(Order.Tuple([Array.makeOrder(Order.Number), preOrder]), split);

import { Option, Order, Result, SemVer } from 'effect';

/**
 * A version string parsed as semver, none where it is malformed.
 */
const parsed = (version: string) => {
  return Result.getSuccess(SemVer.parse(version));
};

/**
 * Versions in semver's precedence (`SemVer.Order` of `effect`): `major.minor.patch` numerically, then a prerelease
 * before its release, its identifiers compared one by one; build metadata does not count. The versions a plan orders
 * were observed well-formed (observe fails `VersionMalformed` on any other), so the order of a malformed one, first,
 * never decides anything.
 */
export const VersionOrder: Order.Order<string> = Order.mapInput(Option.makeOrder(SemVer.Order), parsed);

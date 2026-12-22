#pragma once

#include "Containers/Array.h"
#include "Containers/StringView.h"
#include "Containers/UnrealString.h"
#include "Misc/TVariant.h"

/**
 * The bounds of every number the stage's Remote Control functions take, in one table: Remote Control's guard refuses a
 * call with a number outside its field's bounds, and the desk takes what the guard let through as it is. A field is
 * named by the pattern of its path, the function, its parameter and the fields down to it, an array's entries as `[]`:
 * `SetFixtures.Command.Fixtures[].Parameters.Pan`.
 *
 * The patterns are strings, not metadata on the structs' properties, by decision (#2403): a bound is computed from the
 * stage's own numbers (a head's personality, the Score's counts), which a property's `ClampMin`/`ClampMax` metadata, a
 * literal of the header, cannot name, so metadata would copy each number a second time where nothing checks it. What a
 * string costs, a field renamed under it, the guard's spec catches both ways: every number the functions take, found
 * through reflection, has a pattern here, and every pattern names a field ("declare every number the stage's functions
 * take, and nothing else", `RemoteControlGuardSpec`).
 */
namespace Perihelion::CommandRanges
{
	/**
	 * The lowest and highest value a number may take, both included.
	 */
	struct FRange
	{
		/**
		 * The lowest value.
		 */
		double Lowest = 0.0;

		/**
		 * The highest value.
		 */
		double Highest = 0.0;
	};

	/**
	 * The bound of a field any finite number suits, which the desk wraps (a moment into the loop, a turn into a
	 * circle).
	 */
	struct FWrapped
	{
	};

	/**
	 * The bound of a head's index within the group its entry names: 0 to the group's size less one, which the guard
	 * checks beside the entry's group, the one place that knows it.
	 */
	struct FGroupIndex
	{
	};

	/**
	 * The bound of a field a command carries that the stage takes no number for, with the reason the guard answers.
	 */
	struct FRefused
	{
		/**
		 * Why the field takes no number, after the field's path in the answer: `is a flown batten's: …`.
		 */
		const TCHAR* Reason = TEXT("");
	};

	/**
	 * What the table declares for a field.
	 */
	struct FDeclared
	{
		/**
		 * The pattern of the field's path.
		 */
		FString Pattern;

		/**
		 * The field's bound.
		 */
		TVariant<FRange, FWrapped, FGroupIndex, FRefused> Bound;
	};

	/**
	 * What the table declares for the field of a pattern; none for a field it does not declare, which the guard refuses
	 * as undeclared.
	 */
	const FDeclared* Find(FStringView Pattern);

	/**
	 * Every declaration, in the order of the functions' commands.
	 */
	TConstArrayView<FDeclared> All();
}

#pragma once

#include "Containers/Array.h"
#include "Containers/StringView.h"
#include "Containers/UnrealString.h"
#include "Misc/Optional.h"

/**
 * The range of every number the stage's Remote Control functions take, in one table: Remote Control's guard refuses a call with a number outside its field's range, and the desk takes what the
 * guard let through as it is. A field is named by the pattern of its path, the function, its parameter and the fields down to it, an array's entries as `[]`:
 * `SetFixtures.Command.Fixtures[].Parameters.Pan`.
 */
namespace Perihelion::CommandRanges
{
	/** The lowest and highest value a number may take, both included. */
	struct FRange
	{
		/** The lowest value. */
		double Lowest = 0.0;

		/** The highest value. */
		double Highest = 0.0;
	};

	/** What the table declares for a field. */
	struct FDeclared
	{
		/** The pattern of the field's path. */
		FString Pattern;

		/** The field's range; unset for a field any finite number suits, which the desk wraps (a moment into the loop, a turn into a circle). */
		TOptional<FRange> Range;
	};

	/** What the table declares for the field of a pattern; none for a field it does not declare, which the guard refuses as undeclared. */
	const FDeclared* Find(FStringView Pattern);

	/** Every declaration, in the order of the functions' commands. */
	TConstArrayView<FDeclared> All();
}

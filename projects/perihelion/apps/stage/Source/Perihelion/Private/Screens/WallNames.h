#pragma once

#include "CoreMinimal.h"

#include "Backdrop.h"

namespace Perihelion
{
	struct FSvgDrawing;
}

/**
 * A name as the LED wall shows it in the opening: a drawing of its letters' outlines, so it is as sharp at every size
 * as any other drawing.
 */
namespace Perihelion::WallNames
{
	/**
	 * The longest name an artist may have, characters.
	 */
	inline constexpr int32 Longest = 120;

	/**
	 * What stands on the wall where no artist is known, or none of its letters can be set.
	 */
	inline constexpr const TCHAR* StagesOwn = TEXT("PERIHELION");

	/**
	 * Half the LED wall's width, in half its height.
	 */
	inline constexpr double WallHalfWidth = Backdrop::WallWidth / Backdrop::WallHeight;

	/**
	 * Half the width of the box a name is set in, in half the wall's height: the wall's own less a margin that the
	 * name's slow growth takes.
	 */
	inline constexpr double BoxHalfWidth = 1.36;

	/**
	 * Half the height of that box.
	 */
	inline constexpr double BoxHalfHeight = 0.7;

	/**
	 * How far over the wall's middle the box's own stands: seen from the floor, the booth hides the wall's foot.
	 */
	inline constexpr double BoxMiddle = 0.13;

	/**
	 * The drawing of an artist's name as it is written, as large as its box takes, on as many lines as that needs, and
	 * of the stage's own name where the artist's is empty. Its named elements are its letters in the order they are
	 * read, however the script runs. A letter that none of the typefaces has is left out.
	 */
	TSharedPtr<const FSvgDrawing> DrawingOf(FStringView Artist);
}

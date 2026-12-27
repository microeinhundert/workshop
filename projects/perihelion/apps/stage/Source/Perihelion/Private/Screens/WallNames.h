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
	 * The share of the ring's radius a name of a line or two reaches to.
	 */
	inline constexpr double InsideRing = 0.9;

	/**
	 * The largest radius of the ring round a name, in half the wall's height: its sides still stand on the wall.
	 */
	inline constexpr double WidestRing = 1.35;

	/**
	 * How far a name reaches in the widest ring: its many lines end round the whole rim, so they keep further from it.
	 */
	inline constexpr double WidestReach = 1.13;

	/**
	 * Half the most height a name takes about the star's middle: seen from the floor, the booth hides the wall's foot.
	 */
	inline constexpr double MostHalfHeight = 0.62;

	/**
	 * The drawing of an artist's name as it is written, its middle in the drawing's, as large as the ring round it
	 * takes, on as many lines as that needs, and of the stage's own name where the artist's is empty. Its named
	 * elements are its letters in the order they are read, however the script runs. A letter that none of the
	 * typefaces has is left out.
	 */
	TSharedPtr<const FSvgDrawing> DrawingOf(FStringView Artist);

	/**
	 * The radius of the ring that stands round a name's drawing, in half the wall's height: the eclipse's own
	 * (`Eclipse::RingRadius`), or wider where the name asks for it.
	 */
	double RingRound(const FSvgDrawing& Name);
}

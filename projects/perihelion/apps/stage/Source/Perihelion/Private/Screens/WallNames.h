#pragma once

#include <atomic>

#include "CoreMinimal.h"

#include "Backdrop.h"

namespace Perihelion
{
	class FLetterOutlines;
	struct FSvgDrawing;

	/**
	 * A name ready to be shown on the LED wall.
	 */
	struct FWallName
	{
		/**
		 * Its letters.
		 */
		TSharedPtr<const FSvgDrawing> Drawing;

		/**
		 * The radius of the ring that stands round it, in half the wall's height: the eclipse's own
		 * (`Eclipse::RingRadius`), or wider where the name asks for it.
		 */
		double Ring = 0.0;
	};
}

/**
 * A name as the LED wall shows it in the opening: a drawing of its letters' outlines, so it is as sharp at every size
 * as any other drawing.
 */
namespace Perihelion::WallNames
{
	/**
	 * The longest name an artist may have, characters of its composed form (`WrittenText::Composed`).
	 */
	inline constexpr int32 Longest = 120;

	/**
	 * Why a text may not be an artist's name, as words to go on with after what holds it; none where it may. Its
	 * composed form has 1 to `Longest` characters, and there is something to see among them.
	 */
	TOptional<FString> WhyNoName(FStringView Text);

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
	 * The most em a name is set in, in half the wall's height: what a name of two short words comes out at in the
	 * eclipse's own ring ("Nova Kestrel"). So a name of one small sign is as small as it is beside others, and no shape
	 * that fills the ring.
	 */
	inline constexpr double LargestEm = 0.5126;

	/**
	 * The typefaces of the names (`Typefaces::All`), opened together. They are opened and let go on the game thread,
	 * and one thread at a time may read them.
	 */
	class FNameTypefaces : public FNoncopyable
	{
	public:
		/**
		 * Opens them.
		 */
		FNameTypefaces();

		/**
		 * Lets them go.
		 */
		~FNameTypefaces();

		/**
		 * The first that has a letter, a place in `Typefaces::All`; none where no typeface has it.
		 */
		TOptional<int32> Of(FStringView Letter) const;

		/**
		 * The letters of the one at a place.
		 */
		const FLetterOutlines& At(int32 Place) const;

	private:
		/**
		 * The typefaces, in the order of `Typefaces::All`.
		 */
		TArray<TUniquePtr<FLetterOutlines>> Outlines;
	};

	/**
	 * An artist's name as it is written, its middle in the drawing's, as large as the ring round it takes and
	 * `LargestEm` allows, on as many lines as that needs. The drawing's named elements are its letters in the order
	 * they are read, however the script runs. A letter that none of the typefaces has is left out, and there is no name
	 * where nothing is left or the work is given up. Any thread may ask.
	 */
	TSharedPtr<const FWallName> NameOf(FStringView Artist, const FNameTypefaces& Typefaces, const std::atomic<bool>& bIsGivenUp);
}

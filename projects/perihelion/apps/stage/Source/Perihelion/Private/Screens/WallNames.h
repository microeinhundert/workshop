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
		 * Half its width and its height, in half the wall's height.
		 */
		FVector2D Half = FVector2D::ZeroVector;
	};
}

/**
 * A name as the LED wall shows it in the opening: a drawing of its
 * letters' outlines, so it is as sharp at every size as any other drawing.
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
	 * The share of the wall's width a name fills, right across the ring. It leaves the room that the name grows into.
	 */
	inline constexpr double WidestShare = 0.945;

	/**
	 * Half the most height a name takes about the wall's middle: the performer's
	 * head hides what lies lower from In crowd, the lowest View, once it has grown.
	 */
	inline constexpr double MostHalfHeight = 0.47;

	/**
	 * The most em a name is set in, in half the wall's height, so that a name of one
	 * small sign is as small as it is beside others, and no shape that fills the wall.
	 */
	inline constexpr double LargestEm = 0.72;

	/**
	 * The typefaces of the names (`Typefaces::All`), opened together. They are
	 * opened and let go on the game thread, and one thread at a time may read them.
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
	 * An artist's name in capitals, its middle in the drawing's, as wide as the wall takes and `LargestEm` allows, on
	 * one line wherever that leaves its letters large enough to read from the hall's end. The drawing's named elements
	 * are its letters in the order they are read, however the script runs. A letter that none of the typefaces has is
	 * left out, and there is no name where nothing is left or the work is given up. Any thread may ask.
	 */
	TSharedPtr<const FWallName> NameOf(FStringView Artist, const FNameTypefaces& Typefaces, const std::atomic<bool>& bIsGivenUp);
}

#pragma once

#include "CoreMinimal.h"
#include "UObject/StrongObjectPtr.h"

#include "Svg/SvgPicture.h"
#include "Typefaces.h"

class UFontFace;

namespace Perihelion
{
	/**
	 * A letter as a typeface draws it in its place on a line: one
	 * that others join to it, or that carries marks, comes as one.
	 */
	struct FLetterOutline
	{
		/**
		 * Where in the text its first character stands.
		 */
		int32 Index = 0;

		/**
		 * Its paths, the line's start at 0 and the line's foot at height 0, in ems.
		 */
		TArray<FSvgContour> Contours;

		/**
		 * Moves it along the line, ems, and up from its foot.
		 */
		void Move(const FVector2D& By);

		/**
		 * Its paths as straight stretches, each from a point to the next, a curve in enough of them to be measured by.
		 */
		TArray<TPair<FVector2D, FVector2D>> Stretches() const;
	};

	/**
	 * A stretch of text of one script, one direction and one typeface.
	 */
	struct FLetterRun
	{
		/**
		 * Where in the text it begins.
		 */
		int32 Index = 0;

		/**
		 * How many characters it has.
		 */
		int32 Length = 0;

		/**
		 * Whether it is read from right to left.
		 */
		bool bIsRightToLeft = false;
	};

	/**
	 * A typeface's letters as outlines: set by HarfBuzz, joined,
	 * marked and spaced as their script has it, and drawn by FreeType.
	 */
	class FLetterOutlines
	{
	public:
		/**
		 * The letters of a typeface the Generator brought in;
		 * none, with an error in the log, where its asset is not there.
		 */
		explicit FLetterOutlines(const Typefaces::FTypeface& Typeface);

		/**
		 * One reader for each typeface: what it holds is freed once.
		 */
		FLetterOutlines(const FLetterOutlines&) = delete;

		/**
		 * Not assigned, for the same reason.
		 */
		FLetterOutlines& operator=(const FLetterOutlines&) = delete;

		/**
		 * Frees the typeface.
		 */
		~FLetterOutlines();

		/**
		 * Whether the typeface has every character of a letter, of which those that show nothing need none.
		 */
		bool Has(FStringView Letter) const;

		/**
		 * Adds the outlines of a run of a text behind a place on the line, ems, each
		 * clear of the letter before it, and gives the place the next run stands at.
		 */
		double Append(TArray<FLetterOutline>& Letters, FStringView Text, const FLetterRun& Run, double Place) const;

		/**
		 * A number for the script of a letter, the same for two letters of one
		 * script; 0 for one that goes with any, as a digit or a point does.
		 */
		static uint32 ScriptOf(FStringView Letter);

	private:
		struct FFont;

		/**
		 * The asset, whose bytes the handles read.
		 */
		TStrongObjectPtr<UFontFace> Face;

		/**
		 * The handles, null where the asset is not there.
		 */
		TUniquePtr<FFont> Font;

		/**
		 * How much further apart than their own spacing the letters stand, ems.
		 */
		double Tracking = 0.0;

		/**
		 * The least that stands clear between two of them, ems.
		 */
		double Clear = 0.0;
	};
}

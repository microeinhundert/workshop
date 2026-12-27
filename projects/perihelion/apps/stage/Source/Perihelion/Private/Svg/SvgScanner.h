#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * Whether a character is white space, to XML and to the values and styles within it. CSS and SVG know the form feed
	 * too, which no XML may hold.
	 */
	bool IsSpace(TCHAR Character);

	/**
	 * Reads the numbers and words of an attribute's value from its start to its end. It never reads past the end, and
	 * every number it gives is finite.
	 */
	class FSvgScanner
	{
	public:
		/**
		 * A scanner at the start of a value, which outlives it.
		 */
		explicit FSvgScanner(const FStringView ItsText) : Text(ItsText)
		{
		}

		/**
		 * Whether the value has been read to its end.
		 */
		bool IsAtEnd() const
		{
			return Next >= Text.Len();
		}

		/**
		 * The next character, 0 at the end.
		 */
		TCHAR Peek() const
		{
			return IsAtEnd() ? TEXT('\0') : Text[Next];
		}

		/**
		 * Goes on past white space.
		 */
		void SkipSpace();

		/**
		 * Goes on past white space and at most one comma in it.
		 */
		void SkipComma();

		/**
		 * Goes on past a character where it comes next.
		 */
		bool Skip(TCHAR Character);

		/**
		 * Reads a number. Unset where none stands here, and for one that is not finite.
		 */
		TOptional<double> Number();

		/**
		 * Reads one of a path's arc flags, 0 or 1, which may stand without anything between.
		 */
		TOptional<bool> Flag();

		/**
		 * Reads letters, digits, `-` and `_`, empty where none stand here.
		 */
		FStringView Word();

		/**
		 * Reads up to a character, which is left to read, or to the end.
		 */
		FStringView Until(TCHAR Character);

	private:
		/**
		 * The value.
		 */
		FStringView Text;

		/**
		 * The character that is read next.
		 */
		int32 Next = 0;
	};

	/**
	 * The length a whole value gives, in the drawing's own units: a number, one in a unit of CSS with a fixed size, or
	 * a share in a hundred of a whole. Unset for any other value.
	 */
	TOptional<double> LengthOf(FStringView Text, double Whole);

	/**
	 * The number or the share in a hundred a whole value gives. Unset for any other value.
	 */
	TOptional<double> ShareOf(FStringView Text);

	/**
	 * A text without the white space round it.
	 */
	FStringView TrimmedOf(FStringView Text);

	/**
	 * A text in small letters.
	 */
	FString SmallOf(FStringView Text);
}

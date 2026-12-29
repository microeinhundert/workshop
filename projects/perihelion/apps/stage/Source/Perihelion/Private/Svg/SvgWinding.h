#pragma once

#include "Svg/SvgPart.h"

namespace Perihelion
{
	/**
	 * Squares side by side over a drawing, row by row from the lowest.
	 */
	struct FSvgRaster
	{
		/**
		 * The lower left corner.
		 */
		FVector2D Corner = FVector2D(0.0, 0.0);

		/**
		 * The side of a square.
		 */
		double Size = 1.0;

		/**
		 * How many squares it has across.
		 */
		int32 Across = 0;

		/**
		 * How many it has up.
		 */
		int32 Up = 0;

		/**
		 * How many it has.
		 */
		int32 Count() const
		{
			return Across * Up;
		}

		/**
		 * The lower left corner of a square.
		 */
		FVector2D LowOf(const int32 Square) const
		{
			const int32 Row = Square / Across;

			return Corner + Size * FVector2D(Square % Across, Row);
		}

		/**
		 * The middle of a square.
		 */
		FVector2D MiddleOf(const int32 Square) const
		{
			return LowOf(Square) + FVector2D(0.5 * Size, 0.5 * Size);
		}
	};

	/**
	 * How often a surface's edge winds round the middle of every square.
	 */
	TArray<int32> WindingsOf(const FSvgPart& Part, const FSvgRaster& Raster);

	/**
	 * By how much a surface's edge changes the winding from one point to another, counted as `WindingsOf` counts.
	 */
	int32 TurnBetween(const FVector2D& First, const FVector2D& Second, const FSvgPiece& Piece);

	/**
	 * Whether what a surface's edge winds round so often is within it:
	 * where it winds round at all, or round an odd number of times.
	 */
	bool IsWithin(int32 Winding, bool bIsEvenOdd);

	/**
	 * How far a point is from a straight line between two others, and where on it the nearest place is, 0 to 1.
	 */
	struct FSvgNearest
	{
		/**
		 * The nearest place of a piece to a point.
		 */
		FSvgNearest(const FVector2D& Point, const FVector2D& From, const FVector2D& To);

		/**
		 * Where along it that lies.
		 */
		double Share = 0.0;

		/**
		 * How far it is.
		 */
		double Distance = 0.0;
	};
}

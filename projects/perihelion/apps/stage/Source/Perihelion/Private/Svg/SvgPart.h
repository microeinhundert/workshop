#pragma once

#include "Svg/SvgText.h"

namespace Perihelion
{
	/**
	 * A straight piece of a part while its drawing is being made.
	 */
	struct FSvgPiece
	{
		/**
		 * The piece as the shaders read it.
		 */
		ScreenText::FStageDrawingSegment Segment{};

		/**
		 * Which of its shape's paths it belongs to.
		 */
		int32 Contour = 0;

		/**
		 * How far from it the line it belongs to may reach, in the drawing's space, 0 for a surface's edge.
		 */
		double Reach = 0.0;
	};

	/**
	 * A surface or a line while its drawing is being made.
	 */
	struct FSvgPart
	{
		/**
		 * The part as the shaders read it.
		 */
		ScreenText::FStageDrawingPart Part{};

		/**
		 * Its pieces.
		 */
		TArray<FSvgPiece> Pieces;

		/**
		 * Half a line's width in the drawing's space, 0 for a surface.
		 */
		double Wide = 0.0;
	};

	/**
	 * A point as the shaders have it.
	 */
	inline ScreenText::float2 TextOf(const FVector2D& Point)
	{
		return {Point.X, Point.Y};
	}

	/**
	 * A point of the shaders' as the C++ reckons with it.
	 */
	inline FVector2D PointOf(const ScreenText::float2& Point)
	{
		return FVector2D(Point.x, Point.y);
	}

	/**
	 * How far a second way lies to the left of a first, times both lengths.
	 */
	inline double LeftOf(const FVector2D& First, const FVector2D& Second)
	{
		return First.X * Second.Y - First.Y * Second.X;
	}
}

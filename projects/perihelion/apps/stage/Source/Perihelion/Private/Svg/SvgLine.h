#pragma once

#include "Svg/SvgLimits.h"
#include "Svg/SvgPicture.h"

namespace Perihelion
{
	/**
	 * A point of a path that is cut into straight steps.
	 */
	struct FSvgLinePoint
	{
		/**
		 * Where it lies, in the space its shape is written in.
		 */
		FVector2D Place = FVector2D(0.0, 0.0);

		/**
		 * Whether the path may turn there: a point within a curve only bends it.
		 */
		bool bIsCorner = true;
	};

	/**
	 * A path as straight steps, no two points that follow each other alike.
	 */
	struct FSvgLine
	{
		/**
		 * Its points; of a closed one the last leads back to the first.
		 */
		TArray<FSvgLinePoint> Points;

		/**
		 * Whether it closes.
		 */
		bool bIsClosed = false;
	};

	/**
	 * How finely paths are cut.
	 */
	struct FSvgFineness
	{
		/**
		 * How far a step may leave its curve, in the drawing's space.
		 */
		double Tolerance = 0.0;

		/**
		 * The most two steps of one curve may turn against each other, radians: a wide line's edge turns with them.
		 */
		double MostTurn = 0.0;
	};

	/**
	 * What is left to a drawing's paths, all of them together: what bounds the time and the memory they take before any
	 * is drawn. Below 0 once one has asked for more.
	 */
	struct FSvgLineBudget
	{
		/**
		 * The points they may have.
		 */
		int32 Points = SvgLimits::Segments;

		/**
		 * The steps their curves may be cut into, of which those too short to be told apart leave no point.
		 */
		int32 Steps = 8 * SvgLimits::Segments;

		/**
		 * How often an edge of a surface may be held against another, to find where they cross and what lies inside.
		 */
		int32 Pairs = 16 * 1024 * 1024;

		/**
		 * Whether a path has asked for more than was left.
		 */
		bool IsSpent() const
		{
			return Points < 0 || Steps < 0 || Pairs < 0;
		}
	};

	/**
	 * Cuts a path into straight steps. What takes its space to the drawing's says how large it is there. Unset as soon
	 * as it takes more than is left.
	 */
	TOptional<FSvgLine> LineOf(const FSvgContour& Contour, const FSvgMatrix& Matrix, const FSvgFineness& Fineness, FSvgLineBudget& Left);
}

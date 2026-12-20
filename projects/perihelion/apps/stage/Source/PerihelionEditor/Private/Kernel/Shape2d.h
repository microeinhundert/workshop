#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * A closed 2D outline as three.js's `Shape` draws it (r179): lines, quadratic and cubic Bézier curves from the current point, closed by a line back to the start. Holes, arcs and splines are
	 * left out, since the original's one shape (`precisionUnit`'s fork arm, line 336) uses none.
	 */
	class FShape2d
	{
	public:
		/** Starts the outline at a point. */
		FShape2d& MoveTo(double X, double Y);

		/** Draws a straight line to a point. */
		FShape2d& LineTo(double X, double Y);

		/** Draws a quadratic Bézier curve through a control point to a point. */
		FShape2d& QuadraticCurveTo(double ControlX, double ControlY, double X, double Y);

		/** Draws a cubic Bézier curve through two control points to a point. */
		FShape2d& BezierCurveTo(double FirstControlX, double FirstControlY, double SecondControlX, double SecondControlY, double X, double Y);

		/** Closes the outline with a line back to its start, where it does not end there already. */
		FShape2d& ClosePath();

		/** The outline's points, each curve divided into the given segments and each line kept whole, consecutive repeats dropped (three.js's `extractPoints(divisions).shape`). */
		TArray<FVector2D> ExtractPoints(int32 Divisions) const;

	private:
		/** One piece of the outline: a line (two points), a quadratic (three) or a cubic (four) curve. */
		struct FCurve
		{
			TArray<FVector2D> Points;

			/** The point at a parameter from 0 to 1. */
			FVector2D GetPoint(double Parameter) const;
		};

		TArray<FCurve> Curves;

		FVector2D CurrentPoint = FVector2D::ZeroVector;
	};
}

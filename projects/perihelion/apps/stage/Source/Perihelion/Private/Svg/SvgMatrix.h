#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * What takes a point of a plane to another: turned, sized, leant and moved, as an SVG's `transform` does.
	 */
	struct FSvgMatrix
	{
		/**
		 * Where a step across leads.
		 */
		FVector2D Across = FVector2D(1.0, 0.0);

		/**
		 * Where a step along the second axis leads.
		 */
		FVector2D Along = FVector2D(0.0, 1.0);

		/**
		 * Where the origin lies.
		 */
		FVector2D Origin = FVector2D(0.0, 0.0);

		/**
		 * Where a way leads.
		 */
		FVector2D Turned(const FVector2D& Way) const
		{
			return FVector2D(Way.X * Across.X + Way.Y * Along.X, Way.X * Across.Y + Way.Y * Along.Y);
		}

		/**
		 * Where a point lies.
		 */
		FVector2D Placed(const FVector2D& Point) const
		{
			return Turned(Point) + Origin;
		}

		/**
		 * The matrix that takes a point through another one first and then through this.
		 */
		FSvgMatrix After(const FSvgMatrix& First) const
		{
			return {.Across = Turned(First.Across), .Along = Turned(First.Along), .Origin = Placed(First.Origin)};
		}

		/**
		 * How many times as large it makes an area, below 0 where it mirrors.
		 */
		double Area() const
		{
			return Across.X * Along.Y - Across.Y * Along.X;
		}

		/**
		 * The most it lengthens a way.
		 */
		double Most() const
		{
			const double Sum = Across.X * Across.X + Across.Y * Across.Y + Along.X * Along.X + Along.Y * Along.Y;
			const double Whole = Area();

			return FMath::Sqrt(0.5 * (Sum + FMath::Sqrt(FMath::Max(Sum * Sum - 4.0 * Whole * Whole, 0.0))));
		}

		/**
		 * What takes every point back: only for a matrix whose area is not 0.
		 */
		FSvgMatrix Inverse() const
		{
			const double Shrunk = 1.0 / Area();
			FSvgMatrix Back{.Across = FVector2D(Shrunk * Along.Y, -Shrunk * Across.Y), .Along = FVector2D(-Shrunk * Along.X, Shrunk * Across.X)};
			Back.Origin = Back.Turned(FVector2D(-Origin.X, -Origin.Y));

			return Back;
		}

		/**
		 * Whether every number of it is one, and it leaves an area an area.
		 */
		bool IsUsable() const
		{
			const double Whole = FMath::Abs(Area());

			return FMath::IsFinite(Origin.X) && FMath::IsFinite(Origin.Y) && FMath::IsFinite(Whole) && Whole > 1e-18 && Whole < 1e18;
		}
	};
}

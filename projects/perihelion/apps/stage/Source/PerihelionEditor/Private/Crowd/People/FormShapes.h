#pragma once

#include "CoreMinimal.h"

/**
 * The shapes a person's form is modelled from: each says how far a point lies outside a simple solid (negative
 * inside), centimetres, near enough to the true distance for the surface at 0 to be meshed by the engine's marching
 * cubes, and the ways two such solids flow into each other as flesh does.
 */
namespace Perihelion::FormShapes
{
	/**
	 * The distance to a ball.
	 */
	inline double Ball(const FVector& Point, const FVector& Centre, const double Radius)
	{
		return FVector::Distance(Point, Centre) - Radius;
	}

	/**
	 * The distance to an ellipsoid along the axes, by the first-order estimate: exact on the surface, close near it.
	 */
	inline double Ellipsoid(const FVector& Point, const FVector& Centre, const FVector& Radii)
	{
		const FVector Scaled = (Point - Centre) / Radii;
		const double Length = Scaled.Size();
		const double Slope = (Scaled / Radii).Size();

		return Slope > 1e-6 ? Length * (Length - 1.0) / Slope : -FMath::Min3(Radii.X, Radii.Y, Radii.Z);
	}

	/**
	 * How far along a segment the point nearest to another lies, 0 to 1.
	 */
	inline double Along(const FVector& Point, const FVector& Start, const FVector& End)
	{
		const FVector Way = End - Start;

		return FMath::Clamp(FVector::DotProduct(Point - Start, Way) / Way.SizeSquared(), 0.0, 1.0);
	}

	/**
	 * The distance to a limb: a round bar from one point to another, its radius running from the first's to the
	 * second's.
	 */
	inline double Limb(const FVector& Point, const FVector& Start, const FVector& End, const double StartRadius, const double EndRadius)
	{
		const double Share = Along(Point, Start, End);

		return FVector::Distance(Point, Start + (End - Start) * Share) - FMath::Lerp(StartRadius, EndRadius, Share);
	}

	/**
	 * A point a chain runs through, with the chain's radius there, centimetres.
	 */
	struct FLink
	{
		/**
		 * The point.
		 */
		FVector At;

		/**
		 * The radius.
		 */
		double Radius = 1.0;
	};

	/**
	 * The distance to a chain: a round bar bent through points, its radius running from each to the next, so a limb
	 * keeps its thickness over a joint where two joined bars would swell.
	 */
	template <int32 Count> double Chain(const FVector& Point, const FLink (&Links)[Count])
	{
		double Distance = Limb(Point, Links[0].At, Links[1].At, Links[0].Radius, Links[1].Radius);

		for (int32 Link = 2; Link < Count; ++Link)
		{
			Distance = FMath::Min(Distance, Limb(Point, Links[Link - 1].At, Links[Link].At, Links[Link - 1].Radius, Links[Link].Radius));
		}

		return Distance;
	}

	/**
	 * Two solids joined, the seam between them filled over a width as muscle runs into muscle.
	 */
	inline double Join(const double First, const double Second, const double Width)
	{
		const double Overlap = FMath::Max(Width - FMath::Abs(First - Second), 0.0) / Width;

		return FMath::Min(First, Second) - Overlap * Overlap * Width * 0.25;
	}

	/**
	 * The first solid with the second hollowed out of it, the rim rounded over a width.
	 */
	inline double Hollow(const double Solid, const double Cut, const double Width)
	{
		return -Join(-Solid, Cut, Width);
	}

	/**
	 * What two solids share, the edge between their faces rounded over a width.
	 */
	inline double Within(const double First, const double Second, const double Width)
	{
		return -Join(-First, -Second, Width);
	}

	/**
	 * A soft bump: 1 at 0, falling away on both sides over a width.
	 */
	inline double Bump(const double Offset, const double Width)
	{
		return FMath::Exp(-FMath::Square(Offset / Width));
	}
}

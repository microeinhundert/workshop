#include "Score/OpeningCrossing.h"

#include "Score/Opening.h"

namespace Perihelion::Opening
{
	namespace
	{
		/**
		 * The Earth's radius as it covers the sun: a hair more than the sun's.
		 */
		constexpr double CoveringRadius = 0.725;

		/**
		 * How many times as large it is as it comes.
		 */
		constexpr double ComingSize = 4.6;

		/**
		 * The beats it takes from the cut until it stands before the sun, a fifth of a beat past the cut to the ring.
		 */
		constexpr double CoveringBeats = 10.4;
	}

	FEarth EarthAt(const double Beat)
	{
		const double Way = FMath::Clamp((Beat - CrossingBeat) / CoveringBeats, 0.0, 1.0);
		const double Radius = CoveringRadius * FMath::Lerp(ComingSize, 1.0, FMath::Pow(FMath::SmoothStep(0.12, 1.0, Way), 0.85));
		// Its leading edge is fast as it comes and slow as it covers the sun.
		const double Edge = FMath::Lerp(-6.2, 0.713, 1.0 - FMath::Pow(1.0 - Way, 1.75));

		return {.Centre = FVector2D(Edge - Radius, -0.2 * (Radius - CoveringRadius)), .Radius = Radius};
	}

	double SunShownAt(const double Beat)
	{
		const FEarth Earth = EarthAt(Beat);

		return FMath::Clamp((Earth.Centre.Size() - (Earth.Radius - SunRadius)) / (2.0 * SunRadius), 0.0, 1.0);
	}
}

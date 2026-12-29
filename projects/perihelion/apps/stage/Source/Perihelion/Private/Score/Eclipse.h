#pragma once

#include "CoreMinimal.h"

/**
 * The event the opening tells on the screens (`projects/perihelion/docs/design-sheet.md`, decision
 * 26): the hall falls toward a star, a dark world passes close, moves before the star and hides
 * it, and the star breaks free with the hit. Where everything in it stands is a pure function of
 * the opening's beat. Lengths are half the LED wall's height, places are counted from the star.
 */
namespace Perihelion::Eclipse
{
	/**
	 * Where the star stands in the picture: a little over the wall's
	 * middle, since the booth hides the wall's foot from the floor.
	 */
	inline const FVector2D Star(0.0, 0.08);

	/**
	 * The radius of the ring that stands on the wall while the star is hidden, where no name asks for a larger one.
	 */
	inline constexpr double RingRadius = 0.95;

	/**
	 * What stands where at one moment.
	 */
	struct FMoment
	{
		/**
		 * The star's radius.
		 */
		double StarRadius = 0.0;

		/**
		 * Where the body's centre stands.
		 */
		FVector2D Body = FVector2D::ZeroVector;

		/**
		 * The body's radius.
		 */
		double BodyRadius = 0.0;

		/**
		 * How far the front of the star's breaking free has come: nothing before the hit.
		 */
		double Front = 0.0;
	};

	/**
	 * One stroke of the heart the point of light beats like.
	 */
	struct FStroke
	{
		/**
		 * The beat it falls on.
		 */
		double Beat = 0.0;

		/**
		 * How strong it is, a share of the first stroke's.
		 */
		double Strength = 1.0;
	};

	/**
	 * Every stroke the point beats, in order: two every two beats, ever weaker as the fall begins, until the light no
	 * longer beats. What is heard of the heart keys to them, as the light does.
	 */
	TArray<FStroke> Strokes();

	/**
	 * What stands where at a beat of the opening, and of the show it led
	 * into while it rings on, with a ring of a radius round the name.
	 */
	FMoment At(double Beat, double Ring);

	/**
	 * How much light the star gives the hall at a beat, 0 to 1: more
	 * the nearer it is, and less the more of its face the body hides.
	 */
	double LightAt(double Beat);
}

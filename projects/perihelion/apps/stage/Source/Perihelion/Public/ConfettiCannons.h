#pragma once

#include "CoreMinimal.h"

/**
 * The confetti cannons under the roof's trusses and what they throw: twelve twin-barrelled single shots, loaded before
 * the show and fired together once. Positions are the stage plan's, metres, angles degrees. Where the figures come from
 * is in `projects/perihelion/docs/research/confetti.md`.
 */
namespace Perihelion::ConfettiCannons
{
	/**
	 * How many cannons hang under the roof.
	 */
	inline constexpr int32 CannonCount = 12;

	/**
	 * The barrels of one cannon.
	 */
	inline constexpr int32 BarrelCount = 2;

	/**
	 * How wide a barrel is inside, metres: a class between a small double barrel's 52 mm and an arena's largest shot,
	 * since each cannon carries a twelfth of the finale's paper.
	 */
	inline constexpr double Bore = 0.08;

	/**
	 * How long a barrel is, metres.
	 */
	inline constexpr double BarrelLength = 0.62;

	/**
	 * How far each barrel is turned out from the cannon's middle, degrees.
	 */
	inline constexpr double SplayDegrees = 10.0;

	/**
	 * How far below level the barrels aim, degrees: down the hall and over the heads, never at them.
	 */
	inline constexpr double DipDegrees = 20.0;

	/**
	 * How far under the middle of its truss's lower chords a cannon's barrels turn about, metres.
	 */
	inline constexpr double DropUnderChord = 0.34;

	/**
	 * How far off the cannon's middle each barrel lies at that point, metres.
	 */
	inline constexpr double BarrelOffset = 0.085;

	/**
	 * How far behind the muzzle that point is along the barrel, metres.
	 */
	inline constexpr double MuzzleAhead = 0.36;

	/**
	 * Every cannon: the middle of its truss's lower chords over it, row by row from the stage on, each row from the
	 * audience's left to its right. All aim down the hall.
	 */
	PERIHELION_API TConstArrayView<FVector> Cannons();

	/**
	 * A barrel: where its slug leaves it and which way.
	 */
	struct FBarrel
	{
		/**
		 * The middle of its muzzle.
		 */
		FVector Muzzle = FVector::ZeroVector;

		/**
		 * The way it aims, of unit length.
		 */
		FVector Aim = FVector::ZAxisVector;
	};

	/**
	 * One of a cannon's barrels, -1 for the audience's left and 1 for its right, from where the cannon hangs.
	 */
	PERIHELION_API FBarrel BarrelOf(double Side);

	/**
	 * Every barrel, cannon by cannon, as the shaders count them (`ConfettiLayout.ush`).
	 */
	PERIHELION_API TConstArrayView<FBarrel> Barrels();
}

#pragma once

#include "CoreMinimal.h"

/**
 * The stage's smoke machines, each class designed as its real one: what it puts out, how long it can, and what of it
 * the plume follows from (`SmokePlume`). A smoke machine's droplets are the hazers', a hundred to a thousand times as
 * many of them: it stands on the deck, and its smoke is thick enough to hide what is behind it. Where each figure comes
 * from is in `projects/perihelion/docs/research/smoke-machines.md`; lengths are metres, times seconds.
 */
namespace Perihelion::SmokeMachines
{
	/**
	 * The classes of machine on the stage.
	 */
	enum class EKind : uint8
	{
		/**
		 * A squat box that fires one narrow column straight up.
		 */
		VerticalFogger,

		/**
		 * A heat exchanger with a blower behind it in a touring case, which walks a slab of smoke across the deck.
		 */
		FanGenerator,

		/**
		 * The plain touring machine, a box with one nozzle, which throws its smoke across the stage.
		 */
		FogMachine,
	};

	/**
	 * What a class of machine puts out, and for how long.
	 */
	struct FPersonality
	{
		/**
		 * The width of its outlet.
		 */
		double OutletDiameterMetres = 0.0;

		/**
		 * How fast the smoke leaves it, metres a second.
		 */
		double ExitSpeed = 0.0;

		/**
		 * How much warmer than the hall it is once it has first mixed with the air, kelvin.
		 */
		double ExcessKelvin = 0.0;

		/**
		 * The fluid it turns to smoke at full output, grams a second.
		 */
		double FluidGramsPerSecond = 0.0;

		/**
		 * How long its smoke takes to dry to a third of its droplets: a column's fluid is sold to dissipate fast.
		 */
		double DryingSeconds = 0.0;

		/**
		 * The longest burst its heat exchanger holds at full output.
		 */
		double LongestBurstSeconds = 0.0;

		/**
		 * How long the exchanger then takes to come back to heat.
		 */
		double RecoverySeconds = 0.0;

		/**
		 * How high over the deck its outlet stands.
		 */
		double OutletHeightMetres = 0.0;

		/**
		 * How far in front of the middle of its foot the outlet stands, the way it blows.
		 */
		double OutletAheadMetres = 0.0;

		/**
		 * How steeply it blows, degrees over level: 90 is straight up.
		 */
		double ElevationDegrees = 0.0;
	};

	/**
	 * A class's figures.
	 */
	PERIHELION_API const FPersonality& PersonalityOf(EKind Kind);

	/**
	 * One machine where it stands.
	 */
	struct FMachine
	{
		/**
		 * Its class.
		 */
		EKind Kind = EKind::VerticalFogger;

		/**
		 * The middle of its foot, on the deck, metres in the stage plan.
		 */
		FVector Foot = FVector::ZeroVector;

		/**
		 * Which way its front looks, degrees from the audience toward the plan's +x.
		 */
		double YawDegrees = 0.0;

		/**
		 * Where its smoke comes out.
		 */
		PERIHELION_API FVector Outlet() const;

		/**
		 * The level way its front looks, of unit length.
		 */
		PERIHELION_API FVector Ahead() const;
	};
}

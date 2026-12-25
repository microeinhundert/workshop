#pragma once

#include "CoreMinimal.h"

#include "SmokeMachines.h"

namespace Perihelion
{
	struct FDeviceShot;
	struct FEffectDevicesState;
}

/**
 * A smoke machine's smoke in the hall's air as puffs, from the physics of a warm jet: the one description its picture,
 * the light that crosses it and the shadows it throws all read (`Shaders/StageSmokeField.ush`).
 *
 * It leaves as a jet, whose own push rules its first metres; its warmth then carries it, it swallows the hall's air
 * faster and slows, and where the warmer air under the roof holds it up it stops being a column and hangs as a cloud,
 * which the hall's eddies carry off and thin until it is haze. Where the pump stops, the smoke still in the jet thins
 * from the machine up: a wave that runs up the column at twice the smoke's own pace, behind which it takes in air three
 * times as fast. A burst is a closed function of its age, so a held moment shows what a played one does. Positions are
 * metres in the stage plan, times seconds, extinctions per metre.
 */
namespace Perihelion::SmokePlume
{
	/**
	 * How long the smoke can be told from the haze after it left the machine: the longest a puff lives.
	 */
	inline constexpr double HangingSeconds = 55.0;

	/**
	 * The smoke of a steady burst some way along its path, as it is over the plume's whole width.
	 */
	struct FStation
	{
		/**
		 * How far along the path it lies from the outlet.
		 */
		double Metres = 0.0;

		/**
		 * How long the smoke took to get there.
		 */
		double AgeSeconds = 0.0;

		/**
		 * How far ahead of the outlet it is, level.
		 */
		double Ahead = 0.0;

		/**
		 * How high over the outlet.
		 */
		double Up = 0.0;

		/**
		 * How fast it moves along the path, metres a second: half of what it does on the plume's axis.
		 */
		double Speed = 0.0;

		/**
		 * The plume's radius there, as if it ended at an edge.
		 */
		double Radius = 0.0;

		/**
		 * The air and smoke that pass there, cubic metres a second.
		 */
		double VolumeFlux = 0.0;

		/**
		 * The steepness of the path there: the sine of its angle over level.
		 */
		double Rise = 0.0;
	};

	/**
	 * A class of machine's steady burst from its outlet to where the smoke has spent its push and its warmth, station
	 * by station a few centimetres apart.
	 */
	PERIHELION_API TConstArrayView<FStation> PathOf(SmokeMachines::EKind Kind);

	/**
	 * A ball of smoke, drawn out along one axis, whose extinction falls from its middle as a Gaussian. The puffs of a
	 * burst overlap, so together they are the plume; those of one time hold more of it the older they are.
	 */
	struct FPuff
	{
		/**
		 * Its middle.
		 */
		FVector Middle = FVector::ZeroVector;

		/**
		 * The deviation of its Gaussian across its axis.
		 */
		double Across = 0.0;

		/**
		 * The axis, of unit length: the way the smoke flows, and upright once it hangs.
		 */
		FVector Axis = FVector::UpVector;

		/**
		 * The deviation along the axis.
		 */
		double Along = 0.0;

		/**
		 * The extinction at its middle.
		 */
		double Extinction = 0.0;

		/**
		 * How long ago it left the machine.
		 */
		double AgeSeconds = 0.0;

		/**
		 * How far the hall's eddies have torn it, from 0, a dense body with lobes for an edge, to 1, threads and
		 * hollows.
		 */
		double Torn = 0.0;

		/**
		 * Which pattern of lobes its smoke is rolled up into, a number in [0, 1): puffs that stand in for one stream
		 * share one, so the lobes run on from each to the next.
		 */
		double Pattern = 0.0;

		/**
		 * How far along that pattern the puff lies, in its deviations.
		 */
		double Passed = 0.0;
	};

	/**
	 * The smoke one machine has in the air from one burst: none before it fired and once it has thinned to haze.
	 * `Place` is which of the stage's machines it is.
	 */
	PERIHELION_API TArray<FPuff> PuffsOf(const SmokeMachines::FMachine& Machine, int32 Place, const FDeviceShot& Shot);

	/**
	 * All the smoke in the air, every machine's latest burst and the one before.
	 */
	PERIHELION_API TArray<FPuff> SmokeIn(const FEffectDevicesState& Devices);

	/**
	 * How long after a burst began its smoke is in the air.
	 */
	PERIHELION_API double VisibleSeconds(const FDeviceShot& Shot);

	/**
	 * The smoke's extinction at a point.
	 */
	PERIHELION_API double ExtinctionAt(TConstArrayView<FPuff> Puffs, const FVector& Point);

	/**
	 * The area a puff's droplets block in all, square metres: its extinction over its volume.
	 */
	PERIHELION_API double BlockedSquareMetres(const FPuff& Puff);

	/**
	 * The optical depth of the smoke between two points, as -ln of what passes straight through.
	 */
	PERIHELION_API double DepthBetween(TConstArrayView<FPuff> Puffs, const FVector& From, const FVector& To);
}

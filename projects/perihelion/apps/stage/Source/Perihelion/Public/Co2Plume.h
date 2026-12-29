#pragma once

#include "CoreMinimal.h"

#include "EffectDevices.h"

/**
 * A CO2 jet's plume as puffs of fog, from the jet's physics (`EffectDevices::Co2Jet`): the one description
 * its Niagara system draws and the block a beam reads (`PlumeBlock`) is fitted to, so the fog a beam
 * lights is the fog the jet shows. The valve lets out two streams of puffs that share one mass of snow:
 * - The stem: small, fast puffs drawn out along their flight, which make the hard
 *   white column. They hand their snow over to the head as the air stops them.
 * - The head: large puffs, thrown over a wider cone to uneven heights, which take the
 *   snow over where the column stalls, bloom, and hang and sink until the snow is gone.
 * Lengths are metres and times seconds; a puff's place and size are a closed function of its age.
 */
namespace Perihelion::Co2Plume
{
	/**
	 * The range a puff draws one of its numbers from, as shares of the personality's.
	 */
	struct FShareRange
	{
		/**
		 * The least share a puff draws.
		 */
		double Low = 1.0;

		/**
		 * The greatest share a puff draws.
		 */
		double High = 1.0;

		/**
		 * The share a puff draws on average.
		 */
		constexpr double Middle() const
		{
			return (Low + High) / 2.0;
		}
	};

	/**
	 * How large a puff is against the mean its stream's model gives:
	 * eddies of every size, so no two lumps of a plume are alike.
	 */
	inline constexpr FShareRange SizeShares = {.Low = 0.6, .High = 1.4};

	/**
	 * One of the plume's two streams of puffs.
	 */
	struct FPuffStream
	{
		/**
		 * How many puffs the open valve lets out a second: enough that they
		 * overlap into one body, and no more, since each is drawn over the others.
		 */
		double PuffsPerSecond = 0.0;

		/**
		 * The full angle of the cone its puffs leave the nozzle in, degrees.
		 */
		double ConeDegrees = 0.0;

		/**
		 * The shares of the jet's exit speed its puffs leave at, which spread them over the heights they stall at.
		 */
		FShareRange SpeedShares;

		/**
		 * How long a puff lives, seconds.
		 */
		double LifeSeconds = 0.0;

		/**
		 * How many times as long as it is wide a puff leaves the nozzle: the fog
		 * of one moment, drawn out by its speed. It rounds as the air slows it.
		 */
		double NozzleStretch = 1.0;

		/**
		 * Whether this is the head's stream, which takes over the snow the stem's hands on.
		 */
		bool bIsHead = false;
	};

	/**
	 * The ages between which the column's fog hands its snow to the head's, seconds: from where the air has taken two
	 * thirds of its speed until it has taken all but a fifteenth.
	 */
	inline constexpr FShareRange StallingSeconds = {.Low = 0.2, .High = 0.45};

	/**
	 * The column's puffs.
	 */
	inline constexpr FPuffStream Stem = {
		.PuffsPerSecond = 300.0,
		.ConeDegrees = EffectDevices::Co2Jet.StemConeDegrees,
		.SpeedShares = {.Low = 0.7, .High = 1.05},
		.LifeSeconds = StallingSeconds.High,
		.NozzleStretch = 2.6,
		.bIsHead = false,
	};

	/**
	 * The head's puffs, and the cloud's once the valve has closed.
	 */
	inline constexpr FPuffStream Head = {
		.PuffsPerSecond = 60.0,
		.ConeDegrees = EffectDevices::Co2Jet.HeadConeDegrees,
		.SpeedShares = {.Low = 0.55, .High = 1.05},
		.LifeSeconds = EffectDevices::Co2Jet.LingerSeconds,
		.NozzleStretch = 1.0,
		.bIsHead = true,
	};

	/**
	 * One puff of a stream at an age since it left the nozzle, as the stream's puffs are on average. It
	 * is a ball, stretched along its flight, whose extinction falls as (1 - r² / R²)² from its centre. It
	 * carries its share of the snow, so its extinction falls as its volume grows and as its snow goes.
	 */
	struct FPuff
	{
		/**
		 * Its height over the outlet, metres.
		 */
		double HeightMetres = 0.0;

		/**
		 * How fast it rises, metres a second: negative once it sinks.
		 */
		double RiseSpeed = 0.0;

		/**
		 * Its radius across its flight, metres.
		 */
		double RadiusMetres = 0.0;

		/**
		 * How many times as long as it is wide it is.
		 */
		double Stretch = 1.0;

		/**
		 * The share of its snow that has not yet sublimed, 1 to 0:
		 * as it falls the puff tears, its thin places drying first.
		 */
		double SnowLeft = 1.0;

		/**
		 * How much it hides in all, square metres: its extinction over its volume, the area its snow blocks.
		 */
		double HiddenSquareMetres = 0.0;

		/**
		 * Its extinction at its centre, per metre.
		 */
		double Extinction = 0.0;
	};

	/**
	 * A stream's puff at an age, seconds.
	 */
	PERIHELION_API FPuff PuffAt(const FPuffStream& Stream, double AgeSeconds);

	/**
	 * The area of white the open valve lets out a second, square metres:
	 * the snow a second of liquid makes, times what a kilogram of it hides.
	 */
	PERIHELION_API double HiddenSquareMetresPerSecond();
}

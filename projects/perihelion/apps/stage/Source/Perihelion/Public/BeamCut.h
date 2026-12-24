#pragma once

#include "CoreMinimal.h"

#include "PlumeBlock.h"
#include "RigLights.h"
#include "SmokePlume.h"

/**
 * What the CO2 jets' fog and the smoke machines' smoke take out of a head's beam that crosses them.
 *
 * The fog that scatters a beam's light (`Shaders/StageJet.ush`) no longer lets it on, so behind a plume the shaft and
 * the pool it lands in are darker by what the plume took. A beam is cut as a whole, by the mean over its field: a plume
 * is a few metres across, wider than most beams where they meet it. Distances are metres along the beam's axis from its
 * apex.
 */
namespace Perihelion::BeamCut
{
	/**
	 * What a beam loses, and where.
	 */
	struct FBeamCut
	{
		/**
		 * Where the first plume begins to take light, metres from the beam's apex.
		 */
		double From = 0.0;

		/**
		 * Where the last has taken its share.
		 */
		double To = 0.0;

		/**
		 * The share of the light that passes them all: 1 for a beam that meets none.
		 */
		double Passes = 1.0;

		/**
		 * Whether two beams lose the same in the same place.
		 */
		bool operator==(const FBeamCut& Other) const = default;
	};

	/**
	 * What the plumes that stand in the air take out of a beam.
	 */
	PERIHELION_API FBeamCut CutBy(TConstArrayView<PlumeBlock::FPlume> Plumes, const RigLights::FHeadBeam& Beam);

	/**
	 * A stretch of the smoke machines' smoke with the ball it fits in, so that a beam that passes it is known to at
	 * once.
	 */
	struct FSmokeCloud
	{
		/**
		 * The ball.
		 */
		FSphere Bounds = FSphere(ForceInit);

		/**
		 * Its puffs.
		 */
		TArray<SmokePlume::FPuff> Puffs;
	};

	/**
	 * A frame's smoke in stretches, for the beams of the frame to be held against. The hand's width of it right over a
	 * machine's outlet is left out: no beam loses anything there that its pool would show.
	 */
	PERIHELION_API TArray<FSmokeCloud> CloudsOf(TConstArrayView<SmokePlume::FPuff> Smoke);

	/**
	 * The share of a beam's light that the smoke lets through to where its pool lands, as a mean over its field. The
	 * shaft on the way there is dimmed ray by ray (`Shaders/StageSmoke.ush`).
	 */
	PERIHELION_API double PassesSmoke(TConstArrayView<FSmokeCloud> Clouds, const RigLights::FHeadBeam& Beam);
}

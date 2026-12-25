#pragma once

#include "CoreMinimal.h"

#include "Kernel/PlanModel.h"

/**
 * The booth set on its platform behind the fascia, in the stage plan's axes, metres.
 */
namespace Perihelion::BoothMeshes
{
	/**
	 * The material ids of `BoothBlocks`.
	 */
	enum class EBoothBlockSurface : uint8
	{
		/**
		 * Every face but the top, near-black.
		 */
		Black,

		/**
		 * The top faces: the shaded desk.
		 */
		Worktop,
	};

	/**
	 * A player around its own origin: a bevelled chassis with a platter, pads, knobs, a pitch fader and a screen facing
	 * the operator (-z).
	 */
	FPlanModel Player();

	/**
	 * The red anodised side rails and front bar an outer player wears.
	 */
	FPlanModel PlayerRails();

	/**
	 * A near-field cabinet: two woofer grilles and a flared waveguide toward -z, trimmed cheeks and side handles.
	 */
	FPlanModel MonitorCabinet();

	/**
	 * The booth's one-off pieces in the plan's world: the console with its leads to the players, the desk's edge rail,
	 * both monitor stacks' saddles, straps and leads, and the operator's accessories with a handheld mic on its rest
	 * and a bottle.
	 */
	FPlanModel Booth();

	/**
	 * The booth's box and the desk's top: black on every face but the tops, which the worktop shades
	 * (`EBoothBlockSurface`).
	 */
	FPlanModel BoothBlocks();

	/**
	 * The cloth skirt hung under the desk's operator edge: a gathered drape with folds, two-sided; drawn with one
	 * material, id 0.
	 */
	FPlanModel Skirt();
}

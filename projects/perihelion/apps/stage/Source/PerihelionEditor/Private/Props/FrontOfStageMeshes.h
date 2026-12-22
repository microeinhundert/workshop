#pragma once

#include "CoreMinimal.h"

#include "Kernel/PlanModel.h"

/**
 * The front of the stage and its rear risers, in the stage plan's axes, metres.
 */
namespace Perihelion::FrontOfStageMeshes
{
	/**
	 * A pit unit standing on the origin: a bevelled cabinet with two grilles toward the audience (+z), corner guards
	 * and a lid.
	 */
	FPlanModel PitUnit();

	/**
	 * A barricade section standing on the origin: a perforated panel between two posts, a round top rail and a braced
	 * foot toward the stage (-z).
	 */
	FPlanModel Barricade();

	/**
	 * The two cable leads and the junction box of one apron slot, at the slot's x = 0, in the plan's heights and
	 * depths.
	 */
	FPlanModel ApronLead();

	/**
	 * The front of the stage's one-off pieces in the plan's world: the frame and trim around the booth's fascia panel,
	 * the four signal looms along the apron, the two stairs to the booth's platform, the risers' tiers and the deck's
	 * edge rods with their markers.
	 */
	FPlanModel FrontOfStage();

	/**
	 * The black strips under the risers' edge lights, in the plan's world; drawn with one material, id 0.
	 */
	FPlanModel RiserTrim();

	/**
	 * The risers' edge lights: emissive strips facing the audience, in the plan's world; drawn with one material, id 0.
	 */
	FPlanModel RiserEdgeLights();
}

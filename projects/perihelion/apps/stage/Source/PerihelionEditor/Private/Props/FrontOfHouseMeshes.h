#pragma once

#include "CoreMinimal.h"

#include "Kernel/PlanModel.h"

/**
 * The front-of-house position's hardware, in the stage plan's axes, metres.
 */
namespace Perihelion::FrontOfHouseMeshes
{
	/**
	 * The whole position in the plan's world but its barriers and its crew: the sound's desk with its racks on the
	 * floor, the lighting's riser with its desk, the table with the video's computers and the empty cases behind them,
	 * the desks' lamps and the cables between.
	 */
	FPlanModel FrontOfHouse();
}

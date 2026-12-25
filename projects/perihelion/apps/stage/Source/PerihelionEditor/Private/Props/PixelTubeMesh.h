#pragma once

#include "Kernel/PlanModel.h"

/**
 * A metre of the pixel lines under the hall's roof (`Perihelion::PixelLines`), as such tubes are hung in long runs: an
 * aluminium profile clipped under a batten by two brackets, the lead for its power and data along the batten's top.
 */
namespace Perihelion::PixelTubeMesh
{
	/**
	 * The tube but for its diffuser, its origin the diffuser's middle, along the hall.
	 */
	FPlanModel Body();

	/**
	 * The round diffuser its light leaves from, about the same origin.
	 */
	FPlanModel Face();
}

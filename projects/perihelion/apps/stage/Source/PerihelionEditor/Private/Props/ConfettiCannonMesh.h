#pragma once

#include "Kernel/PlanModel.h"

/**
 * The confetti cannon that hangs under a roof truss (`Perihelion::ConfettiCannons`), as a touring crew would find its
 * class: two steel barrels in an open frame, the tank and the quick valve that empty into them, the couplers and the
 * safety wire that hold it, and its leads along the truss.
 */
namespace Perihelion::ConfettiCannonMesh
{
	/**
	 * The cannon, its origin the middle of the truss's lower chords over it, its barrels toward +z.
	 */
	FPlanModel Cannon();
}

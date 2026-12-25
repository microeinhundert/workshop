#pragma once

#include "Kernel/PlanModel.h"

/**
 * A strobe of the field under the hall's roof (`Perihelion::StrobeField`), as a touring rig hangs its class: a flat
 * black head tilted in a bracket, two clamps on the flange of its beam, the safety wire round the whole beam, and the
 * leads for power and data that run along the beam from one strobe to the next.
 */
namespace Perihelion::StrobeMesh
{
	/**
	 * The strobe but for its face, its origin the middle of the axis its head is tilted about.
	 */
	FPlanModel Body();

	/**
	 * The face its light leaves from, about the same origin.
	 */
	FPlanModel Face();
}

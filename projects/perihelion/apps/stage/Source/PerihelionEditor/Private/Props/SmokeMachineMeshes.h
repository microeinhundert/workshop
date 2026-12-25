#pragma once

#include "Kernel/PlanModel.h"

/**
 * The stage's smoke machines (`Perihelion::SmokeMachines`), each modelled as a touring crew would find its class: its
 * body and outlet, its fluid with the hose that draws it, its controls, handles, feet and leads. Every model stands on
 * the origin, its front toward +z.
 */
namespace Perihelion::SmokeMachineMeshes
{
	/**
	 * A vertical fogger: a squat box on four feet with its outlet in the middle of its top, a ring of lamps round it
	 * that the show leaves dark, and its tank's filler and hose behind.
	 */
	FPlanModel VerticalFogger();

	/**
	 * A fan-driven generator in its touring case: the mouth of its blower above, its canister in the open bay below.
	 */
	FPlanModel FanGenerator();

	/**
	 * A plain fog machine in its bracket, its nozzle in front and its canister on the shelf behind it.
	 */
	FPlanModel FogMachine();
}

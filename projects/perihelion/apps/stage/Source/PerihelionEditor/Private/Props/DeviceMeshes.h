#pragma once

#include "CoreMinimal.h"

#include "Kernel/PlanModel.h"

/**
 * The effect devices on the stage, each modelled once around its own origin (the stage plan's axes, metres) and placed
 * by `PropsLayout`.
 */
namespace Perihelion::DeviceMeshes
{
	/**
	 * A laser projector: a bevelled housing in a trunnion yoke, its aperture and its glass toward +z.
	 */
	FPlanModel LaserProjector();

	/**
	 * A CO2 nozzle: a finned cylinder on a base, standing on the origin.
	 */
	FPlanModel Co2Nozzle();

	/**
	 * A pyro jet: a flame-head box with vented cheeks, its body centred on the origin, its side rails standing on the
	 * deck with it and its nozzle up.
	 */
	FPlanModel PyroJet();
}

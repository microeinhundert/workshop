#pragma once

#include "CoreMinimal.h"

#include "Kernel/PlanModel.h"

/**
 * The steel that carries the side ladders' fixtures and the laser projectors, in the plan's world; drawn with the
 * rigging's material, id 0.
 */
namespace Perihelion::MountMeshes
{
	/**
	 * The ladders' feet and braces, a cantilever shelf with its struts over each ladder fixture, the front laser
	 * stands' feet, the cantilevers from the ladders' masts to the side laser pair, the couplers and safety wires that
	 * hang the upper laser pair from the front hang bar and every laser projector's base.
	 * The trusses themselves (the ladders' masts and the front laser stands) are the venue's meshes, which the props'
	 * part places (`PropsLayout::MountTrusses`).
	 */
	FPlanModel Rigging();
}

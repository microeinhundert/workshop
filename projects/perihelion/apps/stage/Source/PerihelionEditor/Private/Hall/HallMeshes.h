#pragma once

#include "CoreMinimal.h"

#include "Kernel/PlanMesh.h"

/**
 * Every mesh the hall step writes and the hall part places.
 */
namespace Perihelion::HallMeshes
{
	/**
	 * The hall's meshes: the roof, the outer walls, what hangs under the rigging grid, the stands and their doors.
	 */
	TArray<FPlanMesh> Catalogue();
}

#pragma once

#include "CoreMinimal.h"

#include "Kernel/DynamicMeshAssetWriter.h"

/** Every mesh the venue step writes and the venue part places. */
namespace Perihelion::VenueMeshes
{
	/** The venue's meshes: one per kind of truss, then the rig, the PA, the hall and the screens. */
	TArray<FPlanMesh> Catalogue();
}

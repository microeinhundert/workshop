#pragma once

#include "CoreMinimal.h"

#include "Kernel/DynamicMeshAssetWriter.h"

/** Every mesh of the props: what the Generator's `Props` step writes and the props' part places. */
namespace Perihelion::PropsMeshes
{
	/** Every mesh of the props, in the order the step writes them. */
	TArray<FPlanMesh> Catalogue();
}

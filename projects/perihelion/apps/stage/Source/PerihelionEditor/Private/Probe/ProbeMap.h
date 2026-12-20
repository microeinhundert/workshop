#pragma once

#include "CoreMinimal.h"

class UStaticMesh;
class UWorld;

/**
 * The probe scene's map, which stands at `/Game/Maps/Stage` until package G's map step replaces it: the probe meshes, five spots, haze, a fixed exposure, the stage actor and the audience's
 * view, so the toolchain from the Generator to a capture is proven end to end.
 */
namespace Perihelion::ProbeMap
{
	/** The meshes the probe map places. */
	struct FProbeMeshes
	{
		UStaticMesh& Floor;
		UStaticMesh& LedWall;
		UStaticMesh& Pillar;
		UStaticMesh& Speaker;
		UStaticMesh& Truss;
	};

	/** Places the probe scene in an empty map. */
	void Populate(UWorld& World, const FProbeMeshes& Meshes);
}

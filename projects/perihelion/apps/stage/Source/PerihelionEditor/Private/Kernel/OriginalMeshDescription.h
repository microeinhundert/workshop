#pragma once

#include "CoreMinimal.h"
#include "MeshDescription.h"

namespace Perihelion
{
	struct FOriginalGeometry;

	/**
	 * Carries a geometry of the original into an `FMeshDescription` in Unreal's space, the one place geometry crosses over (ADR 0035): positions through `StageSpace::Position`, normals through
	 * `StageSpace::Direction`, three.js's texture coordinates unchanged into the first channel. The triangles keep three.js's corner order: the axis swap mirrors the space, and Unreal takes a front
	 * face's normal as (c - a) × (b - a), the mirror of three.js's (b - a) × (c - a), so the converted face points the way the original's did.
	 */
	namespace OriginalMeshDescription
	{
		/**
		 * The mesh description of a geometry. Each group's triangles go to the material slot its material index names (`Slots[MaterialIndex]`), and a geometry without groups to `Slots[0]`; one
		 * polygon group is made per slot used, in the order of the slots. Each extra channel holds one value per vertex and becomes the next texture coordinate channel (UV1, UV2, …). Fails, saying
		 * why, where a group names a slot that is not given or a channel's length is not the vertices'.
		 */
		TValueOrError<FMeshDescription, FString> Build(const FOriginalGeometry& Geometry, TConstArrayView<FName> Slots, TConstArrayView<TConstArrayView<FVector2f>> ExtraChannels = {});
	}
}

#pragma once

#include "CoreMinimal.h"
#include "MeshDescription.h"
#include "Templates/ValueOrError.h"

#include "Kernel/MeshAssetWriter.h"

class UDynamicMesh;
class UStaticMesh;

namespace Perihelion
{
	class FGeneratorContext;

	/** Carries a mesh modelled with Geometry Script in the stage plan's frame into a static mesh asset. */
	namespace PropsMeshAsset
	{
		/**
		 * The mesh description of a dynamic mesh modelled in the stage plan's frame (across the stage, up, toward the audience) in centimetres, as `FPropsModel` models: every position and normal
		 * carried onto Unreal's axes through `StageSpace`, the triangles' winding turned with the handedness, and one polygon group per material id the mesh uses, named after the slot that id indexes in `Slots`.
		 */
		FMeshDescription ToMeshDescription(const UDynamicMesh& PlanMesh, TConstArrayView<FMeshSlot> Slots);

		/** Writes a dynamic mesh modelled in the stage plan's frame as the static mesh asset `Name`, its material ids indexing `Slots`. */
		TValueOrError<UStaticMesh*, FString> Write(FGeneratorContext& Context, FStringView Name, const UDynamicMesh& PlanMesh, TConstArrayView<FMeshSlot> Slots, const FMeshAssetSettings& Settings);
	}
}

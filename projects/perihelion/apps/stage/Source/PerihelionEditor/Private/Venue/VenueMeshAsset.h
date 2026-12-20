#pragma once

#include "CoreMinimal.h"
#include "MeshDescription.h"
#include "Templates/ValueOrError.h"

#include "Kernel/MeshAssetWriter.h"

class UStaticMesh;

namespace Perihelion
{
	class FGeneratorContext;
	class FVenueModel;

	/** Carries a venue model out of the stage plan's frame into Unreal's world and writes it as a static mesh asset. */
	namespace VenueMeshAsset
	{
		/**
		 * The model as a static mesh description in Unreal's world, through `StageSpace` (which flips the handedness, so each triangle's winding is turned with it) and the engine's
		 * `FDynamicMeshToMeshDescription`: one polygon group per slot the model draws with, in slot order, named after its slot. A slot no shape uses gets no group.
		 */
		FMeshDescription Describe(const FVenueModel& Model);

		/** The slots of the groups `Describe` makes, in group order. */
		TArray<FMeshSlot> UsedSlots(const FVenueModel& Model);

		/** Writes the model as the mesh asset `Name` through `MeshAssetWriter`, failing where it does. */
		TValueOrError<UStaticMesh*, FString> Write(FGeneratorContext& Context, FStringView Name, const FVenueModel& Model, const FMeshAssetSettings& Settings);
	}
}

#pragma once

#include "CoreMinimal.h"
#include "MeshDescription.h"
#include "Templates/ValueOrError.h"

class UStaticMesh;

namespace Perihelion
{
	class FGeneratorContext;

	/** The material a mesh's polygon group is drawn with: the group's slot name and the material's name as `StageAssets` names it. */
	struct FMeshSlot
	{
		/** The polygon group's material slot name. */
		FName Slot;

		/** The material or material instance, such as `MI_Finish_CoatedBody`. */
		FString Material;
	};

	/** How a mesh asset is built. */
	struct FMeshAssetSettings
	{
		/** Whether Nanite renders the mesh: every opaque mesh of the stage (the port plan's decision 1). */
		bool bIsNanite = true;

		/**
		 * Whether the mesh's Nanite fallback, which ray tracing reads, keeps every triangle (and so would a ray tracing proxy, where the project builds them): for thin members such as truss tubes
		 * and rods, which a reduced fallback would drop from ray-traced shadows and reflections (projects/perihelion/docs/research/unreal-5.9-on-apple-silicon.md#2-nanite-on-metal).
		 */
		bool bKeepsEveryTriangle = false;

		/** How far a material's world position offset may move the mesh's vertices, centimetres: the mesh's bounds grow by it on every side. */
		double MaxWorldPositionOffset = 0.0;
	};

	namespace MeshAssetWriter
	{
		/** Every finish's slot paired with its material instance, for a mesh an `FMeshAssembly` built. */
		TArray<FMeshSlot> FinishSlots();

		/**
		 * Builds a static mesh asset at `StageAssets::MeshPath(Name)` from a mesh description (normals as given, no light map UVs, tangents from the build), each polygon group drawn with the
		 * material its slot names. A slot without a material, or with one the run cannot find, is drawn with the engine's default material, with a warning. The build's derived data is keyed by the
		 * description's hash, so the same description builds the same asset. Fails, saying why, where the engine cannot build it.
		 */
		TValueOrError<UStaticMesh*, FString> WriteStaticMesh(FGeneratorContext& Context, FStringView Name, const FMeshDescription& Description, TConstArrayView<FMeshSlot> Slots, const FMeshAssetSettings& Settings);
	}
}

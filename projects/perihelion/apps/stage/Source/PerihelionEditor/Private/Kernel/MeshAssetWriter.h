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
		/** Whether Nanite renders the mesh: every opaque mesh of the stage. */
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
		/** An opaque body's mesh: Nanite reduces it as it sees fit. */
		inline constexpr FMeshAssetSettings Solid{};

		/** An opaque mesh of members a few centimetres thin (tubes, rods, cables, slats): Nanite, its fallback keeping every triangle so none drops out of ray-traced shadows and reflections. */
		inline constexpr FMeshAssetSettings Thin{.bKeepsEveryTriangle = true};

		/** A mesh Nanite does not render: the screens and emitters, which light the stage as emissive light sources, and a face whose material shades with screen derivatives. */
		inline constexpr FMeshAssetSettings NotNanite{.bIsNanite = false};

		/** Every finish's slot, by material id (`FinishMaterialId`): each `MaterialSlot` of its material instance. */
		TArray<FMeshSlot> FinishSlots();

		/** The slot a material draws, named as the material is: `M_Wall`'s slot is `M_Wall`, `MI_Finish_CoatedBody`'s `MI_Finish_CoatedBody`. */
		FMeshSlot MaterialSlot(const FString& Material);

		/**
		 * Builds a static mesh asset at `StageAssets::MeshPath(Name)` from a mesh description (normals as given, no light map UVs, tangents from the build), each polygon group drawn with the
		 * material its slot names. A slot without a material, or with one the run cannot find, is drawn with the engine's default material, with a warning. The build's derived data is keyed by the
		 * description's hash, so the same description builds the same asset. Fails, saying why, where the engine cannot build it.
		 */
		TValueOrError<UStaticMesh*, FString> WriteStaticMesh(FGeneratorContext& Context, FStringView Name, const FMeshDescription& Description, TConstArrayView<FMeshSlot> Slots, const FMeshAssetSettings& Settings);
	}
}

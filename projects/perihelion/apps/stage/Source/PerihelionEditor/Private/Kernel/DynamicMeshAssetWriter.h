#pragma once

#include "CoreMinimal.h"
#include "MeshDescription.h"
#include "Templates/ValueOrError.h"

#include "Kernel/MeshAssetWriter.h"
#include "Kernel/PlanModel.h"

class UStaticMesh;

namespace UE::Geometry
{
	class FDynamicMesh3;
}

namespace Perihelion
{
	class FGeneratorContext;
	class FTransientDynamicMesh;

	/** One mesh of a catalogue the Generator writes: its name, the material each of its material ids is drawn with, how it is built and the model it is made from. */
	struct FPlanMesh
	{
		/** Its name, as `StageAssets` names it. */
		FString Name;

		/** Its slots, indexed by the model's material ids. */
		TArray<FMeshSlot> Slots;

		/** How it is built: `MeshAssetWriter::Solid`, `Thin` or `NotNanite`. */
		FMeshAssetSettings Settings;

		/** Models it. */
		TFunction<FPlanModel()> Model;
	};

	/**
	 * Writes the meshes the Generator models with Geometry Script as static mesh assets. A mesh is modelled in the stage plan's frame (`FPlanModel`), or in Unreal's axes and centimetres
	 * (`StageSpace::Size` and `StageSpace::Position` give a design measurement there), and each triangle's material id picks its material slot: the slot at that index of the slots the caller gives, `MeshAssetWriter::FinishSlots()` for the
	 * finishes, whose material ids are `FinishMaterialId`'s.
	 */
	namespace DynamicMeshAssetWriter
	{
		/**
		 * A mesh's description for a static mesh build: its triangles, normals and texture coordinates, and one polygon group per material id its triangles use, in the order of the ids, named
		 * after the slot at that id. Fails, saying why, where the mesh has no triangles or a triangle's material id has no slot.
		 */
		TValueOrError<FMeshDescription, FString> ToMeshDescription(const UE::Geometry::FDynamicMesh3& Mesh, TConstArrayView<FMeshSlot> SlotsByMaterialId);

		/**
		 * Builds a static mesh asset at `StageAssets::MeshPath(Name)` from a mesh, as `MeshAssetWriter::WriteStaticMesh` builds one from its description: a material slot per material id the
		 * mesh uses, the same asset from the same mesh. Fails, saying why, where the description cannot be made or the engine cannot build it.
		 */
		TValueOrError<UStaticMesh*, FString> WriteStaticMesh(FGeneratorContext& Context, FStringView Name, const UE::Geometry::FDynamicMesh3& Mesh, TConstArrayView<FMeshSlot> SlotsByMaterialId, const FMeshAssetSettings& Settings);

		/** Builds a static mesh asset from a transient mesh, as from any mesh. Fails, with Geometry Script's own words, where a call on the mesh reported an error. */
		TValueOrError<UStaticMesh*, FString> WriteStaticMesh(FGeneratorContext& Context, FStringView Name, const FTransientDynamicMesh& Mesh, TConstArrayView<FMeshSlot> SlotsByMaterialId, const FMeshAssetSettings& Settings);

		/** Builds a static mesh asset from a model of the stage plan, carried into Unreal's world (`FPlanModel::InWorld`). Fails, with Geometry Script's own words, where a call while modelling reported an error. */
		TValueOrError<UStaticMesh*, FString> WriteStaticMesh(FGeneratorContext& Context, FStringView Name, const FPlanModel& Model, TConstArrayView<FMeshSlot> SlotsByMaterialId, const FMeshAssetSettings& Settings);

		/** Writes every mesh of a catalogue, logging each one's triangles and time under a label; stops at the first that fails, saying which. */
		TValueOrError<void, FString> WriteCatalogue(FGeneratorContext& Context, FStringView Label, TConstArrayView<FPlanMesh> Catalogue);
	}
}

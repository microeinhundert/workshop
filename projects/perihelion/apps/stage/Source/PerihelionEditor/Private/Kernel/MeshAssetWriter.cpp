#include "Kernel/MeshAssetWriter.h"

#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "StaticMeshAttributes.h"

#include "Finish.h"
#include "Kernel/GeneratorContext.h"
#include "StageAssets.h"

namespace Perihelion::MeshAssetWriter
{
	TArray<FMeshSlot> FinishSlots()
	{
		TArray<FMeshSlot> Slots;

		for (int32 Finish = 0; Finish < FinishCount; ++Finish)
		{
			Slots.Add(MaterialSlot(StageAssets::FinishMaterial(static_cast<EFinish>(Finish))));
		}

		return Slots;
	}

	FMeshSlot MaterialSlot(const FString& Material)
	{
		return {.Slot = FName(Material), .Material = Material, .Layout = StageAssets::IsLaidOutOnFace(Material) ? ETextureLayout::Face : ETextureLayout::Metres};
	}

	TValueOrError<UStaticMesh*, FString> WriteStaticMesh(FGeneratorContext& Context, const FStringView Name, const FMeshDescription& Description, const TConstArrayView<FMeshSlot> Slots, const FMeshAssetSettings& Settings)
	{
		const FString PackageName = StageAssets::MeshPath(Name);
		const FStaticMeshConstAttributes Attributes(Description);
		const TPolygonGroupAttributesConstRef<FName> SlotNames = Attributes.GetPolygonGroupMaterialSlotNames();
		TArray<FStaticMaterial> Materials;

		for (const FPolygonGroupID PolygonGroup : Description.PolygonGroups().GetElementIDs())
		{
			const FName SlotName = SlotNames[PolygonGroup];
			const FMeshSlot* const Slot = Slots.FindByPredicate([SlotName](const FMeshSlot& Candidate) {
				return Candidate.Slot == SlotName;
			});

			if (!Slot)
			{
				return MakeError(FString::Printf(TEXT("The mesh %s has a polygon group for the slot %s, which none of its slots names."), *PackageName, *SlotName.ToString()));
			}

			UMaterialInterface* const Material = Context.FindMaterial(Slot->Material);

			if (!Material)
			{
				return MakeError(FString::Printf(TEXT("The mesh %s draws its slot %s with %s, which the run has not written and Content/ does not hold."), *PackageName, *SlotName.ToString(), *Slot->Material));
			}

			Materials.Add(FStaticMaterial(Material, SlotName, SlotName));
		}

		UStaticMesh& Mesh = Context.NewAsset<UStaticMesh>(PackageName);
		Mesh.SetStaticMaterials(Materials);

		FMeshNaniteSettings NaniteSettings = Mesh.GetNaniteSettings();
		NaniteSettings.bEnabled = Settings.bIsNanite;

		if (Settings.bKeepsEveryTriangle)
		{
			NaniteSettings.FallbackTarget = ENaniteFallbackTarget::PercentTriangles;
			NaniteSettings.FallbackPercentTriangles = 1.0f;

			FMeshRayTracingProxySettings RayTracingProxySettings = Mesh.GetRayTracingProxySettings();
			RayTracingProxySettings.FallbackTarget = ENaniteFallbackTarget::PercentTriangles;
			RayTracingProxySettings.FallbackPercentTriangles = 1.0f;
			Mesh.SetRayTracingProxySettings(RayTracingProxySettings);
		}

		Mesh.SetNaniteSettings(NaniteSettings);
		Mesh.SetPositiveBoundsExtension(FVector(Settings.MaxWorldPositionOffset));
		Mesh.SetNegativeBoundsExtension(FVector(Settings.MaxWorldPositionOffset));
		Mesh.SetLightingGuid(FGeneratorContext::StableGuid(PackageName));

		// Every mesh arrives with its normals, and nothing is baked, so the build neither recomputes normals nor lays out light map UVs.
		Mesh.SetNumSourceModels(1);
		FMeshBuildSettings& BuildSettings = Mesh.GetSourceModel(0).BuildSettings;
		BuildSettings.bGenerateLightmapUVs = false;
		BuildSettings.bRecomputeNormals = false;

		UStaticMesh::FBuildMeshDescriptionsParams Parameters;
		Parameters.bUseHashAsGuid = true;
		Parameters.bMarkPackageDirty = false;

		if (!Mesh.BuildFromMeshDescriptions({&Description}, Parameters))
		{
			return MakeError(FString::Printf(TEXT("The engine could not build the mesh %s."), *PackageName));
		}

		return MakeValue(&Mesh);
	}
}

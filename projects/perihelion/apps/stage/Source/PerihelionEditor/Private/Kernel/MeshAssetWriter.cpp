#include "Kernel/MeshAssetWriter.h"

#include "Engine/StaticMesh.h"
#include "Logging/StructuredLog.h"
#include "Materials/Material.h"
#include "StaticMeshAttributes.h"

#include "Finish.h"
#include "Kernel/GeneratorContext.h"
#include "PerihelionGenerateLog.h"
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
		return {.Slot = FName(Material), .Material = Material};
	}

	TValueOrError<UStaticMesh*, FString> WriteStaticMesh(FGeneratorContext& Context, const FStringView Name, const FMeshDescription& Description, const TConstArrayView<FMeshSlot> Slots, const FMeshAssetSettings& Settings)
	{
		const FString PackageName = StageAssets::MeshPath(Name);
		UStaticMesh& Mesh = Context.NewAsset<UStaticMesh>(PackageName);
		const FStaticMeshConstAttributes Attributes(Description);
		const TPolygonGroupAttributesConstRef<FName> SlotNames = Attributes.GetPolygonGroupMaterialSlotNames();
		TArray<FStaticMaterial> Materials;

		for (const FPolygonGroupID PolygonGroup : Description.PolygonGroups().GetElementIDs())
		{
			const FName SlotName = SlotNames[PolygonGroup];
			const FMeshSlot* const Slot = Slots.FindByPredicate([SlotName](const FMeshSlot& Candidate) {
				return Candidate.Slot == SlotName;
			});
			UMaterialInterface* Material = Slot ? Context.FindMaterial(Slot->Material) : nullptr;

			if (!Material)
			{
				UE_LOGFMT(LogPerihelionGenerate, Warning, "The mesh {Mesh} draws its slot {Slot} with the default material: the run has no {Material}.", PackageName, SlotName, Slot ? Slot->Material : FString(TEXT("material for it")));
				Material = UMaterial::GetDefaultMaterial(MD_Surface);
			}

			Materials.Add(FStaticMaterial(Material, SlotName, SlotName));
		}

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

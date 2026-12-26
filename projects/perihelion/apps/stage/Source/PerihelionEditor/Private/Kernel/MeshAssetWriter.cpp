#include "Kernel/MeshAssetWriter.h"

#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "StaticMeshAttributes.h"

#include "Finish.h"
#include "Kernel/GeneratorContext.h"
#include "StageAssets.h"
#include "StageSpace.h"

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
		// The LED wall lays its 0.5 m tiles in metres from each face's corner, so every wall starts and ends on a whole
		// tile.
		const ETextureLayout OnFace = Material == StageAssets::LedMaterial ? ETextureLayout::FaceMetres : ETextureLayout::Face;

		// The concrete's shuttering starts whole at each face's top left corner, as its panels were set.
		const ETextureLayout OffFace = Material == StageAssets::ConcreteMaterial ? ETextureLayout::FaceMetres : ETextureLayout::Metres;

		return {.Slot = FName(Material), .Material = Material, .Layout = StageAssets::IsLaidOutOnFace(Material) ? OnFace : OffFace};
	}

	double RelativeErrorFor(const FMeshDescription& Description, const double Error)
	{
		const FStaticMeshConstAttributes Attributes(Description);
		const TVertexAttributesConstRef<FVector3f> Positions = Attributes.GetVertexPositions();
		double Area = 0.0;
		FBox3d Bounds(ForceInit);

		for (const FTriangleID Triangle : Description.Triangles().GetElementIDs())
		{
			const TArrayView<const FVertexID> Corners = Description.GetTriangleVertices(Triangle);
			const FVector3d A(Positions[Corners[0]]);
			const FVector3d B(Positions[Corners[1]]);
			const FVector3d C(Positions[Corners[2]]);
			Area += 0.5 * FVector3d::CrossProduct(B - A, C - A).Size();
			Bounds += A;
			Bounds += B;
			Bounds += C;
		}

		const FVector3d Size = Bounds.GetSize();
		const double BoundsArea = 2.0 * (Size.X * Size.Y + Size.Y * Size.Z + Size.Z * Size.X);
		const double Scale = 0.01 * FMath::Sqrt(FMath::Min(2.0 * Area, BoundsArea));

		return Scale > 0.0 ? Error * StageSpace::CentimetresPerMetre / Scale : 0.0;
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
		const float RelativeError = static_cast<float>(RelativeErrorFor(Description, Settings.RayTracingError));

		if (Settings.bKeepsEveryTriangle)
		{
			NaniteSettings.FallbackTarget = ENaniteFallbackTarget::PercentTriangles;
			NaniteSettings.FallbackPercentTriangles = 1.0f;
		}
		else
		{
			NaniteSettings.FallbackTarget = ENaniteFallbackTarget::RelativeError;
			NaniteSettings.FallbackRelativeError = RelativeError;
		}

		FMeshRayTracingProxySettings RayTracingProxySettings = Mesh.GetRayTracingProxySettings();
		RayTracingProxySettings.FallbackTarget = ENaniteFallbackTarget::RelativeError;
		RayTracingProxySettings.FallbackRelativeError = RelativeError;
		Mesh.SetRayTracingProxySettings(RayTracingProxySettings);

		Mesh.SetNaniteSettings(NaniteSettings);
		Mesh.SetPositiveBoundsExtension(FVector(Settings.MaxWorldPositionOffset));
		Mesh.SetNegativeBoundsExtension(FVector(Settings.MaxWorldPositionOffset));
		Mesh.SetLightingGuid(FGeneratorContext::StableGuid(PackageName));

		// Every mesh arrives with its normals, and nothing is baked, so the build neither recomputes normals nor lays
		// out light map UVs.
		Mesh.SetNumSourceModels(1);
		FMeshBuildSettings& BuildSettings = Mesh.GetSourceModel(0).BuildSettings;
		BuildSettings.bGenerateLightmapUVs = false;
		BuildSettings.bRecomputeNormals = false;
		BuildSettings.bUseFullPrecisionUVs = Settings.bKeepsCoordinatesWhole;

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

#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/MeshAssetWriter.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"
#include "DynamicMeshToMeshDescription.h"
#include "Engine/StaticMesh.h"
#include "HAL/PlatformTime.h"
#include "Logging/StructuredLog.h"
#include "StaticMeshAttributes.h"
#include "UDynamicMesh.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/PlanModel.h"
#include "Kernel/TransientDynamicMesh.h"
#include "PerihelionGenerateLog.h"

namespace Perihelion::DynamicMeshAssetWriter
{
	namespace
	{
		/**
		 * The material ids a mesh's triangles use, ascending; a mesh without material ids uses id 0.
		 */
		TArray<int32> UsedMaterialIds(const UE::Geometry::FDynamicMesh3& Mesh)
		{
			const UE::Geometry::FDynamicMeshMaterialAttribute* const MaterialIds = Mesh.HasAttributes() ? Mesh.Attributes()->GetMaterialID() : nullptr;
			TArray<int32> Used;

			for (const int32 Triangle : Mesh.TriangleIndicesItr())
			{
				Used.AddUnique(MaterialIds ? MaterialIds->GetValue(Triangle) : 0);
			}

			Used.Sort();

			return Used;
		}
	}

	TValueOrError<FMeshDescription, FString> ToMeshDescription(const UE::Geometry::FDynamicMesh3& Mesh, const TConstArrayView<FMeshSlot> SlotsByMaterialId)
	{
		if (Mesh.TriangleCount() == 0)
		{
			return MakeError(TEXT("The mesh has no triangles."));
		}

		const TArray<int32> Used = UsedMaterialIds(Mesh);

		for (const int32 MaterialId : Used)
		{
			if (!SlotsByMaterialId.IsValidIndex(MaterialId))
			{
				return MakeError(FString::Printf(TEXT("A triangle has the material id %d, which has no slot: the slots cover the ids 0 to %d."), MaterialId, SlotsByMaterialId.Num() - 1));
			}
		}

		FMeshDescription Description;
		FStaticMeshAttributes Attributes(Description);
		Attributes.Register();

		// The converter makes a polygon group for every id up to the highest; the map gives the used ids groups 0, 1,
		// 2… instead, so a mesh has a slot for each finish it uses and no other.
		FDynamicMeshToMeshDescription Converter;
		Converter.SetMaterialIDMapFromInverseMap(Used);
		Converter.Convert(&Mesh, Description);

		const TPolygonGroupAttributesRef<FName> SlotNames = Attributes.GetPolygonGroupMaterialSlotNames();

		for (const FPolygonGroupID Group : Description.PolygonGroups().GetElementIDs())
		{
			SlotNames[Group] = SlotsByMaterialId[Used[Group.GetValue()]].Slot;
		}

		return MakeValue(MoveTemp(Description));
	}

	TValueOrError<UStaticMesh*, FString> WriteStaticMesh(FGeneratorContext& Context, const FStringView Name, const UE::Geometry::FDynamicMesh3& Mesh, const TConstArrayView<FMeshSlot> SlotsByMaterialId, const FMeshAssetSettings& Settings)
	{
		const TValueOrError<FMeshDescription, FString> Description = ToMeshDescription(Mesh, SlotsByMaterialId);

		if (Description.HasError())
		{
			return MakeError(FString::Printf(TEXT("The mesh %.*s cannot be built: %s"), Name.Len(), Name.GetData(), *Description.GetError()));
		}

		return MeshAssetWriter::WriteStaticMesh(Context, Name, Description.GetValue(), SlotsByMaterialId, Settings);
	}

	TValueOrError<UStaticMesh*, FString> WriteStaticMesh(FGeneratorContext& Context, const FStringView Name, const FTransientDynamicMesh& Mesh, const TConstArrayView<FMeshSlot> SlotsByMaterialId, const FMeshAssetSettings& Settings)
	{
		if (const TOptional<FString> Error = Mesh.Error())
		{
			return MakeError(FString::Printf(TEXT("Geometry Script failed on the mesh %.*s: %s"), Name.Len(), Name.GetData(), **Error));
		}

		TOptional<TValueOrError<UStaticMesh*, FString>> Written;
		Mesh.Get()->ProcessMesh([&](const UE::Geometry::FDynamicMesh3& Read) {
			Written.Emplace(WriteStaticMesh(Context, Name, Read, SlotsByMaterialId, Settings));
		});

		return MoveTemp(*Written);
	}

	TValueOrError<UStaticMesh*, FString> WriteStaticMesh(FGeneratorContext& Context, const FStringView Name, FPlanModel&& Model, const TConstArrayView<FMeshSlot> SlotsByMaterialId, const FMeshAssetSettings& Settings)
	{
		if (const TOptional<FString> Error = Model.Error())
		{
			return MakeError(FString::Printf(TEXT("Geometry Script failed on the mesh %.*s: %s"), Name.Len(), Name.GetData(), **Error));
		}

		return WriteStaticMesh(Context, Name, MoveTemp(Model).InWorld(SlotsByMaterialId), SlotsByMaterialId, Settings);
	}

	TValueOrError<void, FString> WriteCatalogue(FGeneratorContext& Context, const FStringView Label, const TConstArrayView<FPlanMesh> Catalogue)
	{
		const double Start = FPlatformTime::Seconds();
		int32 Triangles = 0;

		for (const FPlanMesh& Mesh : Catalogue)
		{
			const double MeshStart = FPlatformTime::Seconds();
			FPlanModel Model = Mesh.Model();
			const int32 MeshTriangles = Model.Mesh().TriangleCount();
			const TValueOrError<UStaticMesh*, FString> Written = WriteStaticMesh(Context, Mesh.Name, MoveTemp(Model), Mesh.Slots, Mesh.Settings);

			if (Written.HasError())
			{
				return MakeError(Written.GetError());
			}

			Triangles += MeshTriangles;
			UE_LOGFMT(LogPerihelionGenerate, Display, "{Label}: {Mesh} has {Triangles} triangles, modelled and written in {Seconds} s.", Label, Mesh.Name, MeshTriangles, FMath::RoundToDouble((FPlatformTime::Seconds() - MeshStart) * 100.0) / 100.0);
		}

		UE_LOGFMT(LogPerihelionGenerate, Display, "{Label}: {Triangles} triangles in all, in {Seconds} s.", Label, Triangles, FMath::RoundToDouble((FPlatformTime::Seconds() - Start) * 100.0) / 100.0);

		return MakeValue();
	}
}

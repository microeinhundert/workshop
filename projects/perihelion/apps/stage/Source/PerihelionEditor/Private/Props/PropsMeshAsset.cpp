#include "Props/PropsMeshAsset.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"
#include "DynamicMeshToMeshDescription.h"
#include "StaticMeshAttributes.h"
#include "UDynamicMesh.h"

#include "StageSpace.h"

namespace Perihelion::PropsMeshAsset
{
	FMeshDescription ToMeshDescription(const UDynamicMesh& PlanMesh, const TConstArrayView<FMeshSlot> Slots)
	{
		UE::Geometry::FDynamicMesh3 Mesh;
		PlanMesh.ProcessMesh([&Mesh](const UE::Geometry::FDynamicMesh3& Source) {
			Mesh.Copy(Source);
		});

		for (const int32 Vertex : Mesh.VertexIndicesItr())
		{
			// The model is in the plan's frame in centimetres already (`FPropsModel`), so only its axes change.
			Mesh.SetVertex(Vertex, StageSpace::Direction(Mesh.GetVertex(Vertex)));
		}

		if (UE::Geometry::FDynamicMeshNormalOverlay* const Normals = Mesh.HasAttributes() ? Mesh.Attributes()->PrimaryNormals() : nullptr)
		{
			for (const int32 Element : Normals->ElementIndicesItr())
			{
				Normals->SetElement(Element, FVector3f(StageSpace::Direction(FVector(Normals->GetElement(Element)))));
			}
		}

		// The carry into Unreal's axes mirrors the space, which turns every triangle's winding inside out; the normals were carried already.
		Mesh.ReverseOrientation(false);

		TArray<int32> MaterialIds;

		if (const UE::Geometry::FDynamicMeshMaterialAttribute* const MaterialIdAttribute = Mesh.HasAttributes() ? Mesh.Attributes()->GetMaterialID() : nullptr)
		{
			for (const int32 Triangle : Mesh.TriangleIndicesItr())
			{
				MaterialIds.AddUnique(MaterialIdAttribute->GetValue(Triangle));
			}
		}

		MaterialIds.Sort();

		FMeshDescription Description;
		FStaticMeshAttributes Attributes(Description);
		Attributes.Register();

		FDynamicMeshToMeshDescription Converter;
		Converter.SetMaterialIDMapFromInverseMap(MaterialIds);
		Converter.Convert(&Mesh, Description);

		const TPolygonGroupAttributesRef<FName> SlotNames = Attributes.GetPolygonGroupMaterialSlotNames();

		for (const FPolygonGroupID PolygonGroup : Description.PolygonGroups().GetElementIDs())
		{
			const int32 MaterialId = MaterialIds.IsValidIndex(PolygonGroup.GetValue()) ? MaterialIds[PolygonGroup.GetValue()] : 0;
			SlotNames[PolygonGroup] = Slots.IsValidIndex(MaterialId) ? Slots[MaterialId].Slot : NAME_None;
		}

		return Description;
	}

	TValueOrError<UStaticMesh*, FString> Write(FGeneratorContext& Context, const FStringView Name, const UDynamicMesh& PlanMesh, const TConstArrayView<FMeshSlot> Slots, const FMeshAssetSettings& Settings)
	{
		return MeshAssetWriter::WriteStaticMesh(Context, Name, ToMeshDescription(PlanMesh, Slots), Slots, Settings);
	}
}

#include "Venue/VenueMeshAsset.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"
#include "DynamicMeshToMeshDescription.h"
#include "StaticMeshAttributes.h"

#include "StageSpace.h"
#include "Venue/VenueModel.h"

namespace Perihelion::VenueMeshAsset
{
	namespace
	{
		/** The material ids the model's triangles carry, ascending. */
		TArray<int32> UsedMaterialIds(const UE::Geometry::FDynamicMesh3& Mesh)
		{
			TSet<int32> Ids;
			const UE::Geometry::FDynamicMeshMaterialAttribute* const MaterialIds = Mesh.Attributes()->GetMaterialID();

			for (const int32 Triangle : Mesh.TriangleIndicesItr())
			{
				Ids.Add(MaterialIds->GetValue(Triangle));
			}

			TArray<int32> Sorted = Ids.Array();
			Sorted.Sort();

			return Sorted;
		}
	}

	FMeshDescription Describe(const FVenueModel& Model)
	{
		UE::Geometry::FDynamicMesh3 Mesh(Model.Mesh());
		UE::Geometry::FDynamicMeshAttributeSet& Attributes = *Mesh.Attributes();
		UE::Geometry::FDynamicMeshNormalOverlay& Normals = *Attributes.PrimaryNormals();
		UE::Geometry::FDynamicMeshMaterialAttribute& MaterialIds = *Attributes.GetMaterialID();
		const TArray<int32> Used = UsedMaterialIds(Mesh);

		// The model is in centimetres already, so carrying it over is the axes' swap alone.
		for (const int32 Vertex : Mesh.VertexIndicesItr())
		{
			Mesh.SetVertex(Vertex, StageSpace::Direction(Mesh.GetVertex(Vertex)));
		}

		for (const int32 Element : Normals.ElementIndicesItr())
		{
			Normals.SetElement(Element, FVector3f(StageSpace::Direction(FVector(Normals.GetElement(Element)))));
		}

		// The swap mirrors the mesh, so each triangle's winding turns to keep facing the way its normals do.
		Mesh.ReverseOrientation(false);

		for (const int32 Triangle : Mesh.TriangleIndicesItr())
		{
			MaterialIds.SetValue(Triangle, Used.IndexOfByKey(MaterialIds.GetValue(Triangle)));
		}

		FMeshDescription Description;
		FStaticMeshAttributes StaticMeshAttributes(Description);
		StaticMeshAttributes.Register();

		FConversionToMeshDescriptionOptions Options;
		Options.bSetPolyGroups = false;
		FDynamicMeshToMeshDescription(Options).Convert(&Mesh, Description);

		const TPolygonGroupAttributesRef<FName> SlotNames = StaticMeshAttributes.GetPolygonGroupMaterialSlotNames();

		for (const FPolygonGroupID Group : Description.PolygonGroups().GetElementIDs())
		{
			SlotNames[Group] = Model.Slots()[Used[Group.GetValue()]].Slot;
		}

		return Description;
	}

	TArray<FMeshSlot> UsedSlots(const FVenueModel& Model)
	{
		TArray<FMeshSlot> Slots;

		for (const int32 Id : UsedMaterialIds(Model.Mesh()))
		{
			Slots.Add(Model.Slots()[Id]);
		}

		return Slots;
	}

	TValueOrError<UStaticMesh*, FString> Write(FGeneratorContext& Context, const FStringView Name, const FVenueModel& Model, const FMeshAssetSettings& Settings)
	{
		return MeshAssetWriter::WriteStaticMesh(Context, Name, Describe(Model), Model.Slots(), Settings);
	}
}

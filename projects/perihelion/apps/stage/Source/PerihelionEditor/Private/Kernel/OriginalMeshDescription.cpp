#include "Kernel/OriginalMeshDescription.h"

#include "StaticMeshAttributes.h"

#include "Kernel/OriginalGeometry.h"
#include "StageSpace.h"

namespace Perihelion::OriginalMeshDescription
{
	TValueOrError<FMeshDescription, FString> Build(const FOriginalGeometry& Geometry, const TConstArrayView<FName> Slots, const TConstArrayView<TConstArrayView<FVector2f>> ExtraChannels)
	{
		const int32 VertexCount = Geometry.VertexCount();

		if (Slots.IsEmpty())
		{
			return MakeError(TEXT("A mesh needs at least one material slot."));
		}

		for (const FOriginalGroup& Group : Geometry.Groups)
		{
			if (!Slots.IsValidIndex(Group.MaterialIndex))
			{
				return MakeError(FString::Printf(TEXT("A group draws with material %d, but only %d slots are given."), Group.MaterialIndex, Slots.Num()));
			}
		}

		for (const TConstArrayView<FVector2f>& Channel : ExtraChannels)
		{
			if (Channel.Num() != VertexCount)
			{
				return MakeError(FString::Printf(TEXT("A texture coordinate channel holds %d values for %d vertices."), Channel.Num(), VertexCount));
			}
		}

		// Each triangle's slot: three.js draws a geometry with groups only where a group covers it.
		TArray<int32> TriangleSlots;
		TriangleSlots.Init(Geometry.Groups.IsEmpty() ? 0 : INDEX_NONE, Geometry.TriangleCount());

		for (const FOriginalGroup& Group : Geometry.Groups)
		{
			for (int32 Triangle = Group.Start / 3; Triangle < (Group.Start + Group.Count) / 3 && Triangle < TriangleSlots.Num(); ++Triangle)
			{
				TriangleSlots[Triangle] = Group.MaterialIndex;
			}
		}

		FMeshDescription Description;
		FStaticMeshAttributes Attributes(Description);
		Attributes.Register();

		TVertexAttributesRef<FVector3f> Positions = Attributes.GetVertexPositions();
		TVertexInstanceAttributesRef<FVector3f> Normals = Attributes.GetVertexInstanceNormals();
		TVertexInstanceAttributesRef<FVector2f> TextureCoordinates = Attributes.GetVertexInstanceUVs();
		TPolygonGroupAttributesRef<FName> SlotNames = Attributes.GetPolygonGroupMaterialSlotNames();
		TextureCoordinates.SetNumChannels(1 + ExtraChannels.Num());

		Description.ReserveNewVertices(VertexCount);
		Description.ReserveNewVertexInstances(VertexCount);
		Description.ReserveNewTriangles(Geometry.TriangleCount());

		TArray<FVertexInstanceID> Instances;
		Instances.Reserve(VertexCount);

		for (int32 Vertex = 0; Vertex < VertexCount; ++Vertex)
		{
			const FVertexID VertexID = Description.CreateVertex();
			Positions[VertexID] = FVector3f(StageSpace::Position(FVector(Geometry.Positions[Vertex])));

			const FVertexInstanceID Instance = Description.CreateVertexInstance(VertexID);
			Normals[Instance] = Geometry.Normals.IsValidIndex(Vertex) ? FVector3f(StageSpace::Direction(FVector(Geometry.Normals[Vertex]))) : FVector3f::ZeroVector;
			TextureCoordinates.Set(Instance, 0, Geometry.TextureCoordinates.IsValidIndex(Vertex) ? Geometry.TextureCoordinates[Vertex] : FVector2f::ZeroVector);

			for (int32 Channel = 0; Channel < ExtraChannels.Num(); ++Channel)
			{
				TextureCoordinates.Set(Instance, Channel + 1, ExtraChannels[Channel][Vertex]);
			}

			Instances.Add(Instance);
		}

		TArray<FPolygonGroupID> SlotGroups;
		SlotGroups.Init(INDEX_NONE, Slots.Num());

		for (int32 Slot = 0; Slot < Slots.Num(); ++Slot)
		{
			if (TriangleSlots.Contains(Slot))
			{
				SlotGroups[Slot] = Description.CreatePolygonGroup();
				SlotNames[SlotGroups[Slot]] = Slots[Slot];
			}
		}

		for (int32 Triangle = 0; Triangle < Geometry.TriangleCount(); ++Triangle)
		{
			if (TriangleSlots[Triangle] == INDEX_NONE)
			{
				continue;
			}

			const FVertexInstanceID Corners[3] = {Instances[Geometry.Corner(Triangle, 0)], Instances[Geometry.Corner(Triangle, 1)], Instances[Geometry.Corner(Triangle, 2)]};
			Description.CreateTriangle(SlotGroups[TriangleSlots[Triangle]], Corners);
		}

		return MakeValue(MoveTemp(Description));
	}
}

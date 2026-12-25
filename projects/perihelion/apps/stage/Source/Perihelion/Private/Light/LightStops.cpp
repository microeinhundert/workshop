#include "Light/LightStops.h"

#if WITH_EDITOR

#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SkinnedMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "GameFramework/Actor.h"
#include "MaterialShared.h"
#include "Materials/MaterialInterface.h"
#include "PhysicsEngine/BodySetup.h"
#include "Rendering/SkeletalMeshRenderData.h"

#include "StageSpace.h"

namespace
{
	/**
	 * Whether any of a component's materials stops light.
	 */
	bool StopsLight(const UPrimitiveComponent& Component)
	{
		for (int32 Slot = 0; Slot < Component.GetNumMaterials(); ++Slot)
		{
			if (const UMaterialInterface* const Material = Component.GetMaterial(Slot); Material && !IsTranslucentBlendMode(*Material))
			{
				return true;
			}
		}

		return false;
	}

	/**
	 * The triangles of a component's mesh, its collision's; null where it has none.
	 */
	const Chaos::FTriangleMeshImplicitObject* TrianglesOf(const UStaticMeshComponent& Component)
	{
		const UStaticMesh* const Mesh = Component.GetStaticMesh();
		UBodySetup* const Setup = Mesh ? Mesh->GetBodySetup() : nullptr;

		if (!Setup)
		{
			return nullptr;
		}

		Setup->CreatePhysicsMeshes();

		return Setup->TriMeshGeometries.IsEmpty() ? nullptr : Setup->TriMeshGeometries[0].GetReference();
	}

	/**
	 * Whether a slot of a component's materials is drawn into the ray-traced scene: a section of a body may be kept out
	 * of it, as a person's hair is.
	 */
	bool IsRayTraced(const UPrimitiveComponent& Component, const int32 Slot)
	{
		const USkinnedMeshComponent* const Body = Cast<USkinnedMeshComponent>(&Component);
		const FSkeletalMeshRenderData* const Drawn = Body ? Body->GetSkeletalMeshRenderData() : nullptr;

		return Drawn == nullptr || Drawn->LODRenderData[0].RenderSections.ContainsByPredicate([Slot](const FSkelMeshRenderSection& Section) {
			return Section.MaterialIndex == Slot && Section.bVisibleInRayTracing;
		});
	}

	/**
	 * The triangles of a posed body's skin as its bones stand now, in the component's frame, at the level of detail it
	 * is drawn at, but for what of it is kept out of the ray-traced scene; null where its mesh is not there.
	 */
	Chaos::FTriangleMeshImplicitObjectPtr SkinOf(USkinnedMeshComponent& Body)
	{
		const FSkeletalMeshRenderData* const Drawn = Body.GetSkeletalMeshRenderData();
		const int32 Level = Body.GetPredictedLODLevel();

		if (!Drawn || !Drawn->LODRenderData.IsValidIndex(Level))
		{
			return nullptr;
		}

		const FSkeletalMeshLODRenderData& Skin = Drawn->LODRenderData[Level];
		TArray<FMatrix44f> Bones;
		TArray<FVector3f> Positions;
		TArray<uint32> Indices;
		Body.CacheRefToLocalMatrices(Bones);
		USkinnedMeshComponent::ComputeSkinnedPositions(&Body, Positions, Bones, Skin, *Body.GetSkinWeightBuffer(Level));
		Skin.MultiSizeIndexContainer.GetIndexBuffer(Indices);

		Chaos::FTriangleMeshImplicitObject::ParticlesType Points;
		Points.AddParticles(Positions.Num());

		for (int32 Index = 0; Index < Positions.Num(); ++Index)
		{
			Points.SetX(Index, Positions[Index]);
		}

		TArray<Chaos::TVec3<int32>> Triangles;
		Triangles.Reserve(Indices.Num() / 3);

		for (const FSkelMeshRenderSection& Section : Skin.RenderSections)
		{
			const int32 First = static_cast<int32>(Section.BaseIndex);
			const int32 End = Section.bVisibleInRayTracing ? First + 3 * static_cast<int32>(Section.NumTriangles) : First;

			for (int32 Corner = First; Corner < End; Corner += 3)
			{
				Triangles.Emplace(static_cast<int32>(Indices[Corner]), static_cast<int32>(Indices[Corner + 1]), static_cast<int32>(Indices[Corner + 2]));
			}
		}

		return new Chaos::FTriangleMeshImplicitObject(MoveTemp(Points), MoveTemp(Triangles), TArray<uint16>());
	}

	/**
	 * Whether a line from a point along a direction of unit length meets a box before a length.
	 */
	bool MeetsBox(const FBox& Box, const FVector& Start, const FVector& Along, const double Length)
	{
		double Enters = 0.0;
		double Leaves = Length;

		for (int32 Axis = 0; Axis < 3; ++Axis)
		{
			if (FMath::Abs(Along[Axis]) < UE_DOUBLE_SMALL_NUMBER)
			{
				if (Start[Axis] < Box.Min[Axis] || Start[Axis] > Box.Max[Axis])
				{
					return false;
				}

				continue;
			}

			const double One = (Box.Min[Axis] - Start[Axis]) / Along[Axis];
			const double Other = (Box.Max[Axis] - Start[Axis]) / Along[Axis];
			Enters = FMath::Max(Enters, FMath::Min(One, Other));
			Leaves = FMath::Min(Leaves, FMath::Max(One, Other));
		}

		return Enters <= Leaves;
	}
}

namespace Perihelion
{
	FLightStops::FLightStops(const AActor& Stage) : StageToWorld(Stage.GetActorTransform())
	{
		for (USkinnedMeshComponent* const Body : TInlineComponentArray<USkinnedMeshComponent*>(&Stage))
		{
			if (!Body->IsVisible() || !Body->bVisibleInRayTracing || !StopsLight(*Body))
			{
				continue;
			}

			if (const Chaos::FTriangleMeshImplicitObjectPtr Skin = SkinOf(*Body))
			{
				Skins.Add(Skin);
				AddPiece(*Skin, {.Component = Body}, Body->GetComponentTransform());
			}
		}

		for (const UStaticMeshComponent* const Component : TInlineComponentArray<UStaticMeshComponent*>(&Stage))
		{
			const Chaos::FTriangleMeshImplicitObject* const Triangles = Component->IsVisible() && StopsLight(*Component) ? TrianglesOf(*Component) : nullptr;

			if (!Triangles)
			{
				continue;
			}

			const UInstancedStaticMeshComponent* const Instanced = Cast<UInstancedStaticMeshComponent>(Component);

			for (int32 Instance = 0; Instance < (Instanced ? Instanced->GetInstanceCount() : 1); ++Instance)
			{
				FTransform ToWorld = Component->GetComponentTransform();

				if (Instanced)
				{
					Instanced->GetInstanceTransform(Instance, ToWorld, true);
				}

				if (!ToWorld.GetScale3D().IsNearlyZero())
				{
					AddPiece(*Triangles, {.Component = Component, .Instance = Instance}, ToWorld);
				}
			}
		}
	}

	void FLightStops::AddPiece(const Chaos::FTriangleMeshImplicitObject& Triangles, const FLightPiece& Piece, const FTransform& ToWorld)
	{
		const Chaos::FAABB3 Around = Triangles.BoundingBox();
		const FBox Bounds(Around.Min(), Around.Max());

		Stops.Add({.Triangles = &Triangles, .Piece = Piece, .Bounds = Bounds, .ToWorld = ToWorld, .Centre = ToWorld.TransformPosition(Bounds.GetCenter()), .Radius = Bounds.GetExtent().Size() * ToWorld.GetMaximumAxisScale()});
	}

	TOptional<FLightStop> FLightStops::First(const FVector& Start, const FVector& Direction, const double Reach, const FLightPiece& PassedOver) const
	{
		const FVector Origin = StageToWorld.TransformPosition(StageSpace::Position(Start));
		const FVector Along = StageToWorld.TransformVectorNoScale(StageSpace::Direction(Direction));
		double Nearest = Reach * StageSpace::CentimetresPerMetre;
		const FStop* On = nullptr;

		for (const FStop& Stop : Stops)
		{
			const FVector Away = Stop.Centre - Origin;
			const double Beside = Away.Dot(Along);

			if (Beside + Stop.Radius < 0.0 || Beside - Stop.Radius > Nearest || Away.SizeSquared() - Beside * Beside > Stop.Radius * Stop.Radius || Stop.Piece == PassedOver)
			{
				continue;
			}

			// In the piece's own frame, which a piece drawn longer or shorter than its mesh stretches.
			const FVector OwnStart = Stop.ToWorld.InverseTransformPosition(Origin);
			const FVector OwnWay = Stop.ToWorld.InverseTransformPosition(Origin + Nearest * Along) - OwnStart;
			const double OwnLength = OwnWay.Size();
			const FVector OwnAlong = OwnWay / FMath::Max(OwnLength, UE_DOUBLE_SMALL_NUMBER);
			Chaos::FReal Distance = 0.0;
			Chaos::FVec3 Position;
			Chaos::FVec3 Normal;
			int32 Face = INDEX_NONE;

			if (MeetsBox(Stop.Bounds, OwnStart, OwnAlong, OwnLength) && Stop.Triangles->Raycast(OwnStart, OwnAlong, OwnLength, 0.0, Distance, Position, Normal, Face) && Distance < OwnLength)
			{
				Nearest *= Distance / OwnLength;
				On = &Stop;
			}
		}

		return On ? TOptional<FLightStop>({.Distance = Nearest / StageSpace::CentimetresPerMetre, .Piece = On->Piece}) : TOptional<FLightStop>();
	}

	TArray<FString> FLightStops::Components() const
	{
		TArray<FString> Names;

		for (const FStop& Stop : Stops)
		{
			Names.AddUnique(Stop.Piece.Component->GetName());
		}

		return Names;
	}

	TArray<FString> FLightStops::MaskedMaterials() const
	{
		TArray<FString> Names;

		for (const FStop& Stop : Stops)
		{
			for (int32 Slot = 0; Slot < Stop.Piece.Component->GetNumMaterials(); ++Slot)
			{
				if (const UMaterialInterface* const Material = Stop.Piece.Component->GetMaterial(Slot); Material && IsMaskedBlendMode(*Material) && IsRayTraced(*Stop.Piece.Component, Slot))
				{
					Names.AddUnique(Material->GetName());
				}
			}
		}

		return Names;
	}
}

#endif

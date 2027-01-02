#include "Crowd/HallContacts.h"

#if WITH_EDITOR

#include "Chaos/TriangleMeshImplicitObject.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "GameFramework/Actor.h"
#include "MaterialShared.h"
#include "Materials/MaterialInterface.h"
#include "PhysicsEngine/BodySetup.h"

#include "Crowd/CrowdLayout.h"
#include "StageSpace.h"

namespace Perihelion::HallContacts
{
	namespace
	{
		/**
		 * How high over the floor a level face still is the floor, centimetres: a carpet, a cable ramp's edge.
		 */
		constexpr double FloorThickness = 3.0;

		/**
		 * Whether a triangle is the floor people stand on.
		 */
		bool IsFloor(const FVector (&Corners)[3])
		{
			const FVector Up = FVector::CrossProduct(Corners[1] - Corners[0], Corners[2] - Corners[0]).GetSafeNormal();
			const FVector Middle = (Corners[0] + Corners[1] + Corners[2]) / 3.0;
			const double Floor = CrowdLayout::FloorHeight(StageSpace::PlanPosition(Middle).Z) * StageSpace::CentimetresPerMetre;

			return FMath::Max3(Corners[0].Z, Corners[1].Z, Corners[2].Z) < Floor + FloorThickness || (FMath::Abs(Up.Z) > 0.9 && Middle.Z < Floor + FloorThickness);
		}

		/**
		 * Whether a component is a thing and not light: one of its materials is not translucent.
		 */
		bool IsSolid(const UStaticMeshComponent& Component)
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
		 * The nearest points of a bar's middle line and a triangle: how far along the line, and
		 * how far apart; less than nothing where the line goes through, by as much as its shorter
		 * end has come out beyond, since how thick the bar is does not say how far it went.
		 */
		double Nearest(const FVector& Start, const FVector& End, const FVector (&Corners)[3], double& Along)
		{
			FVector Meets;
			FVector Normal;

			if (FMath::SegmentTriangleIntersection(Start, End, Corners[0], Corners[1], Corners[2], Meets, Normal))
			{
				Along = FVector::Distance(Start, Meets) / FMath::Max(FVector::Distance(Start, End), UE_DOUBLE_KINDA_SMALL_NUMBER);

				return -FMath::Min(FMath::Abs(FVector::DotProduct(Start - Corners[0], Normal)), FMath::Abs(FVector::DotProduct(End - Corners[0], Normal)));
			}

			double Least = UE_DOUBLE_BIG_NUMBER;

			for (const double Tip : {0.0, 1.0})
			{
				const FVector Point = FMath::Lerp(Start, End, Tip);

				if (const double Apart = FVector::Distance(Point, FMath::ClosestPointOnTriangleToPoint(Point, Corners[0], Corners[1], Corners[2])); Apart < Least)
				{
					Least = Apart;
					Along = Tip;
				}
			}

			for (int32 Corner = 0; Corner < 3; ++Corner)
			{
				FVector OnBar;
				FVector OnEdge;
				FMath::SegmentDistToSegmentSafe(Start, End, Corners[Corner], Corners[(Corner + 1) % 3], OnBar, OnEdge);

				if (const double Apart = FVector::Distance(OnBar, OnEdge); Apart < Least)
				{
					Least = Apart;
					Along = FVector::Distance(Start, OnBar) / FMath::Max(FVector::Distance(Start, End), UE_DOUBLE_KINDA_SMALL_NUMBER);
				}
			}

			return Least;
		}
	}

	FHall::FHall(const AActor& Stage, const FBox& PlanBox)
	{
		FBox Box(ForceInit);
		Box += StageSpace::Position(PlanBox.Min);
		Box += StageSpace::Position(PlanBox.Max);

		for (const UStaticMeshComponent* const Component : TInlineComponentArray<UStaticMeshComponent*>(&Stage))
		{
			UBodySetup* const Setup = Component->IsVisible() && Component->GetStaticMesh() && IsSolid(*Component) ? Component->GetStaticMesh()->GetBodySetup() : nullptr;

			if (!Setup)
			{
				continue;
			}

			Setup->CreatePhysicsMeshes();

			if (Setup->TriMeshGeometries.IsEmpty())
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

				Gather(Component->GetName(), *Setup->TriMeshGeometries[0], ToWorld, Box);
			}
		}
	}

	void FHall::Gather(const FString& Piece, const Chaos::FTriangleMeshImplicitObject& Mesh, const FTransform& ToWorld, const FBox& Box)
	{
		const Chaos::FAABB3 Around = Mesh.BoundingBox();

		if (ToWorld.GetScale3D().IsNearlyZero() || !FBox(Around.Min(), Around.Max()).TransformBy(ToWorld).Intersect(Box))
		{
			return;
		}

		/**
		 * Takes the triangles of one index width.
		 */
		const auto Take = [&](const auto& Elements) {
			for (const auto& Element : Elements)
			{
				FFace Face;

				for (int32 Corner = 0; Corner < 3; ++Corner)
				{
					Face.Corners[Corner] = ToWorld.TransformPosition(FVector(Mesh.Particles().GetX(Element[Corner])));
				}

				const FBox Bounds(Face.Corners, 3);

				if (!Bounds.Intersect(Box) || IsFloor(Face.Corners))
				{
					continue;
				}

				Face.Piece = Names.AddUnique(Piece);
				Face.Bounds = Bounds;
				Faces.Add(Face);
			}
		};

		if (Mesh.Elements().RequiresLargeIndices())
		{
			Take(Mesh.Elements().GetLargeIndexBuffer());
		}
		else
		{
			Take(Mesh.Elements().GetSmallIndexBuffer());
		}
	}

	TArray<FString> FHall::Pieces() const
	{
		return Names;
	}

	FNearby FHall::Near(const FVector& Place, const double Distance) const
	{
		FNearby Beside;

		for (int32 Index = 0; Index < Faces.Num(); ++Index)
		{
			const FFace& Face = Faces[Index];
			const FVector Level(Place.X, Place.Y, FMath::Clamp(Place.Z, Face.Bounds.Min.Z, Face.Bounds.Max.Z));

			if (Face.Bounds.ComputeSquaredDistanceToPoint(Level) > Distance * Distance)
			{
				continue;
			}

			// The box of a long slanted face is mostly air: from the floor's plan, how far off is the face itself?
			const FVector Flat[3] = {Face.Corners[0] * FVector(1.0, 1.0, 0.0), Face.Corners[1] * FVector(1.0, 1.0, 0.0), Face.Corners[2] * FVector(1.0, 1.0, 0.0)};
			const FVector At = Place * FVector(1.0, 1.0, 0.0);
			double Apart = UE_DOUBLE_BIG_NUMBER;
			int32 Turns = 0;

			for (int32 Corner = 0; Corner < 3; ++Corner)
			{
				const FVector& From = Flat[Corner];
				const FVector& To = Flat[(Corner + 1) % 3];
				Apart = FMath::Min(Apart, FMath::PointDistToSegment(At, From, To));
				Turns += FVector::CrossProduct(To - From, At - From).Z > 0.0 ? 1 : -1;
			}

			// Over the face itself every edge turns the same way round.
			if (Apart <= Distance || FMath::Abs(Turns) == 3)
			{
				if (Beside.Faces.Num() % FacesPerBox == 0)
				{
					Beside.Boxes.Add(Face.Bounds);
				}

				Beside.Faces.Add(Index);
				Beside.Boxes.Last() += Face.Bounds;
			}
		}

		return Beside;
	}

	FMeeting FHall::Deepest(const TConstArrayView<FPosedVolume> Posed, const FNearby& Among) const
	{
		FMeeting Deepest;

		for (int32 Index = 0; Index < Posed.Num(); ++Index)
		{
			const FPosedVolume& Volume = Posed[Index];
			const FVector Start(Volume.Start);
			const FVector End(Volume.End);
			const FBox Bounds = FBox(FVector::Min(Start, End), FVector::Max(Start, End)).ExpandBy(FMath::Max(Volume.StartRadius, Volume.EndRadius));

			for (int32 Box = 0; Box < Among.Boxes.Num(); ++Box)
			{
				if (!Bounds.Intersect(Among.Boxes[Box]))
				{
					continue;
				}

				const int32 First = Box * FacesPerBox;

				for (const int32 Each : MakeArrayView(Among.Faces).Slice(First, FMath::Min(FacesPerBox, Among.Faces.Num() - First)))
				{
					const FFace& Face = Faces[Each];

					if (!Bounds.Intersect(Face.Bounds))
					{
						continue;
					}

					double Along = 0.0;
					const double Apart = Nearest(Start, End, Face.Corners, Along);

					if (const float Depth = static_cast<float>(FMath::Lerp(static_cast<double>(Volume.StartRadius), static_cast<double>(Volume.EndRadius), Along) - Apart); Depth > Deepest.Depth)
					{
						Deepest = {.Volume = Index, .Piece = Names[Face.Piece], .Depth = Depth, .Where = FMath::Lerp(Volume.Start, Volume.End, static_cast<float>(Along))};
					}
				}
			}
		}

		return Deepest;
	}
}

#endif

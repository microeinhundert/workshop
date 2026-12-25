#include "Crowd/People/PersonParts.h"

#include "DynamicMesh/DynamicMeshAttributeSet.h"
#include "Math/RandomStream.h"

#include "Crowd/People/FormMesher.h"
#include "Crowd/People/PeopleTextures.h"
#include "Crowd/People/PersonMeasures.h"
#include "Crowd/People/PersonSkeleton.h"

namespace Perihelion::PersonParts
{
	using FormMesher::FForm;
	using UE::Geometry::FDynamicMesh3;

	namespace
	{
		/**
		 * How many of a cut's locks stand for one in the crowd, whose people are seen from farther than a lock is wide.
		 */
		constexpr int32 LocksPerCrowdLock = 8;

		/**
		 * The locks of a person in the crowd: one in `LocksPerCrowdLock`, broad enough to stand for the others, bent at
		 * a few points.
		 */
		TArray<HairForm::FLock> Thinned(const TConstArrayView<HairForm::FLock> Locks)
		{
			constexpr int32 MostPoints = 5;
			TArray<HairForm::FLock> Kept;

			for (int32 Index = 0; Index < Locks.Num(); Index += LocksPerCrowdLock)
			{
				const HairForm::FLock& Lock = Locks[Index];
				HairForm::FLock& Broad = Kept.Emplace_GetRef(Lock);
				const int32 Count = FMath::Min(Lock.Points.Num(), MostPoints);
				Broad.Width = 3.1 * Lock.Width;
				Broad.Points.Reset();
				Broad.Facings.Reset();

				for (int32 Point = 0; Point < Count; ++Point)
				{
					const int32 From = FMath::RoundToInt32(static_cast<double>(Point) * (Lock.Points.Num() - 1) / (Count - 1));
					Broad.Points.Add(Lock.Points[From]);
					Broad.Facings.Add(Lock.Facings[From]);
				}
			}

			return Kept;
		}

		/**
		 * Lays a card along every lock given in the head's frame, on the bones the lock says: cut out to its strands
		 * near the lens, solid and pointed in the crowd.
		 */
		void AddCards(FPersonParts& Parts, const FPersonMeasures& Person, const EPersonDetail Detail, const TConstArrayView<HairForm::FLock> Locks, const TFunction<FBoneShares(const FVector& Point)>& Follows)
		{
			FDynamicMesh3 Mesh;
			Mesh.EnableAttributes();
			UE::Geometry::FDynamicMeshNormalOverlay& Normals = *Mesh.Attributes()->PrimaryNormals();
			UE::Geometry::FDynamicMeshUVOverlay& Layout = *Mesh.Attributes()->PrimaryUV();
			TArray<FPersonMark> Marks;

			const bool bIsSolid = Detail == EPersonDetail::Crowd;

			for (const HairForm::FLock& Lock : Locks)
			{
				const int32 Count = Lock.Points.Num();
				const int32 First = Mesh.MaxVertexID();
				const int32 Column = FMath::Min(static_cast<int32>(Lock.Draw * PeopleTextures::StrandColumns), PeopleTextures::StrandColumns - 1);
				const bool bIsFlipped = FMath::Frac(Lock.Draw * 37.0) > 0.5;

				for (int32 Point = 0; Point < Count; ++Point)
				{
					const FVector Way = (Lock.Points[FMath::Min(Point + 1, Count - 1)] - Lock.Points[FMath::Max(Point - 1, 0)]).GetSafeNormal();
					const FVector Across = FVector::CrossProduct(Way, Lock.Facings[Point]).GetSafeNormal();
					const float Share = static_cast<float>(Point) / static_cast<float>(Count - 1);
					const double Width = Lock.Width * (bIsSolid ? 1.0 - 0.85 * FMath::SmoothStep(0.35, 1.0, static_cast<double>(Share)) : 1.0);

					for (const double Edge : {-1.0, 1.0})
					{
						// The card's normals fan out as a round lock's do.
						Mesh.AppendVertex(Person.GetOrigin() + Lock.Points[Point] + Across * 0.5 * Edge * Width);
						Normals.AppendElement(FVector3f((Lock.Facings[Point] + Across * 0.45 * Edge).GetSafeNormal()));
						const float Within = (Edge > 0.0) != bIsFlipped ? 0.97f : 0.03f;
						Layout.AppendElement(FVector2f((static_cast<float>(Column) + Within) / static_cast<float>(PeopleTextures::StrandColumns), Share));
						Marks.Add({.Shares = FVector4f(static_cast<float>(Lock.Draw), static_cast<float>(Lock.Depth), Share, 0.0f), .Open = static_cast<float>((1.0 - 0.6 * Lock.Depth) * (0.5 + 0.5 * FMath::SmoothStep(0.0, 0.45, static_cast<double>(Share))))});
					}

					if (Point > 0)
					{
						const int32 Here = First + 2 * Point;

						for (const UE::Geometry::FIndex3i& Corners : {UE::Geometry::FIndex3i(Here - 2, Here - 1, Here), UE::Geometry::FIndex3i(Here - 1, Here + 1, Here)})
						{
							const int32 Triangle = Mesh.AppendTriangle(Corners);
							Normals.SetTriangle(Triangle, Corners);
							Layout.SetTriangle(Triangle, Corners);
						}
					}
				}
			}

			FPersonPart& Part = Parts.Add(MoveTemp(Mesh), bIsSolid ? EPersonSurface::Locks : EPersonSurface::Hair, EPersonRegion::Hair);
			Part.Detail = Detail;
			Part.bIsLaidOut = true;
			Part.Mark = [Marks = MoveTemp(Marks)](const int32 Vertex, const FVector& /*Point*/, const FVector& /*Normal*/) {
				return Marks[Vertex];
			};
			Part.Follows = [&Person, Follows](const int32 /*Vertex*/, const FVector& Point) {
				return Follows(Point - Person.GetOrigin());
			};
		}

		/**
		 * Adds locks to both of a person's meshes: every one near the lens, fewer and broader in the crowd.
		 */
		void AddLocks(FPersonParts& Parts, const FPersonMeasures& Person, const TConstArrayView<HairForm::FLock> Locks, const TFunction<FBoneShares(const FVector& Point)>& Follows)
		{
			AddCards(Parts, Person, EPersonDetail::Near, Locks, Follows);
			AddCards(Parts, Person, EPersonDetail::Crowd, Thinned(Locks), Follows);
		}

		/**
		 * A point of the face's skin before the head at a place seen from the front.
		 */
		FVector OnFace(const FPersonMeasures& Person, const FVector& Before)
		{
			FVector At = Before;

			for (int32 Step = 0; Step < 14; ++Step)
			{
				At.Y -= HeadForm::Distance(Person.GetDesign().Shape.Head, At);
			}

			return At;
		}

		/**
		 * The brows: short hairs lying outward along the ridge.
		 */
		void Brows(FPersonParts& Parts, const FPersonMeasures& Person, const FRandomStream& Stream)
		{
			TArray<HairForm::FLock> Locks;
			const double Fine = Person.GetDesign().Shape.Feminine;
			/**
			 * The skin the hairs lie on.
			 */
			const FForm Skin = [&Person](const FVector& Point) {
				return HeadForm::Distance(Person.GetDesign().Shape.Head, Point);
			};

			for (const double Side : {1.0, -1.0})
			{
				for (int32 Index = 0; Index < 230; ++Index)
				{
					const double Share = Stream.GetFraction();
					const double Thickness = FMath::Lerp(0.34, 0.2, Fine) * (1.0 - 0.75 * FMath::SmoothStep(0.55, 1.0, Share)) * FMath::SmoothStep(-0.25, 0.2, Share);
					const FVector Middle = HeadForm::Brow(Share);
					const FVector Ahead = HeadForm::Brow(Share + 0.1);
					const FVector Root = OnFace(Person, Middle + FVector(0.0, 0.0, Stream.FRandRange(-1.0, 1.0) * Thickness));
					const FVector Way = (Ahead - Middle).GetSafeNormal() + FVector(0.0, 0.0, FMath::Lerp(0.7, -0.15, Share) + Stream.FRandRange(-0.2, 0.2));
					HairForm::FLock& Lock = Locks.AddDefaulted_GetRef();
					Lock.Width = 0.11;
					Lock.Draw = Stream.GetFraction();
					// A brow's hairs lie flat and fine: they shine less than the deepest locks of the head.
					Lock.Depth = 1.5;
					const double Length = Stream.FRandRange(0.55, 0.95) * (1.0 - 0.45 * FMath::SmoothStep(0.6, 1.0, Share));

					for (int32 Point = 0; Point < 3; ++Point)
					{
						// Laid on along the skin's own slope: seen from before, the temple falls away too steeply.
						FVector At = Root + Way.GetSafeNormal() * Length * Point / 2.0;

						for (int32 Step = 0; Step < 4; ++Step)
						{
							At -= FormMesher::Facing(Skin, At) * Skin(At);
						}

						At += FormMesher::Facing(Skin, At) * (0.02 + 0.04 * Point);
						Lock.Points.Add(FVector(At.X * Side, At.Y, At.Z));
						Lock.Facings.Add(FormMesher::Facing(Skin, At) * FVector(Side, 1.0, 1.0));
					}
				}
			}

			AddCards(Parts, Person, EPersonDetail::Near, Locks, [](const FVector& /*Point*/) {
				return FBoneShares{{TEXT("head"), 1.0f}};
			});
		}

		/**
		 * One lash at a share of the way along a lid's margin on a side, bending up on the upper lid and down on the
		 * lower.
		 */
		HairForm::FLock Lash(const FPersonMeasures& Person, const FRandomStream& Stream, const double Side, const bool bIsUpper, const double Share)
		{
			const FVector Root = bIsUpper ? HeadForm::UpperMargin(Share) : HeadForm::LowerMargin(Share);
			const double Length = (bIsUpper ? 0.62 : 0.3) * (1.0 + 0.5 * Person.GetDesign().Makeup) * (0.6 + 0.4 * FMath::Sin(UE_DOUBLE_PI * Share)) * Stream.FRandRange(0.8, 1.15);
			FVector Way = FVector(0.55 * (Root.X - HeadForm::EyeCentre.X) + Stream.FRandRange(-0.1, 0.1), 1.0, bIsUpper ? -0.05 : -0.35).GetSafeNormal();
			FVector At = Root;
			HairForm::FLock Lock;
			Lock.Width = 0.07;
			Lock.Draw = Stream.GetFraction();

			for (int32 Point = 0; Point < 4; ++Point)
			{
				Lock.Points.Add(FVector(At.X * Side, At.Y, At.Z));
				Lock.Facings.Add(FVector(0.0, -Way.Z, Way.Y).GetSafeNormal());
				At += Way * Length / 3.0;
				Way = (Way + FVector(0.0, 0.0, bIsUpper ? 0.38 : -0.12)).GetSafeNormal();
			}

			return Lock;
		}

		/**
		 * The lashes along both lids' margins, the upper ones going with their lid.
		 */
		void Lashes(FPersonParts& Parts, const FPersonMeasures& Person, const FRandomStream& Stream)
		{
			TArray<HairForm::FLock> Locks;

			for (const double Side : {1.0, -1.0})
			{
				for (const bool bIsUpper : {true, false})
				{
					const int32 Count = bIsUpper ? 46 : 24;

					for (int32 Index = 0; Index < Count; ++Index)
					{
						const double Share = FMath::Lerp(0.1, 0.97, (static_cast<float>(Index) + Stream.GetFraction()) / static_cast<float>(Count));
						Locks.Add(Lash(Person, Stream, Side, bIsUpper, Share));
					}
				}
			}

			AddCards(Parts, Person, EPersonDetail::Near, Locks, [](const FVector& Point) {
				const bool bIsUpper = Point.Z > -0.25;
				const double Across = FMath::Abs(Point.X);
				const float Lid = bIsUpper ? static_cast<float>(HeadForm::LidShare(FVector(Across, HeadForm::EyeCentre.Y + 1.3, 0.3))) : 0.0f;

				return FBoneShares{{TEXT("head"), 1.0f - Lid}, {PersonSkeleton::Lids[Point.X > 0.0 ? 0 : 1], Lid}};
			});
		}

		/**
		 * A grown beard on the jaw, the chin and the upper lip.
		 */
		void Beard(FPersonParts& Parts, const FPersonMeasures& Person, const FRandomStream& Stream)
		{
			if (Person.GetDesign().Beard <= 0.0)
			{
				return;
			}

			TArray<HairForm::FLock> Locks;
			/**
			 * The head the beard grows on and never sinks into.
			 */
			const FForm Head = [&Person](const FVector& Point) {
				return HeadForm::Distance(Person.GetDesign().Shape.Head, Point);
			};

			for (int32 Try = 0; Try < 90000 && Locks.Num() < 3400; ++Try)
			{
				// A root on the lower face, found from the middle of the head outward.
				const double Angle = Stream.FRandRange(-1.75, 1.75);
				const FVector Toward = FVector(FMath::Sin(Angle), FMath::Cos(Angle), Stream.FRandRange(-1.1, 0.8)).GetSafeNormal();
				FVector Root = FVector(0.0, 1.5, -6.0) + Toward * 11.0;

				for (int32 Step = 0; Step < 12; ++Step)
				{
					Root -= Toward * Head(Root);
				}

				const double Thick = HeadForm::BeardShare(Root);

				if (Thick < Stream.FRandRange(0.08, 0.8))
				{
					continue;
				}

				const FVector Normal = FormMesher::Facing(Head, Root);
				FVector Way = (0.4 * Normal + FVector(0.0, 0.1, -1.0) + FVector(Stream.FRandRange(-0.3, 0.3), Stream.FRandRange(-0.2, 0.2), 0.0)).GetSafeNormal();
				FVector At = Root;
				HairForm::FLock& Lock = Locks.AddDefaulted_GetRef();
				Lock.Width = 0.28;
				Lock.Draw = Stream.GetFraction();
				Lock.Depth = Stream.GetFraction();
				const double Length = (Root.Y > 6.0 && Root.Z > -6.8 ? 0.6 : 1.0) * Person.GetDesign().Beard * FMath::Lerp(0.3, 1.0, Thick) * Stream.FRandRange(0.6, 1.1);

				for (int32 Point = 0; Point < 4; ++Point)
				{
					Lock.Points.Add(At);
					Lock.Facings.Add(FVector::VectorPlaneProject(Normal, Way).GetSafeNormal());
					At += Way * Length / 3.0;
					Way = (Way - Normal * 0.12).GetSafeNormal();
					const double Inside = 0.06 + 0.12 * Point - Head(At);
					At += Inside > 0.0 ? FormMesher::Facing(Head, At) * Inside : FVector::ZeroVector;
				}
			}

			AddLocks(Parts, Person, Locks, [&Person](const FVector& Point) {
				return Person.HeadShares(Point + Person.GetOrigin());
			});
		}
	}

	void Hair(FPersonParts& Parts, const FPersonMeasures& Person)
	{
		const FRandomStream Stream(static_cast<int32>(GetTypeHash(FString(Person.GetDesign().Name))));
		/**
		 * What the hair falls on: the head, and below it the clothed shoulders.
		 */
		const HairForm::FObstacle Obstacle = [&Person](const FVector& Point) {
			const double Shoulders = Point.Z < -8.0 ? Person.ClothedDistance(Point + Person.GetOrigin()) - 0.6 : 100.0;

			return FMath::Min(HeadForm::Distance(Person.GetDesign().Shape.Head, Point), Shoulders);
		};

		if (Person.GetDesign().Hair.Locks > 0)
		{
			TArray<HairForm::FLock> Locks = HairForm::Grow(Person.GetDesign().Hair, Person.GetDesign().Shape.Head, Obstacle, static_cast<int32>(GetTypeHash(FString(Person.GetDesign().Name))));
			Locks.RemoveAll([&Person](const HairForm::FLock& Lock) {
				return Person.HatDistance(Lock.Points[0]) < 0.2;
			});
			AddLocks(Parts, Person, Locks, [](const FVector& Point) {
				// Long hair lies on the back below the nape and turns with the head above it.
				const float Loose = static_cast<float>(1.0 - FMath::SmoothStep(-24.0, -9.0, Point.Z));

				return FBoneShares{{TEXT("head"), 1.0f - Loose}, {TEXT("spine_05"), Loose}};
			});
		}

		Brows(Parts, Person, Stream);
		Lashes(Parts, Person, Stream);
		Beard(Parts, Person, Stream);
	}
}

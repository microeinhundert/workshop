#include "Crowd/People/PersonParts.h"

#include "DynamicMesh/MeshNormals.h"
#include "MeshBoundaryLoops.h"

#include "Crowd/People/Drape.h"
#include "Crowd/People/FormMesher.h"
#include "Crowd/People/FormShapes.h"
#include "Crowd/People/PersonMeasures.h"

namespace Perihelion::PersonParts
{
	using FormMesher::FForm;
	using UE::Geometry::FDynamicMesh3;
	using namespace FormShapes;

	namespace
	{
		/**
		 * Evens directions round a closed border, each toward those beside it.
		 */
		void Even(TArray<FVector>& Directions)
		{
			for (int32 Pass = 0; Pass < 4; ++Pass)
			{
				const TArray<FVector> Last = Directions;

				for (int32 Index = 0; Index < Last.Num(); ++Index)
				{
					Directions[Index] = (Last[(Index + Last.Num() - 1) % Last.Num()] + Last[Index] + Last[(Index + 1) % Last.Num()]).GetSafeNormal();
				}
			}
		}

		/**
		 * Joins a ring of a sheet's vertices to the next ring over by two faces a piece, wound as the faces on the
		 * ring's other side are.
		 */
		void JoinRings(FDynamicMesh3& Sheet, const TArray<int32>& Ring, const TArray<int32>& Next)
		{
			for (int32 Index = 0; Index < Ring.Num(); ++Index)
			{
				const int32 After = (Index + 1) % Ring.Num();
				const int32 Neighbour = Sheet.FindEdge(Ring[Index], Ring[After]);
				const UE::Geometry::FIndex3i Existing = Sheet.GetTriangle(Sheet.GetEdgeT(Neighbour).A);
				const bool bRunsAlong = (Existing.A == Ring[Index] && Existing.B == Ring[After]) || (Existing.B == Ring[Index] && Existing.C == Ring[After]) || (Existing.C == Ring[Index] && Existing.A == Ring[After]);
				// The new faces run against the edge as the ones there run along it.
				const int32 From = bRunsAlong ? After : Index;
				const int32 To = bRunsAlong ? Index : After;
				Sheet.AppendTriangle(Ring[From], Ring[To], Next[To]);
				Sheet.AppendTriangle(Ring[From], Next[To], Next[From]);
			}
		}

		/**
		 * Turns a sheet's borders in, so a hem, a cuff and a collar have a thickness and an inside.
		 */
		void TurnBorders(FDynamicMesh3& Sheet, const double Thickness, const double Depth)
		{
			UE::Geometry::FMeshNormals Normals(&Sheet);
			Normals.ComputeVertexNormals();
			const UE::Geometry::FMeshBoundaryLoops Loops(&Sheet);

			for (const UE::Geometry::FEdgeLoop& Loop : Loops.Loops)
			{
				const int32 Count = Loop.Vertices.Num();
				TArray<int32> Ring = Loop.Vertices;
				TArray<FVector> Points;
				TArray<FVector> Outs;
				TArray<FVector> Faces;

				for (int32 Index = 0; Index < Count; ++Index)
				{
					const FVector Before = Sheet.GetVertex(Loop.Vertices[(Index + Count - 1) % Count]);
					const FVector After = Sheet.GetVertex(Loop.Vertices[(Index + 1) % Count]);
					const FVector Face = Normals[Loop.Vertices[Index]];
					Points.Add(Sheet.GetVertex(Loop.Vertices[Index]));
					Faces.Add(Face);
					Outs.Add(FVector::CrossProduct(After - Before, Face).GetSafeNormal());
				}

				// A border the cloth left crumpled is turned as evenly as a seam would hold it.
				Even(Outs);
				Even(Faces);

				// A border's loop runs with the sheet on its left, so this points off the sheet or into it by the
				// sheet's winding: the side away from the ring's own triangles is out.
				FVector Within = FVector::ZeroVector;
				Sheet.EnumerateVertexTriangles(Ring[0], [&](const int32 Triangle) {
					Within += Sheet.GetTriCentroid(Triangle) - Points[0];
				});
				const double Sign = FVector::DotProduct(Within, Outs[0]) > 0.0 ? -1.0 : 1.0;

				// Each ring lies so far out from the border and so far in from the sheet, so the edge rolls over.
				const double Turns[][2] = {{0.55 * Thickness, 0.3 * Thickness}, {0.45 * Thickness, 0.9 * Thickness}, {-Depth, 1.2 * Thickness}};

				for (const double (&Turn)[2] : Turns)
				{
					TArray<int32> Next;

					for (int32 Index = 0; Index < Count; ++Index)
					{
						Next.Add(Sheet.AppendVertex(Points[Index] + Outs[Index] * Sign * Turn[0] - Faces[Index] * Turn[1]));
					}

					JoinRings(Sheet, Ring, Next);
					Ring = MoveTemp(Next);
				}
			}
		}

		/**
		 * How far the top's pattern stands off the clothed body at a point of it, centimetres, negative where the cloth
		 * is gathered: the cut is easy over the belly and the back and as wide at a shirt's hem, and close on the
		 * shoulders.
		 */
		double SlackAt(const FPersonMeasures& Person, const FVector& At)
		{
			const ETop Top = Person.GetDesign().Top;
			const bool bIsHeavy = Top == ETop::Hoodie;

			// The collar holds its place on the neck; a hoodie's hem and cuffs draw in.
			if (Person.TopCut(At) > -(bIsHeavy ? 5.0 : 1.6))
			{
				if (At.Z > Person.GetJoints().Shoulder.Z - 6.0 && FMath::Abs(At.X) < 13.0)
				{
					return -0.15;
				}

				if (bIsHeavy)
				{
					return -0.9;
				}
			}

			const double Wide = bIsHeavy ? 1.25 : 1.0;
			const double Slack = FMath::Lerp(4.2, 1.1, FMath::SmoothStep(Person.GetJoints().Shoulder.Z - 26.0, Person.GetJoints().Shoulder.Z - 2.0, At.Z)) * (Top == ETop::Tank ? 0.35 : Wide) * (1.0 - 0.45 * Person.GetDesign().Shape.Feminine);

			if (Person.OnArm(FPersonMeasures::Left(At)) <= 0.0)
			{
				return Slack;
			}

			// A long sleeve lies along the arm: with cloth to spare it sags at the elbow and swings out as the arm goes
			// up.
			return Slack * (Top == ETop::Tee ? 0.5 : 0.1);
		}

		/**
		 * A hood lying on the shoulders behind the neck.
		 */
		void Hood(FPersonParts& Parts, const FPersonMeasures& Person)
		{
			/**
			 * The hood: a roll round the back of the neck, the bag hanging from it and its mouth folded in.
			 */
			const FForm Form = [&Person](const FVector& Point) {
				const FVector At = FPersonMeasures::Left(Point);
				const double Collar = Person.GetOrigin().Z - 17.0;
				double Roll = 1000.0;
				FVector Last = FVector::ZeroVector;

				for (int32 Step = 0; Step <= 8; ++Step)
				{
					const double Turn = FMath::DegreesToRadians(16.5 * Step);
					const FVector Next(8.6 * FMath::Sin(Turn), -2.4 - 9.2 * FMath::Cos(Turn), Collar + 0.4 + 2.2 * FMath::Sin(Turn) - 7.5 * FMath::Square(FMath::Max(0.0, Turn - 1.4)));
					Roll = Step > 0 ? FMath::Min(Roll, Limb(At, Last, Next, FMath::Lerp(2.6, 0.7, (Step - 1) / 8.0), FMath::Lerp(2.6, 0.7, Step / 8.0))) : Roll;
					Last = Next;
				}

				const double Bag = Ellipsoid(At, FVector(0.0, -11.6, Collar - 7.5), FVector(10.5, 3.4, 9.5));
				// The mouth of the hood lies open, folded in on itself.
				const double Mouth = Ellipsoid(At, FVector(0.0, -12.0, Collar + 2.0), FVector(5.4, 1.0, 5.5));
				const double Crease = 0.16 * FMath::Sin(1.1 * At.Z + 0.6 * At.X + 1.7 * FMath::Sin(0.45 * At.X)) * Bump(At.Y + 13.0, 4.0);

				return Hollow(Join(Roll, Bag, 2.2), Mouth, 0.8) + Crease;
			};
			Parts.Add(FormMesher::Closed(Form, FBox(FVector(-14.0, -20.0, Person.GetOrigin().Z - 38.0), FVector(14.0, 10.0, Person.GetOrigin().Z - 8.0)), 0.5, 6000), EPersonSurface::Clothes, EPersonRegion::Top);
		}

		/**
		 * Trousers to the ankles, or shorts to the knees.
		 */
		void Trousers(FPersonParts& Parts, const FPersonMeasures& Person)
		{
			/**
			 * The trousers, as the measures lay them over the legs.
			 */
			const FForm Form = [&Person](const FVector& Point) {
				return Person.TrousersDistance(Point);
			};
			Parts.Add(FormMesher::Closed(Form, FBox(FVector(-30.0, -20.0, 0.0), FVector(30.0, 24.0, 108.0)), 0.8, 11000), EPersonSurface::Clothes, EPersonRegion::Bottom);
		}

		/**
		 * A pair of trainers.
		 */
		void Shoes(FPersonParts& Parts, const FPersonMeasures& Person)
		{
			/**
			 * A pair of shoes: an upper from the heel to the toes, round the ankle, on a flat sole.
			 */
			const FForm Form = [&Person](const FVector& Point) {
				const FVector At = FPersonMeasures::Left(Point);
				const FVector Way = FVector(Person.GetJoints().Toes.X - Person.GetJoints().Ankle.X, Person.GetJoints().Toes.Y - Person.GetJoints().Ankle.Y, 0.0).GetSafeNormal();
				const FVector Heel = FVector(Person.GetJoints().Ankle.X, Person.GetJoints().Ankle.Y, 0.0) - Way * 3.5;
				const FVector Tip = FVector(Person.GetJoints().Toes.X, Person.GetJoints().Toes.Y, 0.0) + Way * 4.5;
				const double Upper =
					Join(Limb(At, Heel + FVector(0.0, 0.0, 4.2), Tip + FVector(0.0, 0.0, 2.6), 3.7, 2.9), Limb(At, FVector(Person.GetJoints().Ankle.X, Person.GetJoints().Ankle.Y, 4.0), Person.GetJoints().Ankle + FVector(0.0, 0.0, 1.5), 4.4, 4.2), 2.5);
				const double Sole = Within(Limb(FVector(At.X, At.Y, 0.0), Heel, Tip, 4.2, 4.3), FMath::Abs(At.Z - 1.4) - 1.4, 0.6);

				return FMath::Min(Within(Upper, 0.4 - At.Z, 0.3), Sole);
			};
			Parts.Add(FormMesher::Closed(Form, FBox(FVector(-26.0, -13.0, -1.0), FVector(26.0, 28.0, 14.0)), 0.6, 4000), EPersonSurface::Clothes, EPersonRegion::Shoes);
		}
	}

	void Clothes(FPersonParts& Parts, const FPersonMeasures& Person)
	{
		/**
		 * The clothed body the top is cut from.
		 */
		const FForm Form = [&Person](const FVector& Point) {
			return Person.ClothedDistance(Point);
		};
		/**
		 * What the top's cut leaves away.
		 */
		const FForm Cut = [&Person](const FVector& Point) {
			return Person.TopCut(Point);
		};
		const bool bIsHeavy = Person.GetDesign().Top == ETop::Hoodie;
		FDynamicMesh3 Sheet = FormMesher::Sheet(Form, Cut, FBox(FVector(-60.0, -24.0, Person.Hem() - 6.0), FVector(60.0, 28.0, Person.GetOrigin().Z - 5.0)), 1.1);
		TArray<FVector> Pattern;

		for (int32 Vertex = 0; Vertex < Sheet.VertexCount(); ++Vertex)
		{
			const FVector At = Sheet.GetVertex(Vertex);
			Pattern.Add(At + FormMesher::Facing(Form, At) * SlackAt(Person, At));
		}

		/**
		 * What holds the top up: the skin and the trousers it hangs over.
		 */
		const FForm Body = [&Person](const FVector& Point) {
			const double Flesh = Person.SkinDistance(Point);

			return Point.Z < 108.0 ? FMath::Min(Flesh, Person.TrousersDistance(Point) - 0.2) : Flesh;
		};
		Drape::Hang(Sheet, Pattern, Body, FBox(FVector(-62.0, -32.0, 60.0), FVector(62.0, 34.0, Person.GetOrigin().Z)),
			{.Weight = bIsHeavy ? 0.34 : 0.17, .Stiffness = bIsHeavy ? 0.05 : 0.004, .Thickness = bIsHeavy ? 0.45 : 0.25, .Grip = 0.6, .GripFrom = Person.GetJoints().Shoulder.Z - 24.0, .Seconds = 1.8});
		TurnBorders(Sheet, bIsHeavy ? 0.5 : 0.25, 1.4);
		FPersonPart& Top = Parts.Add(MoveTemp(Sheet), EPersonSurface::Clothes, EPersonRegion::Top);
		Top.OnArms = [&Person](const FVector& Point) {
			return Person.ArmHold(Point);
		};
		Top.OffHand = [&Person](const FVector& Point) {
			return Person.InCuff(Point);
		};

		if (bIsHeavy)
		{
			Hood(Parts, Person);
		}

		Trousers(Parts, Person);
		Shoes(Parts, Person);
	}
}

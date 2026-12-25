#include "Crowd/People/PersonParts.h"

#include "DynamicMesh/DynamicMeshAttributeSet.h"

#include "Crowd/People/FormMesher.h"
#include "Crowd/People/FormShapes.h"
#include "Crowd/People/PersonMeasures.h"
#include "Crowd/People/PersonSkeleton.h"

namespace Perihelion::PersonParts
{
	using FormMesher::FForm;
	using UE::Geometry::FDynamicMesh3;
	using namespace FormShapes;

	namespace
	{
		/**
		 * Meshes the skin in a box, keeps the triangles asked for and adds them as a part.
		 */
		void AddShell(FPersonParts& Parts, const FPersonMeasures& Person, const FBox& Bounds, const double CellSize, const int32 Triangles, const TFunctionRef<bool(const FVector& Point)>& IsKept)
		{
			/**
			 * The whole body's skin.
			 */
			const FForm Form = [&Person](const FVector& Point) {
				return Person.SkinDistance(Point);
			};
			FDynamicMesh3 Mesh = FormMesher::Closed(Form, Bounds, CellSize, Triangles);
			// The line between the lips opens to a mouth, so it takes rows of its own.
			FormMesher::Refine(Mesh, Form, 0.06, [&Person](const FVector& Point) {
				return HeadForm::MouthShare(Point - Person.GetOrigin()) > 0.05;
			});
			TArray<int32> Away;

			for (const int32 Triangle : Mesh.TriangleIndicesItr())
			{
				if (!IsKept(Mesh.GetTriCentroid(Triangle)))
				{
					Away.Add(Triangle);
				}
			}

			for (const int32 Triangle : Away)
			{
				Mesh.RemoveTriangle(Triangle);
			}

			Mesh.CompactInPlace();

			// Under the clothes the skin draws back a centimetre, and two farther in, so no fold that settles close
			// and no arm that goes up shows it through. A strap presses into the shoulder at its edge already.
			for (const int32 Vertex : Mesh.VertexIndicesItr())
			{
				const FVector At = Mesh.GetVertex(Vertex);
				const double Under = (Person.IsByArmhole(At) ? FMath::SmoothStep(-0.5, 0.5, -Person.TopCut(At)) : FMath::SmoothStep(0.0, 1.0, Person.UnderTop(At))) + FMath::SmoothStep(1.0, 4.0, Person.UnderTop(At));
				Mesh.SetVertex(Vertex, At - FormMesher::Facing(Form, At) * Under);
			}

			FPersonPart& Part = Parts.Add(MoveTemp(Mesh), EPersonSurface::Skin, EPersonRegion::Skin);
			Part.Mark = [&Person](const int32 /*Vertex*/, const FVector& Point, const FVector& Normal) {
				return Person.SkinMark(Point, Normal);
			};
			Part.InHand = [&Person](const FVector& Point) {
				return FMath::SmoothStep(2.0, 4.0, Person.PastWrist(Point));
			};
			Part.OffHand = [&Person](const FVector& Point) {
				return Person.InCuff(Point);
			};

			if (Person.GetDesign().Top == ETop::Tank)
			{
				// Under a strap and just beside it the skin stays with the trunk as the strap does, or the shoulder
				// came up through it.
				Part.OnArms = [&Person](const FVector& Point) {
					return FMath::Lerp(1.0, Person.ArmHold(Point), FMath::SmoothStep(-2.5, -0.2, -Person.TopCut(Point)));
				};
			}

			Part.Follows = [&Person](const int32 /*Vertex*/, const FVector& Point) {
				return Point.Z > Person.GetOrigin().Z - 18.0 && FMath::Abs(Point.X) < 12.0 ? Person.HeadShares(Point) : FBoneShares();
			};
		}
	}

	void Skin(FPersonParts& Parts, const FPersonMeasures& Person)
	{
		AddShell(Parts, Person, FBox(Person.GetOrigin() + FVector(-10.0, -12.5, HeadForm::NeckCut - 2.0), Person.GetOrigin() + FVector(10.0, 13.0, 13.0)), 0.16, 42000, [&Person](const FVector& Point) {
			return Point.Z > Person.GetOrigin().Z + HeadForm::NeckCut - 0.8;
		});
		AddShell(Parts, Person, FBox(FVector(-62.0, -20.0, 2.0), FVector(62.0, 34.0, Person.GetOrigin().Z + HeadForm::NeckCut + 2.0)), 0.55, 26000, [&Person](const FVector& Point) {
			return !Person.IsHidden(Point) && Person.PastWrist(Point) < 2.0 && Point.Z < Person.GetOrigin().Z + HeadForm::NeckCut + 0.8;
		});

		// The hand and the arm reach into each other by a wrist's width, so no gap opens as the hand bends.
		FBox Hand(ForceInit);

		for (const FVector(&Finger)[BodyForm::FingerPointCount] : Person.GetJoints().Fingers)
		{
			for (const FVector& Point : Finger)
			{
				Hand += Point;
			}
		}

		Hand += Person.GetJoints().Wrist;
		Hand = Hand.ExpandBy(4.2);

		for (const double Side : {1.0, -1.0})
		{
			const FBox Mirrored(FVector(Side > 0.0 ? Hand.Min.X : -Hand.Max.X, Hand.Min.Y, Hand.Min.Z), FVector(Side > 0.0 ? Hand.Max.X : -Hand.Min.X, Hand.Max.Y, Hand.Max.Z));
			AddShell(Parts, Person, Mirrored, 0.2, 7000, [&Person](const FVector& Point) {
				return Person.PastWrist(Point) > -2.0;
			});
		}
	}

	void Eyes(FPersonParts& Parts, const FPersonMeasures& Person)
	{
		/**
		 * Adds one eye, left first, to one of the person's meshes, in a number of triangles.
		 */
		const auto Add = [&](const int32 Side, const EPersonDetail Detail, const int32 Triangles) {
			const FVector Middle(Side == 0 ? HeadForm::EyeCentre.X : -HeadForm::EyeCentre.X, HeadForm::EyeCentre.Y, HeadForm::EyeCentre.Z);
			/**
			 * The ball with the cornea standing out before it.
			 */
			const FForm Form = [&Middle](const FVector& Point) {
				return Join(Ball(Point, Middle, HeadForm::EyeRadius), Ball(Point, Middle + FVector(0.0, 0.53, 0.0), 0.76), 0.12);
			};
			FDynamicMesh3 Mesh = FormMesher::Closed(Form, FBox(Middle - FVector(1.4), Middle + FVector(1.5)), 0.12, Triangles);
			UE::Geometry::FDynamicMeshUVOverlay& Layout = *Mesh.Attributes()->PrimaryUV();

			for (int32 Vertex = 0; Vertex < Mesh.VertexCount(); ++Vertex)
			{
				const FVector From = Mesh.GetVertex(Vertex) - Middle;
				Layout.AppendElement(FVector2f(static_cast<float>(From.X), static_cast<float>(From.Z)));
				Mesh.SetVertex(Vertex, Mesh.GetVertex(Vertex) + Person.GetOrigin());
			}

			for (const int32 Triangle : Mesh.TriangleIndicesItr())
			{
				Layout.SetTriangle(Triangle, Mesh.GetTriangle(Triangle));
			}

			FPersonPart& Part = Parts.Add(MoveTemp(Mesh), EPersonSurface::Eyes, EPersonRegion::Skin);
			Part.Detail = Detail;
			Part.bIsLaidOut = true;
			Part.Mark = [&Person, Middle](const int32 /*Vertex*/, const FVector& Point, const FVector& /*Normal*/) {
				// The lids and lashes shade the ball under them: darkest at the upper margin.
				const FVector At = Point - Person.GetOrigin() - Middle;
				const double Under = FMath::SmoothStep(-0.75, 0.62, At.Z);

				return FPersonMark{.Open = static_cast<float>(1.0 - 0.72 * Under * Under - 0.25 * FMath::SmoothStep(0.8, 1.35, FMath::Abs(At.X)))};
			};
			Part.Follows = [Side](const int32 /*Vertex*/, const FVector& /*Point*/) {
				return FBoneShares{{PersonSkeleton::Eyes[Side], 1.0f}};
			};
		};

		for (int32 Side = 0; Side < 2; ++Side)
		{
			Add(Side, EPersonDetail::Near, 1600);
			Add(Side, EPersonDetail::Crowd, 200);
		}
	}
}

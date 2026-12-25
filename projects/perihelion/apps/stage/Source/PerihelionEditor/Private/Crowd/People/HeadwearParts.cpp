#include "Crowd/People/PersonParts.h"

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
		 * How far over the eyes the opening of a cap's back has its middle, centimetres: a finger over its edge.
		 */
		constexpr double OpeningHeight = 7.2;

		/**
		 * Adds a rigid piece on the head from a form in the head's frame.
		 */
		void AddOnHead(FPersonParts& Parts, const FPersonMeasures& Person, const FForm& Form, const FBox& Bounds, const double CellSize, const int32 Triangles, const EPersonSurface Surface, const EPersonRegion Region)
		{
			FDynamicMesh3 Mesh = FormMesher::Closed(Form, Bounds, CellSize, Triangles);

			for (const int32 Vertex : Mesh.VertexIndicesItr())
			{
				Mesh.SetVertex(Vertex, Mesh.GetVertex(Vertex) + Person.GetOrigin());
			}

			Parts.Add(MoveTemp(Mesh), Surface, Region).Follows = [](const int32 /*Vertex*/, const FVector& /*Point*/) {
				return FBoneShares{{TEXT("head"), 1.0f}};
			};
		}
	}

	void Headwear(FPersonParts& Parts, const FPersonMeasures& Person)
	{
		const FBox Round(FVector(-13.0, -21.0, -6.0), FVector(13.0, 21.0, 16.0));

		if (Person.GetDesign().Headwear == EHeadwear::Cap || Person.GetDesign().Headwear == EHeadwear::CapBackwards)
		{
			const double Way = Person.GetDesign().Headwear == EHeadwear::Cap ? 1.0 : -1.0;
			AddOnHead(Parts, Person, [&Person, Way](const FVector& Point) {
				// The crown's six panels meet in seams; the button sits where they do.
				const double Turn = FMath::Atan2(Point.X, Point.Y) * 3.0 / UE_DOUBLE_PI;
				const double Seam = FMath::Abs(Turn - FMath::RoundToDouble(Turn));
				// The front panels stand up straighter than the head they cover.
				const double Panels = Ellipsoid(Point, FVector(0.0, 2.7 * Way, 8.4), FVector(6.9, 6.9, 5.1));
				double Crown = Join(Person.HatDistance(Point), Panels, 1.5) + 0.06 * Bump(Seam, 0.055) * FMath::SmoothStep(3.0, 6.0, Point.Z);
				// Over the strap that sizes it the back is open.
				Crown = Hollow(Crown, Ellipsoid(FVector(Point.X, 0.0, Point.Z), FVector(0.0, 0.0, OpeningHeight), FVector(3.3, 1000.0, 1.7)) + FMath::Max(0.0, 4.0 + Way * Point.Y), 0.6);
				Crown = FMath::Min(Crown, Ellipsoid(Point, FVector(0.0, -0.9, 12.5), FVector(0.8, 0.8, 0.35)));
				// The peak, bent over its middle.
				const double Along = Way * Point.Y;
				const double Bend = 4.3 + 0.12 * Way * 7.0 - 0.032 * Point.X * Point.X - 0.06 * (Along - 8.0);
				const double Peak = Within(Within(Ellipsoid(FVector(Point.X, Along, 0.0), FVector(0.0, 8.2, 0.0), FVector(8.2, 8.6, 1000.0)), FMath::Abs(Point.Z - Bend) - 0.16, 0.15), 5.0 - Along, 0.3);

				return Join(Crown, Peak, 0.35);
			}, Round, 0.22, 12000, EPersonSurface::Clothes, EPersonRegion::Headwear);
		}
		else if (Person.GetDesign().Headwear == EHeadwear::Beanie)
		{
			AddOnHead(Parts, Person, [&Person](const FVector& Point) {
				// The cuff is folded up over the crown, whose top slumps back.
				const double Edge = 2.0 + 0.32 * Point.Y;
				const double Cuff = Within(Person.HatDistance(Point) - 0.45, Point.Z - Edge - 5.0, 0.6);
				const double Slump = Ellipsoid(Point, FVector(0.0, -3.2, 9.2), FVector(6.6, 7.0, 5.0));

				return Join(Join(Person.HatDistance(Point), Slump, 2.5), Cuff, 0.25) + 0.05 * FMath::Sin(9.0 * FMath::Atan2(Point.X, Point.Y + 1.0)) * FMath::SmoothStep(6.0, 11.0, Point.Z);
			}, Round, 0.3, 9000, EPersonSurface::Clothes, EPersonRegion::Headwear);
		}
		else if (Person.GetDesign().Headwear == EHeadwear::Headphones)
		{
			AddOnHead(Parts, Person, [](const FVector& Point) {
				const FVector At = FPersonMeasures::Left(Point);
				// The band runs over the crown from cup to cup.
				const double Ring = FMath::Sqrt(FMath::Square(At.X / 0.86) + FMath::Square(At.Z - 1.0)) - 12.4;
				const double Band = Within(FMath::Max(FMath::Abs(Ring) - 0.32, FMath::Abs(At.Y + 0.8) - 1.25), 0.5 - At.Z, 0.3) - 0.12;
				const FVector Cup(9.7, -0.7, -1.2);
				const double Shell = Ellipsoid(FVector(0.0, At.Y, At.Z), FVector(0.0, Cup.Y, Cup.Z), FVector(1000.0, 3.9, 4.7));
				const double Cups = Within(Shell, FMath::Abs(At.X - Cup.X) - 1.55, 0.7);
				const double Pads = Within(Shell - 0.25, FMath::Abs(At.X - 8.3) - 0.75, 0.6);

				return FMath::Min3(Band, Cups, Pads);
			}, FBox(FVector(-13.0, -7.0, -8.0), FVector(13.0, 6.0, 15.5)), 0.24, 9000, EPersonSurface::Clothes, EPersonRegion::Plastic);
		}
	}

	void Glasses(FPersonParts& Parts, const FPersonMeasures& Person)
	{
		if (!Person.GetDesign().bWearsGlasses)
		{
			return;
		}

		/**
		 * How far inside a lens's outline a point seen from before the face lies.
		 */
		const auto Outline = [](const FVector& At) {
			return FMath::Pow(FMath::Pow(FMath::Abs(At.X - 3.3) / 2.45, 2.6) + FMath::Pow(FMath::Abs(At.Z + 0.35) / 2.05, 2.6), 1.0 / 2.6) * 2.2 - 2.2;
		};

		/**
		 * How far before the lenses' curved plane a point lies.
		 */
		const auto Before = [](const FVector& At) {
			return At.Y - (9.75 - 0.045 * At.X * At.X);
		};

		const FBox Round(FVector(-9.5, -4.0, -3.5), FVector(9.5, 11.5, 2.8));
		AddOnHead(Parts, Person, [&](const FVector& Point) {
			const FVector At = FPersonMeasures::Left(Point);
			const double Rim = FMath::Sqrt(FMath::Square(Outline(At)) + FMath::Square(Before(At))) - 0.17;
			const double Bridge = Limb(At, FVector(0.0, 10.05, 0.35), FVector(1.05, 9.75, 0.15), 0.16, 0.16);
			const double Arm =
				FMath::Min(Limb(At, FVector(5.6, 8.35, 0.4), FVector(7.75, 6.6, 0.3), 0.18, 0.14), FMath::Min(Limb(At, FVector(7.75, 6.6, 0.3), FVector(8.0, -0.6, 0.7), 0.14, 0.14), Limb(At, FVector(8.0, -0.6, 0.7), FVector(7.9, -2.4, -0.6), 0.14, 0.16)));

			return Join(FMath::Min(Rim, Arm), Bridge, 0.2);
		}, Round, 0.13, 7000, EPersonSurface::Clothes, EPersonRegion::Plastic);
		AddOnHead(Parts, Person, [&](const FVector& Point) {
			const FVector At = FPersonMeasures::Left(Point);

			return Within(Outline(At), FMath::Abs(Before(At)) - 0.07, 0.03);
		}, Round, 0.13, 1600, EPersonSurface::Lenses, EPersonRegion::Plastic);
	}
}

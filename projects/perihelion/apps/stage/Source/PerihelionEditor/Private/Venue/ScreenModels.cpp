#include "Venue/VenueModels.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"

#include "HallLayout.h"
#include "Kernel/SurfaceLayout.h"
#include "ScreenAtlas.h"
#include "StageSpace.h"

namespace Perihelion::VenueModels
{
	namespace
	{
		using namespace VenueLayout;

		/**
		 * A face turned to look the other way, toward the stage.
		 */
		const FQuat Backward = FPlanModel::Turn(FVector::YAxisVector, 180.0);

		/**
		 * A face turned to look down.
		 */
		const FQuat Downward = FPlanModel::Turn(FVector::XAxisVector, 90.0);

		/**
		 * A screen's face of a width and a height on a centre, turned.
		 */
		void Face(FPlanModel& Model, const EScreen Screen, const FVector& Centre, const double Width, const double Height, const FQuat& Rotation = FQuat::Identity)
		{
			Model.Plane(FVector2D(Width, Height), FTransform(Rotation, Centre), static_cast<int32>(Screen));
		}

		/**
		 * The LED face of the first carrier of a kind that a point lies on, metres, looking toward the audience or away
		 * from it.
		 */
		const ScreenAtlas::FFace* FaceAt(const ECarrier Carrier, const FVector& Point, const bool bIsBack)
		{
			return ScreenAtlas::Faces().FindByPredicate([&](const ScreenAtlas::FFace& Face) {
				const FVector Away = (Point - Face.Panel.Centre).GetAbs();

				return Face.Carrier == Carrier && Face.CarrierIndex == 0 && Face.bIsBack == bIsBack && Away.X < Face.Panel.Width / 2.0 && Away.Y < Face.Panel.Height / 2.0 && Away.Z < 0.001;
			});
		}

		/**
		 * Lays the triangles of a material out on the atlas, each where the picture of its face is, in the layer
		 * `SurfaceLayout::AtlasLayer`.
		 */
		void LayOutOnAtlas(FPlanModel& Model, const ECarrier Carrier, const int32 Material)
		{
			Model.Reshape([Carrier, Material](UE::Geometry::FDynamicMesh3& Mesh) {
				Mesh.Attributes()->SetNumUVLayers(SurfaceLayout::AtlasLayer + 1);
				const UE::Geometry::FDynamicMeshUVOverlay& Pieces = *Mesh.Attributes()->GetUVLayer(SurfaceLayout::PieceLayer);
				UE::Geometry::FDynamicMeshUVOverlay& Atlas = *Mesh.Attributes()->GetUVLayer(SurfaceLayout::AtlasLayer);

				for (const int32 Triangle : Mesh.TriangleIndicesItr())
				{
					if (Mesh.Attributes()->GetMaterialID()->GetValue(Triangle) != Material)
					{
						continue;
					}

					const ScreenAtlas::FFace* const Face = FaceAt(Carrier, Mesh.GetTriCentroid(Triangle) / StageSpace::CentimetresPerMetre, Mesh.GetTriNormal(Triangle).Z < 0.0);
					checkf(Face, TEXT("Every LED face of the stage has its place on the atlas."));
					const FBox2D Place = ScreenAtlas::Coordinates(*Face);
					const UE::Geometry::FIndex3i Corners = Pieces.GetTriangle(Triangle);
					UE::Geometry::FIndex3i Laid;

					for (int32 Corner = 0; Corner < 3; ++Corner)
					{
						Laid[Corner] = Atlas.AppendElement(FVector2f(Place.Min + FVector2D(Pieces.GetElement(Corners[Corner])) * Place.GetSize()));
					}

					Atlas.SetTriangle(Triangle, Laid);
				}
			});
		}
	}

	FPlanModel Screens()
	{
		constexpr int32 Strip = static_cast<int32>(EScreen::Strip);
		FPlanModel Screens = FPlanModel::ForStructure();

		for (const FPanel& Screen : FramedScreens())
		{
			Face(Screens, EScreen::Led, Screen.Centre, Screen.Width, Screen.Height);
		}

		const FPanel Booth = BoothScreen();
		Face(Screens, EScreen::Led, Booth.Centre, Booth.Width, Booth.Height);

		// Each balcony's fascia carries a strip on a rail, along both sides and across the back: well before the
		// fascia, whose Nanite mesh may stand a little farther out than modelled where the back of the hall sees it
		// small.
		for (int32 Balcony = 0; Balcony < BalconyCount; ++Balcony)
		{
			constexpr double Proud = 0.05;
			const double Height = FirstBalconyHeight + BalconySpacing * Balcony + 0.5;

			Screens.Block(FVector(0.0, Height, HallLayout::BackStandFront - Proud), FVector(BackBalconyWidth, 0.05, 0.04), 0.0, Strip);

			for (const double Side : {-1.0, 1.0})
			{
				Screens.Block(FVector(Side * (HallLayout::StandFront - Proud), Height, (HallLayout::BackStandFront + SideBalconyStart) / 2.0), FVector(0.04, 0.05, HallLayout::BackStandFront - SideBalconyStart), 0.0, Strip);
			}
		}

		for (const double X : Spines())
		{
			Face(Screens, EScreen::SpineLed, FVector(X, SpineHeight, SpineCentreZ), 0.168, SpineLength, Downward);
		}

		// Each wash's beam carries a canopy of LEDs on its front and its back.
		for (const FWash& Wash : Washes())
		{
			Face(Screens, EScreen::Canopy, FVector(0.0, Wash.Height, Wash.Z + 0.31), Wash.Length, 0.148);
			Face(Screens, EScreen::Canopy, FVector(0.0, Wash.Height, Wash.Z - 0.31), Wash.Length, 0.148, Backward);
		}

		for (const FTransform& Sign : HallLayout::ExitSigns())
		{
			Face(Screens, EScreen::ExitSign, Sign.GetTranslation(), ExitSignWidth, ExitSignTall, Sign.GetRotation());
		}

		LayOutOnAtlas(Screens, ECarrier::Fixed, static_cast<int32>(EScreen::Led));

		return Screens;
	}

	FPlanModel RailScreen()
	{
		const FPanel Face = VenueLayout::RailScreen();
		FPlanModel Screen = FPlanModel::ForStructure();
		Screen.Plane(FVector2D(Face.Width, Face.Height), FTransform(Face.Centre), 0);
		LayOutOnAtlas(Screen, ECarrier::Rail, 0);

		return Screen;
	}

	FPlanModel BattenScreen()
	{
		const FPanel Face = VenueLayout::BattenScreen();
		FPlanModel Screens = FPlanModel::ForStructure();
		Screens.Plane(FVector2D(Face.Width, Face.Height), FTransform(Face.Centre), 0);
		Screens.Plane(FVector2D(Face.Width, Face.Height), FTransform(Backward, FVector(Face.Centre.X, Face.Centre.Y, -Face.Centre.Z)), 0);
		LayOutOnAtlas(Screens, ECarrier::FlownBatten, 0);

		return Screens;
	}
}

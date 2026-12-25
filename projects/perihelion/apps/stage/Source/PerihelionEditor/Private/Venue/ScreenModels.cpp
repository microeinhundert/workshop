#include "Venue/VenueModels.h"

#include "HallLayout.h"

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

		return Screens;
	}

	FPlanModel RailScreen()
	{
		const FPanel Face = VenueLayout::RailScreen();
		FPlanModel Screen = FPlanModel::ForStructure();
		Screen.Plane(FVector2D(Face.Width, Face.Height), FTransform(Face.Centre), 0);

		return Screen;
	}

	FPlanModel BattenScreen()
	{
		const FPanel Face = VenueLayout::BattenScreen();
		FPlanModel Screens = FPlanModel::ForStructure();
		Screens.Plane(FVector2D(Face.Width, Face.Height), FTransform(Face.Centre), 0);
		Screens.Plane(FVector2D(Face.Width, Face.Height), FTransform(Backward, FVector(Face.Centre.X, Face.Centre.Y, -Face.Centre.Z)), 0);

		return Screens;
	}
}

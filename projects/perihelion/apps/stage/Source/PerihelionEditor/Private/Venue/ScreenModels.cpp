#include "Venue/VenueModels.h"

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

		// Each balcony's lip carries a strip along the back wall and both side walls.
		for (int32 Balcony = 0; Balcony < BalconyCount; ++Balcony)
		{
			const double Height = FirstBalconyHeight + BalconySpacing * Balcony;

			Screens.Block(FVector(0.0, Height + 0.52, BackWall - 0.52), FVector(BackBalconyWidth, 0.045, 0.04), 0.0, Strip);

			for (const double Side : {-1.0, 1.0})
			{
				Screens.Block(FVector(Side * (SideWall - 1.015), Height + 0.5, (BackWall + SideBalconyStart) / 2.0), FVector(0.04, 0.05, BackWall - SideBalconyStart), 0.0, Strip);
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

		// Every wall column carries an exit sign that looks across the hall.
		for (const double Side : {-1.0, 1.0})
		{
			for (const double Z : WallColumns())
			{
				Face(Screens, EScreen::ExitSign, FVector(Side * ExitSignFace, ExitSignHeight, Z), ExitSignWidth, ExitSignTall, FPlanModel::Turn(FVector::YAxisVector, -90.0 * Side));
			}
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

#include "Props/FrontOfHouseMeshes.h"

#include "Math/RandomStream.h"

#include "FrontOfHouse.h"

namespace Perihelion::FrontOfHouseMeshes
{
	namespace
	{
		/**
		 * The material id of the desks' and the cases' coated housings.
		 */
		constexpr int32 Body = FinishMaterialId(EFinish::CoatedBody);

		/**
		 * The material id of the aluminium: the cases' edges, the fader caps, the riser's nosing.
		 */
		constexpr int32 Trim = FinishMaterialId(EFinish::MachinedTrim);

		/**
		 * The material id of the matte parts: slots, cables, the riser's floor.
		 */
		constexpr int32 Matte = FinishMaterialId(EFinish::Matte);

		/**
		 * The material id of the screens.
		 */
		constexpr int32 Screen = FinishMaterialId(EFinish::DeskSheet);

		/**
		 * The material id of the meter bridge.
		 */
		constexpr int32 Meters = FinishMaterialId(EFinish::MeterBars);

		/**
		 * The colours the keys of a desk are lit in.
		 */
		constexpr int32 KeyColours[] = {FinishMaterialId(EFinish::LitControlCyan), FinishMaterialId(EFinish::LitControlAmber), FinishMaterialId(EFinish::LitControlGreen)};

		/**
		 * A road case standing on the origin: a box with aluminium edges, a recessed handle on its two long sides and
		 * four castors.
		 */
		FPlanModel RoadCase(const FVector& Size)
		{
			FPlanModel Model = FPlanModel::ForProp();
			constexpr double Castor = 0.11;
			const FVector Half = Size / 2.0;
			const FVector Centre(0.0, Castor + Half.Y, 0.0);
			Model.Block(Centre, Size, 0.006, Body);

			for (const double Across : {-1.0, 1.0})
			{
				for (const double Along : {-1.0, 1.0})
				{
					Model.Block(Centre + FVector(Across * Half.X, 0.0, Along * Half.Z), FVector(0.03, Size.Y + 0.006, 0.03), 0.004, Trim);
					Model.Block(Centre + FVector(0.0, Across * Half.Y, Along * Half.Z), FVector(Size.X, 0.03, 0.03), 0.004, Trim);
					Model.Block(Centre + FVector(Along * Half.X, Across * Half.Y, 0.0), FVector(0.03, 0.03, Size.Z), 0.004, Trim);
					Model.Drum(FVector(Across * (Half.X - 0.09), 0.05, Along * (Half.Z - 0.09)), FVector::XAxisVector, 0.05, 0.036, 0.008, Matte);
				}

				Model.Block(Centre + FVector(0.0, 0.05, Across * (Half.Z + 0.002)), FVector(0.16, 0.1, 0.012), 0.004, Trim);
				Model.Rod(Centre + FVector(-0.05, 0.03, Across * (Half.Z + 0.012)), Centre + FVector(0.05, 0.03, Across * (Half.Z + 0.012)), 0.008, Matte);
			}

			return Model;
		}

		/**
		 * A rack of outboard gear standing on the origin, its fronts toward the crew (+z): units of one to three
		 * heights with a few lamps each.
		 */
		FPlanModel Rack(const int32 Seed)
		{
			FPlanModel Model = RoadCase(FVector(0.62, 0.92, 0.7));
			const FRandomStream Stream(Seed);
			constexpr double Unit = 0.0445;
			int32 Height = 0;

			while (Height < 17)
			{
				const int32 Units = Stream.RandRange(1, 3);
				const double Y = 0.17 + Unit * (Height + Units / 2.0);
				Model.Block(FVector(0.0, Y, 0.352), FVector(0.483, Unit * Units - 0.003, 0.014), 0.002, Units == 2 ? Matte : Body);

				for (int32 Lamp = 0; Lamp < 2 + Units; ++Lamp)
				{
					Model.Block(FVector(0.2 - 0.022 * Lamp, Y, 0.361), FVector(0.008, 0.005, 0.004), 0.0, KeyColours[Stream.RandRange(0, 2)]);
				}

				if (Units > 1)
				{
					Model.Drum(FVector(-0.15, Y, 0.367), FVector::ZAxisVector, 0.017, 0.018, 0.003, Trim);
				}

				Height += Units;
			}

			return Model;
		}

		/**
		 * The sound's desk standing on the origin, its operator at +z: a DiGiCo Quantum 7's size on a table rack, its
		 * surface sloping toward the operator, three touch screens over its keys and a meter bridge over them.
		 */
		FPlanModel SoundDesk()
		{
			FPlanModel Model = FPlanModel::ForProp();

			// The table: two trestles and the two racks that stand under it.
			for (const double Side : {-1.0, 1.0})
			{
				Model.Rod(FVector(0.6 * Side, 0.03, -0.32), FVector(0.6 * Side, 0.03, 0.32), 0.025, Trim);
				Model.Rod(FVector(0.6 * Side, 0.03, 0.0), FVector(0.6 * Side, 0.8, 0.0), 0.025, Trim);
				Model.Block(FVector(0.3 * Side, 0.36, -0.02), FVector(0.5, 0.56, 0.55), 0.008, Body);
			}

			FPlanModel Surface = FPlanModel::ForProp();
			Surface.Block(FVector(0.0, 0.0, 0.0), FVector(1.496, 0.15, 0.82), 0.02, Body);
			Surface.Block(FVector(0.0, 0.02, 0.41), FVector(1.47, 0.09, 0.06), 0.03, Matte);

			for (int32 Channel = 0; Channel < 36; ++Channel)
			{
				// Three banks of twelve faders, each with its keys over it and an encoder.
				const int32 Bank = Channel / 12;
				const double X = -0.66 + 0.036 * Channel + 0.02 * Bank;
				Surface.Block(FVector(X, 0.076, 0.24), FVector(0.004, 0.003, 0.11), 0.0, Matte);
				Surface.Block(FVector(X, 0.084, 0.24 + 0.045 * FMath::Sin(1.7 * Channel)), FVector(0.013, 0.016, 0.024), 0.003, Trim);
				Surface.Block(FVector(X, 0.079, 0.155), FVector(0.013, 0.007, 0.009), 0.0, KeyColours[(Channel / 3) % 3]);
				Surface.Block(FVector(X, 0.079, 0.135), FVector(0.013, 0.007, 0.009), 0.0, Matte);
				Surface.Drum(FVector(X, 0.085, 0.095), FVector::YAxisVector, 0.009, 0.018, 0.002, Body);
			}

			for (int32 Panel = -1; Panel <= 1; ++Panel)
			{
				// A 15-inch screen lies over each bank, raised a little toward its operator.
				const FQuat Tilt = FPlanModel::Turn(FVector::XAxisVector, -62.0);
				Surface.Block(FVector(0.47 * Panel, 0.11, -0.12), FVector(0.36, 0.27, 0.03), 0.006, Matte, Tilt);
				Surface.Plane(FVector2D(0.305, 0.229), FTransform(Tilt, FVector(0.47 * Panel, 0.11, -0.12) + Tilt.RotateVector(FVector(0.0, 0.0, 0.0155))), Screen);
			}

			Model.Append(Surface, FTransform(FPlanModel::Turn(FVector::XAxisVector, 6.0), FVector(0.0, 0.9, 0.0)));

			// The meter bridge along the back.
			const FQuat Lean = FPlanModel::Turn(FVector::XAxisVector, -18.0);
			Model.Block(FVector(0.0, 1.16, -0.38), FVector(1.48, 0.22, 0.07), 0.012, Body, Lean);

			for (int32 Panel = -1; Panel <= 1; ++Panel)
			{
				Model.Plane(FVector2D(0.44, 0.13), FTransform(Lean, FVector(0.48 * Panel, 1.16, -0.38) + Lean.RotateVector(FVector(0.0, 0.0, 0.0355))), Meters);
			}

			return Model;
		}

		/**
		 * The lighting's desk standing on the origin, its operator at +z: a grandMA3 full-size's size on its case, with
		 * its row of letterbox screens over the playbacks and its wing of three screens folded up behind.
		 */
		FPlanModel LightDesk()
		{
			FPlanModel Model = FPlanModel::ForProp();
			Model.Append(RoadCase(FVector(1.3, 0.68, 0.72)));

			FPlanModel Surface = FPlanModel::ForProp();
			Surface.Block(FVector(0.0, 0.0, 0.0), FVector(1.256, 0.12, 0.62), 0.015, Body);
			Surface.Block(FVector(0.0, 0.005, 0.315), FVector(1.23, 0.07, 0.05), 0.025, Matte);

			for (int32 Fader = 0; Fader < 15; ++Fader)
			{
				const double X = -0.57 + 0.056 * Fader;
				Surface.Block(FVector(X, 0.061, 0.19), FVector(0.004, 0.003, 0.1), 0.0, Matte);
				Surface.Block(FVector(X, 0.069, 0.19 + 0.04 * FMath::Cos(2.3 * Fader)), FVector(0.017, 0.015, 0.022), 0.003, Trim);

				for (int32 Row = 0; Row < 3; ++Row)
				{
					Surface.Block(FVector(X, 0.064, 0.115 - 0.026 * Row), FVector(0.02, 0.008, 0.017), 0.002, KeyColours[(Fader + 2 * Row) % 3]);
				}
			}

			for (int32 Key = 0; Key < 40; ++Key)
			{
				const int32 Row = Key / 8;
				Surface.Block(FVector(0.31 + 0.036 * (Key % 8), 0.064, 0.23 - 0.03 * Row), FVector(0.026, 0.009, 0.02), 0.003, Key % 11 == 0 ? KeyColours[1] : Matte);
			}

			const FQuat Tilt = FPlanModel::Turn(FVector::XAxisVector, -65.0);

			for (int32 Panel = -1; Panel <= 1; ++Panel)
			{
				// The letterbox screens, 14.9 inches each.
				const FVector Centre(0.4 * Panel, 0.075, -0.05);
				Surface.Block(Centre, FVector(0.39, 0.125, 0.02), 0.004, Matte, Tilt);
				Surface.Plane(FVector2D(0.365, 0.1), FTransform(Tilt, Centre + Tilt.RotateVector(FVector(0.0, 0.0, 0.0105))), Screen);
				Surface.Drum(FVector(0.3 + 0.07 * Panel + 0.12, 0.075, 0.05), FVector::YAxisVector, 0.017, 0.028, 0.004, Trim);
			}

			Model.Append(Surface, FTransform(FPlanModel::Turn(FVector::XAxisVector, 7.0), FVector(0.0, 0.87, 0.02)));

			const FQuat Lean = FPlanModel::Turn(FVector::XAxisVector, -14.0);

			for (int32 Panel = -1; Panel <= 1; ++Panel)
			{
				// The wing's screens, 15.6 inches each.
				const FVector Centre(0.41 * Panel, 1.09, -0.3);
				Model.Block(Centre, FVector(0.4, 0.25, 0.035), 0.008, Body, Lean);
				Model.Plane(FVector2D(0.345, 0.194), FTransform(Lean, Centre + Lean.RotateVector(FVector(0.0, 0.0, 0.0182))), Screen);
			}

			return Model;
		}

		/**
		 * The video's table standing on the origin, its operator at +z: two computer displays on their stands, a
		 * keyboard, a small key panel and the machines under it.
		 */
		FPlanModel VideoTable()
		{
			FPlanModel Model = FPlanModel::ForProp();
			Model.Block(FVector(0.0, 0.74, 0.0), FVector(1.3, 0.03, 0.62), 0.004, Matte);

			for (const double Side : {-1.0, 1.0})
			{
				for (const double End : {-1.0, 1.0})
				{
					Model.Rod(FVector(0.6 * Side, 0.0, 0.27 * End), FVector(0.6 * Side, 0.73, 0.27 * End), 0.016, Trim);
				}

				// A 24-inch display, turned in toward the chair.
				const FQuat Turned = FPlanModel::Turn(FVector::YAxisVector, -11.0 * Side) * FPlanModel::Turn(FVector::XAxisVector, -6.0);
				const FVector Centre(0.3 * Side, 1.02, -0.14);
				Model.Block(Centre, FVector(0.555, 0.335, 0.025), 0.006, Body, Turned);
				Model.Plane(FVector2D(0.53, 0.3), FTransform(Turned, Centre + Turned.RotateVector(FVector(0.0, 0.0, 0.0132))), Screen);
				Model.Rod(FVector(0.3 * Side, 0.755, -0.18), FVector(0.3 * Side, 0.98, -0.17), 0.018, Trim);
				Model.Block(FVector(0.3 * Side, 0.76, -0.17), FVector(0.24, 0.012, 0.18), 0.004, Trim);
				Model.Append(RoadCase(FVector(0.5, 0.42, 0.5)), FTransform(FVector(0.31 * Side, 0.0, -0.02)));
			}

			Model.Block(FVector(-0.12, 0.766, 0.16), FVector(0.43, 0.018, 0.13), 0.004, Matte);
			Model.Block(FVector(0.31, 0.772, 0.16), FVector(0.2, 0.03, 0.13), 0.006, Body);

			for (int32 Key = 0; Key < 15; ++Key)
			{
				const int32 Row = Key / 5;
				Model.Block(FVector(0.235 + 0.0375 * (Key % 5), 0.789, 0.12 + 0.036 * Row), FVector(0.026, 0.006, 0.026), 0.002, KeyColours[(2 * Key) % 3]);
			}

			return Model;
		}

		/**
		 * The lighting's riser: legs, a frame, a floor of two decks and an aluminium nosing round it.
		 */
		void AddRiser(FPlanModel& Model)
		{
			using namespace FrontOfHouse;

			constexpr double Depth = BackZ - RiserZ;
			constexpr double Middle = (RiserZ + BackZ) / 2.0;

			for (const double Side : {-1.0, 1.0})
			{
				Model.Block(FVector(Side * HalfWidth / 2.0, RiserHeight - 0.045, Middle), FVector(HalfWidth - 0.004, 0.09, Depth), 0.004, Matte);
				Model.Block(FVector(Side * (HalfWidth + 0.004), RiserHeight - 0.045, Middle), FVector(0.012, 0.092, Depth), 0.002, Trim);

				for (const double End : {-1.0, 1.0})
				{
					Model.Block(FVector(Side * HalfWidth / 2.0, RiserHeight - 0.045, Middle + End * (Depth / 2.0 + 0.004)), FVector(HalfWidth, 0.092, 0.012), 0.002, Trim);

					for (const double Across : {0.08, 0.96})
					{
						Model.Rod(FVector(Side * Across * HalfWidth, 0.0, Middle + 0.9 * End * Depth / 2.0), FVector(Side * Across * HalfWidth, RiserHeight - 0.09, Middle + 0.9 * End * Depth / 2.0), 0.024, Trim);
					}
				}
			}
		}

		/**
		 * The lamps on their goosenecks.
		 */
		void AddLamps(FPlanModel& Model)
		{
			for (const FrontOfHouse::FDeskLamp& Lamp : FrontOfHouse::Lamps())
			{
				Model.Drum(Lamp.Foot + FVector(0.0, 0.015, 0.0), FVector::YAxisVector, 0.011, 0.03, 0.002, Trim);
				Model.Cable({Lamp.Foot, Lamp.Foot + FVector(0.0, 0.2, 0.0), FMath::Lerp(Lamp.Foot, Lamp.Head, 0.5) + FVector(0.0, 0.19, 0.0), Lamp.Head}, 0.004, Matte);
				Model.Drum(Lamp.Head, Lamp.Beam, 0.014, 0.06, 0.004, Body);
			}
		}
	}

	FPlanModel FrontOfHouse()
	{
		using namespace FrontOfHouse;

		FPlanModel Model = FPlanModel::ForProp();
		AddRiser(Model);
		Model.Append(SoundDesk(), FTransform(FrontOfHouse::SoundDesk));
		Model.Append(LightDesk(), FTransform(FrontOfHouse::LightDesk));
		Model.Append(VideoTable(), FTransform(FrontOfHouse::VideoTable));
		Model.Append(Rack(3), FTransform(FPlanModel::Turn(FVector::YAxisVector, -24.0), FVector(1.32, 0.0, FrontZ + 1.05)));
		Model.Append(Rack(8), FTransform(FPlanModel::Turn(FVector::YAxisVector, 24.0), FVector(-1.32, 0.0, FrontZ + 1.05)));

		// The empty cases, pushed together behind the riser.
		Model.Append(RoadCase(FVector(1.1, 0.75, 0.55)), FTransform(FPlanModel::Turn(FVector::YAxisVector, 3.0), FVector(1.05, 0.0, BackZ + 0.42)));
		Model.Append(RoadCase(FVector(0.75, 0.55, 0.55)), FTransform(FPlanModel::Turn(FVector::YAxisVector, -4.0), FVector(0.05, 0.0, BackZ + 0.42)));
		AddLamps(Model);

		// The multicore from the stage's side, over the floor to the racks and up onto the riser.
		for (int32 Lead = 0; Lead < 3; ++Lead)
		{
			const double X = -1.62 + 0.05 * Lead;
			Model.Cable({FVector(X, 0.013, FrontZ - 0.55), FVector(X + 0.02, 0.013, FrontZ + 0.4), FVector(X - 0.01, 0.013, FrontZ + 1.5), FVector(X + 0.03, 0.013, RiserZ - 0.16), FVector(X + 0.06, RiserHeight + 0.013, RiserZ + 0.06),
							FVector(X + 0.2, RiserHeight + 0.013, RiserZ + 0.3)},
				0.012, Matte);
		}

		return Model;
	}
}

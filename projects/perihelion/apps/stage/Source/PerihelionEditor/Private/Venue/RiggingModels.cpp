#include "Venue/VenueModels.h"

namespace Perihelion::VenueModels
{
	namespace
	{
		using namespace VenueLayout;

		constexpr int32 Coated = FinishMaterialId(EFinish::CoatedBody);
		constexpr int32 Machined = FinishMaterialId(EFinish::MachinedTrim);
		constexpr int32 Matte = FinishMaterialId(EFinish::Matte);

		/** A truss's bays: about a metre each, so a 9 m truss has nine. */
		int32 TrussBays(const double Length)
		{
			return FMath::Max(1, FMath::CeilToInt32(Length - 0.001));
		}

		/** A truss's verticals stand at every third node and at both ends. */
		constexpr int32 VerticalEvery = 3;

		/** A truss's couplers: sleeves over each chord's ends, 8 cm long and 30 % wider than the chord. */
		constexpr double CouplerLength = 0.08;
		constexpr double CouplerWidening = 1.3;

		/** A carrier beam across the hall under the roof: an I-beam 83 m long, its web 36 cm deep. */
		void Carrier(FPlanModel& Steel, const double Z)
		{
			Steel.Block(FVector(0.0, RoofHeight, Z), FVector(83.0, 0.36, 0.105), 0.0, Matte);

			for (const double Flange : {-0.19, 0.19})
			{
				Steel.Block(FVector(0.0, RoofHeight + Flange, Z), FVector(83.0, 0.046, 0.42), 0.0, Coated);
			}
		}

		/** A chain hoist under a carrier: its beam clamp, its body and its hook block. */
		void Pick(FPlanModel& Steel, const double X, const double Z)
		{
			Steel.Block(FVector(X, 22.72, Z), FVector(0.46, 0.18, 0.44), 0.015, Coated);
			Steel.Block(FVector(X, 22.49, Z), FVector(0.31, 0.32, 0.28), 0.032, Matte);
			Steel.Rod(FVector(X, 22.275, Z), FVector(X, 22.365, Z), 0.081, Machined);
		}

		/** A hang bar's seven drops, 1.5 m in from its ends: a pick, a chain down to the bar and a bridle onto its top chords. */
		void HangBarDrops(FPlanModel& Steel, const FHangBar& Bar)
		{
			for (int32 Drop = -3; Drop <= 3; ++Drop)
			{
				const double X = Drop * (Bar.Length - 3.0) / 6.0;
				const FVector Knot(X, Bar.Height + 0.58, Bar.Z);

				Pick(Steel, X, Bar.Z);
				Steel.Rod(FVector(X, 22.36, Bar.Z), Knot, 0.036, Machined);

				for (const double Side : {-1.0, 1.0})
				{
					Steel.Rod(Knot, FVector(X, Bar.Height + 0.26, Bar.Z + Side * 0.28), 0.036, Machined);
				}
			}
		}

		/** A wing's steel: its tower's foot, four brackets from the tower to the screen's back, and the riser that lifts the screen off the deck to 2.4 cm under its bottom edge, taller further out. */
		void WingSteel(FPlanModel& Steel, const FPanel& Wing)
		{
			const FVector Tower = WingTower(Wing);
			const double Riser = FMath::Max(Wing.Centre.Y - Wing.Height / 2.0 - 0.024 - 1.47, 0.0);

			Steel.Block(FVector(Tower.X, 1.516, Tower.Z), FVector(0.9, 0.103, 0.78), 0.014, Coated);

			for (const double Height : {4.0, 8.0, 12.0, 16.0})
			{
				Steel.Block(FVector(Tower.X, Height, (Tower.Z + Wing.Centre.Z) / 2.0), FVector(0.74, 0.12, 0.19), 0.016, Machined);
			}

			if (Riser > 0.0)
			{
				Steel.Block(FVector(Wing.Centre.X, 1.47 + Riser / 2.0, Wing.Centre.Z - 0.16), FVector(Wing.Width - 0.37, Riser, 0.28), 0.0, Matte);
			}
		}

		/** A wash's beam under its canopies and its two mounts with their rods up to the roof. */
		void WashSteel(FPlanModel& Steel, const FWash& Wash)
		{
			Steel.Block(FVector(0.0, Wash.Height, Wash.Z), FVector(Wash.Length, 0.154, 0.619), 0.0, Matte);

			for (const double Side : {-1.0, 1.0})
			{
				const FVector Mount(Side * Wash.Length * 0.42, Wash.Height + 0.61, Wash.Z);

				Steel.Block(Mount, FVector(0.21, 0.123, 0.67), 0.0, Machined);
				Steel.Rod(Mount, FVector(Mount.X, RoofHeight, Mount.Z), 0.035, Coated);
			}
		}

		/** The hoist pins on a moving root's top, 4 m either side of its centre: a crosspiece over both top chords, a post up to `Top` behind the root and an eye on it; a taller post is braced by five clamps. */
		void Suspension(FPlanModel& Mount, const double Top)
		{
			for (const double X : {-4.0, 4.0})
			{
				Mount.Block(FVector(X, 0.29, 0.0), FVector(0.19, 0.102, 0.69), 0.012, Coated);
				Mount.Block(FVector(X, (Top + 0.29) / 2.0, -0.26), FVector(0.105, Top - 0.24, 0.11), 0.015, Machined);
				Mount.Block(FVector(X, Top, -0.26), FVector(0.19, 0.14, 0.18), 0.022, Coated);
			}

			if (Top > 1.0)
			{
				for (const double X : {-4.0, -2.0, 0.0, 2.0, 4.0})
				{
					Mount.Block(FVector(X, 0.33, 0.13), FVector(0.14, 0.21, 0.33), 0.01, Machined);
				}
			}
		}
	}

	FPlanModel Truss(const FTrussType& Type)
	{
		const FTrussSection Section = TrussSection(Type.Section);
		const double HalfLength = Type.Length / 2.0;
		const double HalfHeight = Section.Height / 2.0;
		const double HalfDepth = Section.Depth / 2.0;
		const int32 Bays = TrussBays(Type.Length);
		const double Bay = Type.Length / Bays;
		FPlanModel Model = FPlanModel::ForStructure();

		// The end nodes sit a vertical's radius in from the ends, so nothing stands proud of the chords and two trusses meet flush.
		const auto NodeX = [&](const int32 Node) {
			return FMath::Clamp(-HalfLength + Bay * Node, -HalfLength + Section.VerticalRadius, HalfLength - Section.VerticalRadius);
		};

		for (const double Y : {-HalfHeight, HalfHeight})
		{
			for (const double Z : {-HalfDepth, HalfDepth})
			{
				Model.Rod(FVector(-HalfLength, Y, Z), FVector(HalfLength, Y, Z), Section.ChordRadius, Machined);

				for (const double End : {-1.0, 1.0})
				{
					Model.Rod(FVector(End * HalfLength, Y, Z), FVector(End * (HalfLength - CouplerLength), Y, Z), Section.ChordRadius * CouplerWidening, Machined);
				}
			}
		}

		for (int32 Node = 0; Node < Bays; ++Node)
		{
			const double X = NodeX(Node);
			const double NextX = NodeX(Node + 1);
			const double Rise = Node % 2 == 0 ? HalfHeight : -HalfHeight;

			for (const double Z : {-HalfDepth, HalfDepth})
			{
				Model.Rod(FVector(X, -Rise, Z), FVector(NextX, Rise, Z), Section.DiagonalRadius, Coated);
			}

			if (Node % 2 == 0)
			{
				for (const double Y : {-HalfHeight, HalfHeight})
				{
					Model.Rod(FVector(X, Y, -HalfDepth), FVector(NextX, Y, HalfDepth), Section.CrossRadius, Coated);
				}
			}
		}

		for (int32 Node = 0; Node <= Bays; ++Node)
		{
			const bool bIsEnd = Node == 0 || Node == Bays;

			if (!bIsEnd && Node % VerticalEvery != 0)
			{
				continue;
			}

			const double X = NodeX(Node);

			for (const double Z : {-HalfDepth, HalfDepth})
			{
				Model.Rod(FVector(X, -HalfHeight, Z), FVector(X, HalfHeight, Z), Section.VerticalRadius, Machined);
			}

			if (bIsEnd)
			{
				for (const double Y : {-HalfHeight, HalfHeight})
				{
					Model.Rod(FVector(X, Y, -HalfDepth), FVector(X, Y, HalfDepth), Section.VerticalRadius, Machined);
				}
			}
		}

		return Model;
	}

	FPlanModel Cable()
	{
		FPlanModel Model = FPlanModel::ForStructure();
		Model.Rod(FVector(0.0, -0.5, 0.0), FVector(0.0, 0.5, 0.0), 0.031, Coated);

		return Model;
	}

	FPlanModel DisplayFrame(const double Width, const double Height)
	{
		const FVector2D Outline = DisplayFrameOutline({.Width = Width, .Height = Height});
		const int32 Columns = FMath::CeilToInt32(Width);
		const int32 Rows = FMath::CeilToInt32(Height);
		FPlanModel Frame = FPlanModel::ForStructure();

		Frame.Block(FVector(0.0, 0.0, -0.116), FVector(Outline.X, Outline.Y, 0.204), 0.028, Matte);

		for (const double Side : {-1.0, 1.0})
		{
			const double EdgeX = Side * (Width / 2.0 + 0.019);
			const double EdgeY = Side * (Height / 2.0 + 0.021);

			Frame.Rod(FVector(EdgeX, -Height / 2.0, 0.006), FVector(EdgeX, Height / 2.0, 0.006), 0.017, Machined);
			Frame.Rod(FVector(-Width / 2.0, EdgeY, 0.0), FVector(Width / 2.0, EdgeY, 0.0), 0.021, Machined);
		}

		for (int32 Column = 0; Column < Columns; ++Column)
		{
			Frame.Block(FVector(Column + 0.5 - Width / 2.0, 0.0, -0.235), FVector(0.06, Height, 0.073), 0.0, Coated);
		}

		for (int32 Row = 0; Row < Rows; ++Row)
		{
			Frame.Block(FVector(0.0, Row + 0.5 - Height / 2.0, -0.25), FVector(Width, 0.052, 0.095), 0.0, Coated);
		}

		for (int32 Column = 0; Column < Columns; ++Column)
		{
			for (int32 Row = 0; Row < Rows; ++Row)
			{
				Frame.Block(FVector(Column + 0.5 - Width / 2.0, Row + 0.5 - Height / 2.0, -0.3035), FVector(0.15, 0.15, 0.012), 0.0, Machined);
			}
		}

		return Frame;
	}

	FPlanModel Frames()
	{
		FPlanModel Model = FPlanModel::ForStructure();

		for (const FPanel& Screen : FramedScreens())
		{
			Model.Append(DisplayFrame(Screen.Width, Screen.Height), FTransform(Screen.Centre));
		}

		return Model;
	}

	FPlanModel RailStrip()
	{
		// The suspension's posts reach 10 cm over the screen's top, as the design has them over its strip.
		const FPanel Screen = VenueLayout::RailScreen();
		FPlanModel Model = FPlanModel::ForStructure();
		Model.Append(DisplayFrame(Screen.Width, Screen.Height), FTransform(Screen.Centre));
		Suspension(Model, Screen.Centre.Y + Screen.Height / 2.0 + 0.1);

		return Model;
	}

	FPlanModel Batten()
	{
		const FPanel Screen = VenueLayout::BattenScreen();
		FPlanModel Model = FPlanModel::ForStructure();
		const FPlanModel Frame = DisplayFrame(Screen.Width, Screen.Height);

		// The two cabinets stand back to back, each screen facing out of the lattice, each frame a centimetre behind its screen.
		Model.Append(Frame, FTransform(FVector(Screen.Centre.X, Screen.Centre.Y, Screen.Centre.Z - 0.01)));
		Model.Append(Frame, FTransform(FPlanModel::Turn(FVector::YAxisVector, 180.0), FVector(Screen.Centre.X, Screen.Centre.Y, 0.01 - Screen.Centre.Z)));
		Suspension(Model, 0.78);

		for (const double X : {-4.0, -2.0, 0.0, 2.0, 4.0})
		{
			for (const double Y : {-0.26, 0.26})
			{
				Model.Block(FVector(X, Y, 0.0), FVector(0.12, 0.09, 0.91), 0.01, Machined);
			}
		}

		return Model;
	}

	FPlanModel Steel()
	{
		FPlanModel Steel = FPlanModel::ForStructure();

		for (const double Z : Carriers())
		{
			Carrier(Steel, Z);
		}

		for (const FHangBar& Bar : HangBars())
		{
			HangBarDrops(Steel, Bar);
		}

		for (const FHoist& Hoist : Hoists())
		{
			Pick(Steel, Hoist.Anchor.X, Hoist.Anchor.Z);
		}

		for (int32 Foot = -3; Foot <= 3; ++Foot)
		{
			Steel.Block(FVector(4.0 * Foot, 1.495, LedWall().Centre.Z - 0.12), FVector(0.52, 0.06, 0.36), 0.0, Coated);
		}

		for (const FPanel& Wing : Wings())
		{
			WingSteel(Steel, Wing);
		}

		for (const double X : Spines())
		{
			Steel.Block(FVector(X, 22.326, SpineCentreZ), FVector(0.244, 0.134, 42.0), 0.0, Matte);
		}

		for (const FPanel& Baffle : VenueLayout::Baffles())
		{
			for (int32 Stile = -5; Stile <= 5; ++Stile)
			{
				Steel.Block(FVector(6.0 * Stile, Baffle.Centre.Y - 0.08, Baffle.Centre.Z - 0.07), FVector(0.084, Baffle.Height + 0.26, 0.145), 0.0, Matte);
			}
		}

		for (const FWash& Wash : Washes())
		{
			WashSteel(Steel, Wash);
		}

		return Steel;
	}

	FPlanModel PaCabinet()
	{
		FPlanModel Cabinet = FPlanModel::ForStructure();

		Cabinet.Block(FVector::ZeroVector, FVector(1.52, 0.553, 1.02), 0.048, Coated);
		Cabinet.Block(FVector(0.0, 0.0, 0.517), FVector(1.45, 0.49, 0.038), 0.018, FinishMaterialId(EFinish::PerforatedGrille));
		Cabinet.Block(FVector(0.0, -0.171, 0.544), FVector(0.103, 0.038, 0.015), 0.006, Machined);

		for (const double Side : {-1.0, 1.0})
		{
			// The grille's trim.
			Cabinet.Rod(FVector(-0.73, 0.237 * Side, 0.54), FVector(0.73, 0.237 * Side, 0.54), 0.009, Machined);
			Cabinet.Rod(FVector(0.712 * Side, -0.236, 0.54), FVector(0.712 * Side, 0.236, 0.54), 0.009, Machined);

			for (int32 Screw = 0; Screw < 5; ++Screw)
			{
				const FVector Head(0.691 * Side, -0.19 + 0.095 * Screw, 0.546);

				Cabinet.Rod(Head - FVector(0.0, 0.0, 0.006), Head + FVector(0.0, 0.0, 0.006), 0.009, Machined);
			}

			for (const double Corner : {-1.0, 1.0})
			{
				Cabinet.Block(FVector(Side * 0.721, Corner * 0.191, 0.54), FVector(0.047, 0.061, 0.018), 0.008, Machined);
			}

			// The rigging plate on each side with its two locking pins.
			Cabinet.Block(FVector(0.776 * Side, 0.0, -0.344), FVector(0.042, 0.522, 0.105), 0.014, Machined);

			for (const double Pin : {-1.0, 1.0})
			{
				const FVector Centre(0.802 * Side, 0.186 * Pin, -0.344);

				Cabinet.Rod(Centre - FVector(0.009, 0.0, 0.0), Centre + FVector(0.009, 0.0, 0.0), 0.032, Matte);
			}

			// The side panels with their recessed handles, and the rear feet.
			Cabinet.Block(FVector(Side * 0.753, 0.0, 0.0), FVector(0.058, 0.54, 0.91), 0.027, Matte);
			Cabinet.Block(FVector(Side * 0.782, 0.0, 0.085), FVector(0.014, 0.225, 0.327), 0.006, Coated);
			Cabinet.Block(FVector(Side * 0.79, 0.0, 0.085), FVector(0.017, 0.155, 0.264), 0.006, Matte);
			Cabinet.Block(FVector(Side * 0.64, 0.0, -0.52), FVector(0.12, 0.43, 0.042), 0.016, Machined);
		}

		return Cabinet;
	}

	FPlanModel PaRigging()
	{
		FPlanModel Rigging = FPlanModel::ForStructure();
		const TConstArrayView<FPaCabinet> Array = PaCabinets().Left(15);
		const double ArrayX = Array[0].Centre.X;

		const auto OnCabinet = [ArrayX](const FPaCabinet& Cabinet, const FVector& Local) {
			return FVector(-ArrayX, 0.0, 0.0) + Cabinet.Centre + FPlanModel::Turn(FVector::XAxisVector, Cabinet.TiltDegrees).RotateVector(Local);
		};

		for (const double Side : {-1.0, 1.0})
		{
			Rigging.Block(FVector(0.65 * Side, RoofHeight, 3.0), FVector(0.34, 0.31, 0.4), 0.016, Coated);
			Rigging.Rod(FVector(0.776 * Side, 17.19, 2.656), FVector(0.72 * Side, 17.4, 2.656), 0.047, Machined);

			// The link bars from each cabinet's foot to the next one's head, front and back.
			for (int32 Index = 0; Index + 1 < Array.Num(); ++Index)
			{
				for (const double Depth : {-0.344, 0.32})
				{
					Rigging.Rod(OnCabinet(Array[Index], FVector(0.776 * Side, -0.184, Depth)), OnCabinet(Array[Index + 1], FVector(0.776 * Side, 0.184, Depth)), 0.032, Machined);
				}
			}
		}

		// The hang bumper over the array, its bridles up to the picks, and the looms running down its back.
		const FVector Bumper(0.0, 17.36, 3.0);

		Rigging.Block(Bumper, FVector(1.61, 0.12, 1.14), 0.026, Machined);
		Rigging.Block(Bumper + FVector(0.0, 0.92, 0.0), FVector(0.82, 0.1, 0.15), 0.014, Machined);

		for (const double Side : {-1.0, 1.0})
		{
			const FVector Loom[] = {FVector(0.45 * Side, 5.64, 0.0), FVector(0.48 * Side, 1.3, -0.56), FVector(0.52 * Side, -0.28, -0.71), FVector(0.45 * Side, -3.6, -0.72), FVector(0.55 * Side, -6.5, -1.03), FVector(0.48 * Side, -8.14, -1.84)};
			TArray<FVector> Path;

			for (const FVector& Point : Loom)
			{
				Path.Add(Bumper + Point);
			}

			Rigging.Cable(Path, 0.027, Matte);
			Rigging.Rod(Bumper + FVector(0.66 * Side, 0.06, 0.47), Bumper + FVector(0.35 * Side, 0.92, 0.0), 0.025, Coated);
			Rigging.Rod(Bumper + FVector(0.66 * Side, 0.06, -0.47), Bumper + FVector(0.35 * Side, 0.92, 0.0), 0.025, Coated);
			Rigging.Rod(Bumper + FVector(0.35 * Side, 0.92, 0.0), Bumper + FVector(0.65 * Side, 5.7, 0.0), 0.037, Coated);
		}

		return Rigging;
	}
}

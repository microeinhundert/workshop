#include "Venue/VenueModels.h"

namespace Perihelion::VenueModels
{
	namespace
	{
		using namespace VenueLayout;

		constexpr int32 Coated = SlotOf(EFinish::CoatedBody);
		constexpr int32 Machined = SlotOf(EFinish::MachinedTrim);
		constexpr int32 Matte = SlotOf(EFinish::Matte);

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
		void Carrier(FVenueModel& Steel, const double Z)
		{
			Steel.Box(Matte, FVector(0.0, RoofHeight, Z), FVector(83.0, 0.36, 0.105));

			for (const double Flange : {-0.19, 0.19})
			{
				Steel.Box(Coated, FVector(0.0, RoofHeight + Flange, Z), FVector(83.0, 0.046, 0.42));
			}
		}

		/** A chain hoist under a carrier: its beam clamp, its body and its hook block. */
		void Pick(FVenueModel& Steel, const double X, const double Z)
		{
			Steel.RoundedBox(Coated, FVector(X, 22.72, Z), FVector(0.46, 0.18, 0.44), 0.015);
			Steel.RoundedBox(Matte, FVector(X, 22.49, Z), FVector(0.31, 0.32, 0.28), 0.032);
			Steel.Tube(Machined, FVector(X, 22.275, Z), FVector(X, 22.365, Z), 0.081);
		}

		/** A hang bar's seven drops, 1.5 m in from its ends: a pick, a chain down to the bar and a bridle onto its top chords. */
		void HangBarDrops(FVenueModel& Steel, const FHangBar& Bar)
		{
			for (int32 Drop = -3; Drop <= 3; ++Drop)
			{
				const double X = Drop * (Bar.Length - 3.0) / 6.0;
				const FVector Knot(X, Bar.Height + 0.58, Bar.Z);

				Pick(Steel, X, Bar.Z);
				Steel.Tube(Machined, FVector(X, 22.36, Bar.Z), Knot, 0.036);

				for (const double Side : {-1.0, 1.0})
				{
					Steel.Tube(Machined, Knot, FVector(X, Bar.Height + 0.26, Bar.Z + Side * 0.28), 0.036);
				}
			}
		}

		/** A wing's steel, `Index` 0 innermost: its tower's foot and four shelves, and the riser that lifts the screen off the deck, taller further out. */
		void WingSteel(FVenueModel& Steel, const FPanel& Wing, const int32 Index)
		{
			const double Side = FMath::Sign(Wing.Centre.X);
			const double TowerX = Wing.Centre.X + Side * 2.47;
			const double TowerZ = Wing.Centre.Z - 0.19;
			const double Riser = 0.056 + 0.4 * Index;

			Steel.RoundedBox(Coated, FVector(TowerX, 1.516, TowerZ), FVector(0.9, 0.103, 0.78), 0.014);

			for (const double Height : {4.0, 8.0, 12.0, 16.0})
			{
				Steel.RoundedBox(Machined, FVector(TowerX - Side * 0.35, Height, TowerZ), FVector(0.74, 0.12, 0.19), 0.016);
			}

			Steel.Box(Matte, FVector(Wing.Centre.X, 1.47 + Riser / 2.0, Wing.Centre.Z - 0.16), FVector(3.98, Riser, 0.28));
		}

		/** A wash's beam under its canopies and its two mounts with their rods up to the roof. */
		void WashSteel(FVenueModel& Steel, const FWash& Wash)
		{
			Steel.Box(Matte, FVector(0.0, Wash.Height, Wash.Z), FVector(Wash.Length, 0.154, 0.619));

			for (const double Side : {-1.0, 1.0})
			{
				const FVector Mount(Side * Wash.Length * 0.42, Wash.Height + 0.61, Wash.Z);

				Steel.Box(Machined, Mount, FVector(0.21, 0.123, 0.67));
				Steel.Tube(Coated, Mount, FVector(Mount.X, RoofHeight, Mount.Z), 0.035);
			}
		}

		/** The hoist pins on a moving root's top, 4 m either side of its centre: a crosspiece over both top chords, a post up to `Top` behind the root and an eye on it; a taller post is braced by five clamps. */
		void Suspension(FVenueModel& Mount, const double Top)
		{
			for (const double X : {-4.0, 4.0})
			{
				Mount.RoundedBox(Coated, FVector(X, 0.29, 0.0), FVector(0.19, 0.102, 0.69), 0.012);
				Mount.RoundedBox(Machined, FVector(X, (Top + 0.29) / 2.0, -0.26), FVector(0.105, Top - 0.24, 0.11), 0.015);
				Mount.RoundedBox(Coated, FVector(X, Top, -0.26), FVector(0.19, 0.14, 0.18), 0.022);
			}

			if (Top > 1.0)
			{
				for (const double X : {-4.0, -2.0, 0.0, 2.0, 4.0})
				{
					Mount.RoundedBox(Machined, FVector(X, 0.33, 0.13), FVector(0.14, 0.21, 0.33), 0.01);
				}
			}
		}
	}

	FVenueModel Truss(const FTrussType& Type)
	{
		const FTrussSection Section = TrussSection(Type.Section);
		const double HalfLength = Type.Length / 2.0;
		const double HalfHeight = Section.Height / 2.0;
		const double HalfDepth = Section.Depth / 2.0;
		const int32 Bays = TrussBays(Type.Length);
		const double Bay = Type.Length / Bays;
		FVenueModel Model = FVenueModel::WithFinishes();

		// The end nodes sit a vertical's radius in from the ends, so nothing stands proud of the chords and two trusses meet flush.
		const auto NodeX = [&](const int32 Node) {
			return FMath::Clamp(-HalfLength + Bay * Node, -HalfLength + Section.VerticalRadius, HalfLength - Section.VerticalRadius);
		};

		for (const double Y : {-HalfHeight, HalfHeight})
		{
			for (const double Z : {-HalfDepth, HalfDepth})
			{
				Model.Tube(Machined, FVector(-HalfLength, Y, Z), FVector(HalfLength, Y, Z), Section.ChordRadius);

				for (const double End : {-1.0, 1.0})
				{
					Model.Tube(Machined, FVector(End * HalfLength, Y, Z), FVector(End * (HalfLength - CouplerLength), Y, Z), Section.ChordRadius * CouplerWidening);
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
				Model.Tube(Coated, FVector(X, -Rise, Z), FVector(NextX, Rise, Z), Section.DiagonalRadius);
			}

			if (Node % 2 == 0)
			{
				for (const double Y : {-HalfHeight, HalfHeight})
				{
					Model.Tube(Coated, FVector(X, Y, -HalfDepth), FVector(NextX, Y, HalfDepth), Section.CrossRadius);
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
				Model.Tube(Machined, FVector(X, -HalfHeight, Z), FVector(X, HalfHeight, Z), Section.VerticalRadius);
			}

			if (bIsEnd)
			{
				for (const double Y : {-HalfHeight, HalfHeight})
				{
					Model.Tube(Machined, FVector(X, Y, -HalfDepth), FVector(X, Y, HalfDepth), Section.VerticalRadius);
				}
			}
		}

		return Model;
	}

	FVenueModel Cable()
	{
		FVenueModel Model = FVenueModel::WithFinishes();
		Model.Tube(Coated, FVector(0.0, -0.5, 0.0), FVector(0.0, 0.5, 0.0), 0.031);

		return Model;
	}

	FVenueModel DisplayFrame(const double Width, const double Height)
	{
		const FVector2D Outline = DisplayFrameOutline({.Width = Width, .Height = Height});
		const int32 Columns = FMath::CeilToInt32(Width);
		const int32 Rows = FMath::CeilToInt32(Height);
		FVenueModel Frame = FVenueModel::WithFinishes();

		Frame.RoundedBox(Matte, FVector(0.0, 0.0, -0.116), FVector(Outline.X, Outline.Y, 0.204), 0.028);

		for (const double Side : {-1.0, 1.0})
		{
			const double EdgeX = Side * (Width / 2.0 + 0.019);
			const double EdgeY = Side * (Height / 2.0 + 0.021);

			Frame.Tube(Machined, FVector(EdgeX, -Height / 2.0, 0.006), FVector(EdgeX, Height / 2.0, 0.006), 0.017);
			Frame.Tube(Machined, FVector(-Width / 2.0, EdgeY, 0.0), FVector(Width / 2.0, EdgeY, 0.0), 0.021);
		}

		for (int32 Column = 0; Column < Columns; ++Column)
		{
			Frame.Box(Coated, FVector(Column + 0.5 - Width / 2.0, 0.0, -0.235), FVector(0.06, Height, 0.073));
		}

		for (int32 Row = 0; Row < Rows; ++Row)
		{
			Frame.Box(Coated, FVector(0.0, Row + 0.5 - Height / 2.0, -0.25), FVector(Width, 0.052, 0.095));
		}

		for (int32 Column = 0; Column < Columns; ++Column)
		{
			for (int32 Row = 0; Row < Rows; ++Row)
			{
				Frame.Box(Machined, FVector(Column + 0.5 - Width / 2.0, Row + 0.5 - Height / 2.0, -0.3035), FVector(0.15, 0.15, 0.012));
			}
		}

		return Frame;
	}

	FVenueModel Frames()
	{
		FVenueModel Model = FVenueModel::WithFinishes();

		for (const FPanel& Screen : FramedScreens())
		{
			Model.Append(DisplayFrame(Screen.Width, Screen.Height), FTransform(Screen.Centre));
		}

		return Model;
	}

	FVenueModel RailStrip()
	{
		FVenueModel Model = FVenueModel::WithFinishes();
		Model.Append(DisplayFrame(8.95, 0.8), FTransform(FVector(0.0, 0.72, 0.3)));
		Suspension(Model, 1.22);

		return Model;
	}

	FVenueModel Batten()
	{
		FVenueModel Model = FVenueModel::WithFinishes();
		const FVenueModel Frame = DisplayFrame(8.96, 0.98);

		// The two cabinets stand back to back, each screen facing out of the lattice.
		Model.Append(Frame, FTransform(FVector(0.0, 0.15, 0.55)));
		Model.Append(Frame, FTransform(FVenueModel::Turn(FVector::YAxisVector, 180.0), FVector(0.0, 0.15, -0.55)));
		Suspension(Model, 0.78);

		for (const double X : {-4.0, -2.0, 0.0, 2.0, 4.0})
		{
			for (const double Y : {-0.26, 0.26})
			{
				Model.RoundedBox(Machined, FVector(X, Y, 0.0), FVector(0.12, 0.09, 0.91), 0.01);
			}
		}

		return Model;
	}

	FVenueModel Steel()
	{
		FVenueModel Steel = FVenueModel::WithFinishes();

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
			Steel.Box(Coated, FVector(4.0 * Foot, 1.495, LedWall().Centre.Z - 0.12), FVector(0.52, 0.06, 0.36));
		}

		for (int32 Wing = 0; Wing < Wings().Num(); ++Wing)
		{
			WingSteel(Steel, Wings()[Wing], Wing % 5);
		}

		for (const double X : Spines())
		{
			Steel.Box(Matte, FVector(X, 22.326, SpineCentreZ), FVector(0.244, 0.134, 42.0));
		}

		for (const FPanel& Baffle : VenueLayout::Baffles())
		{
			for (int32 Stile = -5; Stile <= 5; ++Stile)
			{
				Steel.Box(Matte, FVector(6.0 * Stile, Baffle.Centre.Y - 0.08, Baffle.Centre.Z - 0.07), FVector(0.084, Baffle.Height + 0.26, 0.145));
			}
		}

		for (const FWash& Wash : Washes())
		{
			WashSteel(Steel, Wash);
		}

		return Steel;
	}

	FVenueModel PaCabinet()
	{
		FVenueModel Cabinet = FVenueModel::WithFinishes();

		Cabinet.RoundedBox(Coated, FVector::ZeroVector, FVector(1.52, 0.553, 1.02), 0.048);
		Cabinet.RoundedBox(SlotOf(EFinish::PerforatedGrille), FVector(0.0, 0.0, 0.517), FVector(1.45, 0.49, 0.038), 0.018);
		Cabinet.RoundedBox(Machined, FVector(0.0, -0.171, 0.544), FVector(0.103, 0.038, 0.015), 0.006);

		for (const double Side : {-1.0, 1.0})
		{
			// The grille's trim.
			Cabinet.Tube(Machined, FVector(-0.73, 0.237 * Side, 0.54), FVector(0.73, 0.237 * Side, 0.54), 0.009);
			Cabinet.Tube(Machined, FVector(0.712 * Side, -0.236, 0.54), FVector(0.712 * Side, 0.236, 0.54), 0.009);

			for (int32 Screw = 0; Screw < 5; ++Screw)
			{
				const FVector Head(0.691 * Side, -0.19 + 0.095 * Screw, 0.546);

				Cabinet.Tube(Machined, Head - FVector(0.0, 0.0, 0.006), Head + FVector(0.0, 0.0, 0.006), 0.009);
			}

			for (const double Corner : {-1.0, 1.0})
			{
				Cabinet.RoundedBox(Machined, FVector(Side * 0.721, Corner * 0.191, 0.54), FVector(0.047, 0.061, 0.018), 0.008);
			}

			// The rigging plate on each side with its two locking pins.
			Cabinet.RoundedBox(Machined, FVector(0.776 * Side, 0.0, -0.344), FVector(0.042, 0.522, 0.105), 0.014);

			for (const double Pin : {-1.0, 1.0})
			{
				const FVector Centre(0.802 * Side, 0.186 * Pin, -0.344);

				Cabinet.Tube(Matte, Centre - FVector(0.009, 0.0, 0.0), Centre + FVector(0.009, 0.0, 0.0), 0.032);
			}

			// The side panels with their recessed handles, and the rear feet.
			Cabinet.RoundedBox(Matte, FVector(Side * 0.753, 0.0, 0.0), FVector(0.058, 0.54, 0.91), 0.027);
			Cabinet.RoundedBox(Coated, FVector(Side * 0.782, 0.0, 0.085), FVector(0.014, 0.225, 0.327), 0.006);
			Cabinet.RoundedBox(Matte, FVector(Side * 0.79, 0.0, 0.085), FVector(0.017, 0.155, 0.264), 0.006);
			Cabinet.RoundedBox(Machined, FVector(Side * 0.64, 0.0, -0.52), FVector(0.12, 0.43, 0.042), 0.016);
		}

		return Cabinet;
	}

	FVenueModel PaRigging()
	{
		FVenueModel Rigging = FVenueModel::WithFinishes();
		const TConstArrayView<FPaCabinet> Array = PaCabinets().Left(15);
		const double ArrayX = Array[0].Centre.X;

		const auto OnCabinet = [ArrayX](const FPaCabinet& Cabinet, const FVector& Local) {
			return FVector(-ArrayX, 0.0, 0.0) + Cabinet.Centre + FVenueModel::Turn(FVector::XAxisVector, Cabinet.TiltDegrees).RotateVector(Local);
		};

		for (const double Side : {-1.0, 1.0})
		{
			Rigging.RoundedBox(Coated, FVector(0.65 * Side, RoofHeight, 3.0), FVector(0.34, 0.31, 0.4), 0.016);
			Rigging.Tube(Machined, FVector(0.776 * Side, 17.19, 2.656), FVector(0.72 * Side, 17.4, 2.656), 0.047);

			// The link bars from each cabinet's foot to the next one's head, front and back.
			for (int32 Index = 0; Index + 1 < Array.Num(); ++Index)
			{
				for (const double Depth : {-0.344, 0.32})
				{
					Rigging.Tube(Machined, OnCabinet(Array[Index], FVector(0.776 * Side, -0.184, Depth)), OnCabinet(Array[Index + 1], FVector(0.776 * Side, 0.184, Depth)), 0.032);
				}
			}
		}

		// The hang bumper over the array, its bridles up to the picks, and the looms running down its back.
		const FVector Bumper(0.0, 17.36, 3.0);

		Rigging.RoundedBox(Machined, Bumper, FVector(1.61, 0.12, 1.14), 0.026);
		Rigging.RoundedBox(Machined, Bumper + FVector(0.0, 0.92, 0.0), FVector(0.82, 0.1, 0.15), 0.014);

		for (const double Side : {-1.0, 1.0})
		{
			const FVector Loom[] = {FVector(0.45 * Side, 5.64, 0.0), FVector(0.48 * Side, 1.3, -0.56), FVector(0.52 * Side, -0.28, -0.71), FVector(0.45 * Side, -3.6, -0.72), FVector(0.55 * Side, -6.5, -1.03), FVector(0.48 * Side, -8.14, -1.84)};
			TArray<FVector> Path;

			for (const FVector& Point : Loom)
			{
				Path.Add(Bumper + Point);
			}

			Rigging.Sweep(Matte, Path, 0.027);
			Rigging.Tube(Coated, Bumper + FVector(0.66 * Side, 0.06, 0.47), Bumper + FVector(0.35 * Side, 0.92, 0.0), 0.025);
			Rigging.Tube(Coated, Bumper + FVector(0.66 * Side, 0.06, -0.47), Bumper + FVector(0.35 * Side, 0.92, 0.0), 0.025);
			Rigging.Tube(Coated, Bumper + FVector(0.35 * Side, 0.92, 0.0), Bumper + FVector(0.65 * Side, 5.7, 0.0), 0.037);
		}

		return Rigging;
	}
}

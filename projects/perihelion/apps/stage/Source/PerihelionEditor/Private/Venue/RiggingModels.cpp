#include "Venue/VenueModels.h"

#include "Venue/DisplayFrame.h"

namespace Perihelion::VenueModels
{
	namespace
	{
		using namespace VenueLayout;

		/**
		 * The material id of the coated steel: braces, welds, clamps and housings.
		 */
		constexpr int32 Coated = FinishMaterialId(EFinish::CoatedBody);

		/**
		 * The material id of the machined metal: chords, couplers, pins and chains.
		 */
		constexpr int32 Machined = FinishMaterialId(EFinish::MachinedTrim);

		/**
		 * The material id of the matte parts: the carriers' webs, the hoists' bodies and the cabinets' sides.
		 */
		constexpr int32 Matte = FinishMaterialId(EFinish::Matte);

		/**
		 * A truss's bays: about a metre each, so a 9 m truss has nine.
		 */
		int32 TrussBays(const double Length)
		{
			return FMath::Max(1, FMath::CeilToInt32(Length - 0.001));
		}

		/**
		 * A truss's verticals stand at every third node and at both ends.
		 */
		constexpr int32 VerticalEvery = 3;

		/**
		 * The points a weld bead runs through around a brace: one every 30 degrees, closed.
		 */
		constexpr int32 WeldPoints = 12;

		/**
		 * Lays the fillet weld around a brace where it enters a chord, along its `WeldSaddle`.
		 */
		void AddWeld(FPlanModel& Model, const FVector& OnChord, const FVector& Direction, const double BraceRadius, const double ChordRadius)
		{
			Model.Cable(WeldSaddle(OnChord, Direction, BraceRadius, ChordRadius), 0.5 * WeldSize, Coated);
		}

		/**
		 * How long a piece of a chord is at most, metres. The copy of a mesh the graphics card traces draws a straight
		 * tube with triangles as long as the piece, and it measures the way to one 80 m long and a centimetre wide 20
		 * cm short.
		 */
		constexpr double ChordPiece = 4.0;

		/**
		 * Lays a chord along a truss at a height and depth, from half its length before the middle to as far behind it,
		 * in pieces that run a centimetre into each other, so it shows as one tube; its rounded ends run as far into
		 * the couplers' sleeves, which hide them.
		 */
		void AddChord(FPlanModel& Model, const double Y, const double Z, const double HalfLength, const double Radius)
		{
			constexpr double Overlap = 0.01;
			const int32 Pieces = FMath::CeilToInt32(2.0 * HalfLength / ChordPiece);
			const double Length = 2.0 * HalfLength / Pieces;

			for (int32 Piece = 0; Piece < Pieces; ++Piece)
			{
				const double From = -HalfLength + Piece * Length;
				Model.Rod(FVector(From - Overlap, Y, Z), FVector(From + Length + Overlap, Y, Z), Radius, Machined);
			}
		}

		/**
		 * A conical coupler over a chord's end, its spigot pin across it along z with the pin's head on the outer face
		 * and its R-clip on the inner.
		 */
		void AddCoupler(FPlanModel& Model, const FVector& End, const double Inward, const double ChordRadius, const double OuterSide)
		{
			const double Radius = ChordRadius * TrussCouplerWidening;
			const double Taper = 0.25 * TrussCouplerLength;
			const double Round = 0.004;

			// The sleeve's profile from its taper on the chord to its flat mating face at the truss's end, (radius,
			// distance in from the end).
			const TArray<FVector2D> Profile = {{0.0, 0.0}, {Radius - Round, 0.0}, {Radius - 0.3 * Round, 0.3 * Round}, {Radius, Round}, {Radius, TrussCouplerLength - Taper}, {ChordRadius * 1.02, TrussCouplerLength}};
			Model.Turned(End, FVector(Inward, 0.0, 0.0), Profile, Machined);

			const FVector PinCentre = End + FVector(Inward * 0.5 * TrussCouplerLength, 0.0, 0.0);
			const double HalfPin = Radius + TrussPinStandOut;
			Model.Rod(PinCentre - FVector(0.0, 0.0, HalfPin), PinCentre + FVector(0.0, 0.0, HalfPin), TrussPinRadius, Machined);
			Model.Drum(PinCentre + FVector(0.0, 0.0, OuterSide * HalfPin), FVector::ZAxisVector, 1.7 * TrussPinRadius, 0.005, 0.0015, Machined);
			Model.Ring(PinCentre - FVector(0.0, 1.4 * TrussPinRadius, OuterSide * (HalfPin - 0.004)), FVector::XAxisVector, 1.6 * TrussPinRadius, 0.0012, Machined);
		}

		/**
		 * Where a node of a truss's lattice lies along it, metres from its middle. The end nodes sit just inside the
		 * couplers, so the end frames are welded to the chords and two trusses meet flush, coupler to coupler.
		 */
		double NodeX(const FTrussType& Type, const int32 Node)
		{
			const double HalfLength = Type.Length / 2.0;
			const double EndNode = HalfLength - TrussCouplerLength - TrussSection(Type.Section).VerticalRadius - WeldSize;

			return FMath::Clamp(-HalfLength + Type.Length / TrussBays(Type.Length) * Node, -EndNode, EndNode);
		}

		/**
		 * Lays a brace of a truss's lattice from chord to chord, welded at both ends.
		 */
		void AddBrace(FPlanModel& Model, const FVector& From, const FVector& To, const double Radius, const double ChordRadius)
		{
			Model.Rod(From, To, Radius, Coated);
			AddWeld(Model, From, To - From, Radius, ChordRadius);
			AddWeld(Model, To, From - To, Radius, ChordRadius);
		}

		/**
		 * Lays a truss's lattice over its bays: a diagonal on both sides, up in one bay and down in the next, and one
		 * across the top and the bottom in every other.
		 */
		void AddLattice(FPlanModel& Model, const FTrussType& Type)
		{
			const FTrussSection Section = TrussSection(Type.Section);
			const double HalfHeight = Section.Height / 2.0;
			const double HalfDepth = Section.Depth / 2.0;

			for (int32 Node = 0; Node < TrussBays(Type.Length); ++Node)
			{
				const double X = NodeX(Type, Node);
				const double NextX = NodeX(Type, Node + 1);
				const double Rise = Node % 2 == 0 ? HalfHeight : -HalfHeight;

				for (const double Z : {-HalfDepth, HalfDepth})
				{
					AddBrace(Model, FVector(X, -Rise, Z), FVector(NextX, Rise, Z), Section.DiagonalRadius, Section.ChordRadius);
				}

				if (Node % 2 == 0)
				{
					for (const double Y : {-HalfHeight, HalfHeight})
					{
						AddBrace(Model, FVector(X, Y, -HalfDepth), FVector(NextX, Y, HalfDepth), Section.CrossRadius, Section.ChordRadius);
					}
				}
			}
		}

		/**
		 * Lays a truss's square frames: a vertical on both sides at every node that has one, and at the ends the bars
		 * across the top and the bottom that close the frame.
		 */
		void AddFrames(FPlanModel& Model, const FTrussType& Type)
		{
			const FTrussSection Section = TrussSection(Type.Section);
			const double HalfHeight = Section.Height / 2.0;
			const double HalfDepth = Section.Depth / 2.0;
			const int32 Bays = TrussBays(Type.Length);

			for (int32 Node = 0; Node <= Bays; ++Node)
			{
				const bool bIsEnd = Node == 0 || Node == Bays;

				if (!bIsEnd && Node % VerticalEvery != 0)
				{
					continue;
				}

				const double X = NodeX(Type, Node);

				for (const double Z : {-HalfDepth, HalfDepth})
				{
					Model.Rod(FVector(X, -HalfHeight, Z), FVector(X, HalfHeight, Z), Section.VerticalRadius, Machined);
					AddWeld(Model, FVector(X, -HalfHeight, Z), FVector::YAxisVector, Section.VerticalRadius, Section.ChordRadius);
					AddWeld(Model, FVector(X, HalfHeight, Z), -FVector::YAxisVector, Section.VerticalRadius, Section.ChordRadius);
				}

				if (bIsEnd)
				{
					for (const double Y : {-HalfHeight, HalfHeight})
					{
						Model.Rod(FVector(X, Y, -HalfDepth), FVector(X, Y, HalfDepth), Section.VerticalRadius, Machined);
						AddWeld(Model, FVector(X, Y, -HalfDepth), FVector::ZAxisVector, Section.VerticalRadius, Section.ChordRadius);
						AddWeld(Model, FVector(X, Y, HalfDepth), -FVector::ZAxisVector, Section.VerticalRadius, Section.ChordRadius);
					}
				}
			}
		}

		/**
		 * How far above and below a carrier's centre line its flanges' middles lie, metres.
		 */
		constexpr double FlangeOffset = 0.19;

		/**
		 * How thick a carrier's flange is, metres.
		 */
		constexpr double FlangeThickness = 0.046;

		/**
		 * How wide a carrier's flange is, metres.
		 */
		constexpr double FlangeWidth = 0.42;

		/**
		 * A carrier beam across the hall under the rigging grid: an I-beam 83 m long, its web 36 cm deep.
		 */
		void Carrier(FPlanModel& Steel, const double Z)
		{
			Steel.Block(FVector(0.0, RoofHeight, Z), FVector(83.0, 0.36, 0.105), 0.006, Matte);

			for (const double Flange : {-FlangeOffset, FlangeOffset})
			{
				Steel.Block(FVector(0.0, RoofHeight + Flange, Z), FVector(83.0, FlangeThickness, FlangeWidth), 0.006, Coated);
			}
		}

		/**
		 * A chain hoist's body: 32 cm tall, its chain leaving its underside at the anchor's height.
		 */
		constexpr double HoistBodyHeight = 0.32;

		/**
		 * What a hoist hangs from where a roof truss passes over it: two bars under the truss's bottom chords, held up
		 * to them by a half coupler round each, the hoist's top hook on a pin between them.
		 */
		void TrussClamp(FPlanModel& Steel, const double X, const double Z)
		{
			const FTrussSection Section = TrussSection(ETrussSection::Standard);
			const double Chord = RoofHeight - Section.Height / 2.0;
			const double Truss = FirstRoofTrussZ + RoofTrussSpacing * FMath::RoundToDouble((Z - FirstRoofTrussZ) / RoofTrussSpacing);
			constexpr double BarHeight = 0.05;
			const double Under = Chord - Section.ChordRadius - BarHeight / 2.0;

			for (const double Side : {-1.0, 1.0})
			{
				Steel.Block(FVector(X + 0.03 * Side, Under, Truss), FVector(0.012, BarHeight, Section.Depth + 0.16), 0.003, Coated);

				for (const double Half : {-0.5, 0.5})
				{
					Steel.Ring(FVector(X + 0.03 * Side, Chord, Truss + Half * Section.Depth), FVector::XAxisVector, Section.ChordRadius + 0.005, 0.007, Machined);
				}
			}

			Steel.Rod(FVector(X - 0.05, Under, Z), FVector(X + 0.05, Under, Z), 0.009, Machined);
		}

		/**
		 * A beam clamp on a carrier's bottom flange, gripping its edges with its spindle and handle across, and the
		 * shackle down to a hoist's top hook.
		 */
		void CarrierClamp(FPlanModel& Steel, const double X, const double Z)
		{
			const double FlangeUnder = RoofHeight - FlangeOffset - FlangeThickness / 2.0;
			const double BodyTop = AnchorHeight + HoistBodyHeight;
			const double ClampBody = FlangeUnder - 0.035;

			// The clamp: two jaws hooked over the flange's edges, drawn together under it by a threaded spindle.
			for (const double Side : {-1.0, 1.0})
			{
				Steel.Block(FVector(X, FlangeUnder + 0.005, Z + Side * (FlangeWidth / 2.0 + 0.012)), FVector(0.14, 0.09, 0.024), 0.004, Coated);
				Steel.Block(FVector(X, FlangeUnder + FlangeThickness + 0.008, Z + Side * (FlangeWidth / 2.0 - 0.02)), FVector(0.14, 0.016, 0.064), 0.004, Coated);
			}

			Steel.Block(FVector(X, ClampBody, Z), FVector(0.12, 0.05, FlangeWidth + 0.05), 0.006, Coated);
			Steel.Rod(FVector(X, ClampBody - 0.04, Z - FlangeWidth / 2.0 - 0.08), FVector(X, ClampBody - 0.04, Z + FlangeWidth / 2.0 + 0.04), 0.011, Machined);
			Steel.Rod(FVector(X - 0.09, ClampBody - 0.04, Z - FlangeWidth / 2.0 - 0.08), FVector(X + 0.09, ClampBody - 0.04, Z - FlangeWidth / 2.0 - 0.08), 0.008, Machined);

			// The shackle from the clamp's eye to the hoist's top hook.
			Steel.Ring(FVector(X, (ClampBody + BodyTop) / 2.0 - 0.01, Z), FVector::ZAxisVector, 0.03, 0.008, Machined);
		}

		/**
		 * A chain hoist at its anchor, on a clamp under a carrier or under the roof truss that passes there: its motor
		 * drum, its gearbox, its control box and its chain bag, the chain leaving it at the anchor's height.
		 */
		void Pick(FPlanModel& Steel, const double X, const double Z)
		{
			const double BodyTop = AnchorHeight + HoistBodyHeight;

			if (HangsFromRoofTruss(Z))
			{
				TrussClamp(Steel, X, Z);
			}
			else
			{
				CarrierClamp(Steel, X, Z);
			}

			Steel.Ring(FVector(X, BodyTop + 0.02, Z), FVector::XAxisVector, 0.024, 0.009, Machined);

			// The hoist: the motor's drum along the beam with its two cooling ribs, the gearbox at one end, the control
			// box at the other, the bag of slack chain hung on its side.
			const double Axis = AnchorHeight + 0.17;
			Steel.Drum(FVector(X, Axis, Z), FVector::XAxisVector, 0.12, 0.3, 0.02, Matte);

			for (const double Rib : {-0.075, 0.075})
			{
				Steel.Drum(FVector(X + Rib, Axis, Z), FVector::XAxisVector, 0.127, 0.012, 0.004, Matte);
			}

			Steel.Block(FVector(X + 0.19, Axis - 0.01, Z), FVector(0.08, 0.3, 0.25), 0.02, Coated);
			Steel.Block(FVector(X - 0.19, Axis + 0.02, Z), FVector(0.08, 0.2, 0.2), 0.015, Coated);
			Steel.Block(FVector(X, AnchorHeight + 0.025, Z), FVector(0.14, 0.05, 0.12), 0.012, Coated);

			const TArray<FVector2D> Bag = {{0.0, 0.0}, {0.06, 0.005}, {0.085, 0.05}, {0.09, 0.16}, {0.075, 0.26}, {0.06, 0.3}, {0.0, 0.3}};
			Steel.Turned(FVector(X + 0.02, Axis - 0.33, Z + 0.21), FVector::YAxisVector, Steel.SmoothProfile(Bag), Matte);
			Steel.Rod(FVector(X + 0.02, Axis - 0.03, Z + 0.21), FVector(X + 0.02, Axis, Z + 0.12), 0.006, Machined);
		}

		/**
		 * A hang bar's seven drops, 1.5 m in from its ends: a pick, a chain down to the bar and a bridle onto its top
		 * chords.
		 */
		void HangBarDrops(FPlanModel& Steel, const FHangBar& Bar)
		{
			for (int32 Drop = -3; Drop <= 3; ++Drop)
			{
				const double X = Drop * (Bar.Length - 3.0) / 6.0;
				const FVector Knot(X, Bar.Height + 0.58, Bar.Z);

				Pick(Steel, X, Bar.Z);
				Steel.Rod(FVector(X, AnchorHeight, Bar.Z), Knot, 0.036, Machined);

				for (const double Side : {-1.0, 1.0})
				{
					Steel.Rod(Knot, FVector(X, Bar.Height + 0.26, Bar.Z + Side * 0.28), 0.036, Machined);
				}
			}
		}

		/**
		 * A wing's steel: its tower's foot, four brackets from the tower to the screen's back, and the riser that lifts
		 * the screen off the deck to 2.4 cm under its bottom edge, taller further out.
		 */
		void WingSteel(FPlanModel& Steel, const FPanel& Wing)
		{
			const FVector Tower = WingTower(Wing);
			const double Riser = FMath::Max(Wing.Centre.Y - Wing.Height / 2.0 - 0.024 - DeckTop, 0.0);

			Steel.Block(FVector(Tower.X, DeckTop + 0.103 / 2.0, Tower.Z), FVector(0.9, 0.103, 0.78), 0.014, Coated);

			for (const double Height : {4.0, 8.0, 12.0, 16.0})
			{
				Steel.Block(FVector(Tower.X, Height, (Tower.Z + Wing.Centre.Z) / 2.0), FVector(0.74, 0.12, 0.19), 0.016, Machined);
			}

			if (Riser > 0.0)
			{
				Steel.Block(FVector(Wing.Centre.X, DeckTop + Riser / 2.0, Wing.Centre.Z - 0.16), FVector(Wing.Width - 0.37, Riser, 0.28), FMath::Min(0.006, Riser / 2.0), Matte);
			}
		}

		/**
		 * A wash's beam under its canopies and its two mounts with their rods up to the roof.
		 */
		void WashSteel(FPlanModel& Steel, const FWash& Wash)
		{
			Steel.Block(FVector(0.0, Wash.Height, Wash.Z), FVector(Wash.Length, 0.154, 0.619), 0.006, Matte);

			for (const double Side : {-1.0, 1.0})
			{
				const FVector Mount(Side * Wash.Length * 0.42, Wash.Height + 0.61, Wash.Z);

				Steel.Block(Mount, FVector(0.21, 0.123, 0.67), 0.005, Machined);
				Steel.Rod(Mount, FVector(Mount.X, RoofHeight, Mount.Z), 0.035, Coated);
			}
		}

		/**
		 * The hoist pins on a moving root's top, 4 m either side of its centre: a crosspiece over both top chords, a
		 * post up to `Top` behind the root and an eye on it; a taller post is braced by five clamps.
		 */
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

	TArray<FVector> WeldSaddle(const FVector& OnChord, const FVector& Direction, const double BraceRadius, const double ChordRadius)
	{
		const FVector Along = Direction.GetSafeNormal();
		FVector Across;
		FVector Up;
		Along.FindBestAxisVectors(Across, Up);

		const double OnBrace = BraceRadius + 0.3 * WeldSize;
		const double OnChordSurface = ChordRadius + 0.3 * WeldSize;
		const double A = FMath::Square(Along.Y) + FMath::Square(Along.Z);
		TArray<FVector> Saddle;

		for (int32 Point = 0; Point <= WeldPoints; ++Point)
		{
			const double Angle = UE_TWO_PI * static_cast<float>(Point) / static_cast<float>(WeldPoints);
			const FVector Out = OnBrace * (FMath::Cos(Angle) * Across + FMath::Sin(Angle) * Up);

			// Where the line along the brace at this angle leaves the chord's surface: the larger root of |(Along t +
			// Out) across the chord's axis| = OnChordSurface.
			const double B = 2.0 * (Along.Y * Out.Y + Along.Z * Out.Z);
			const double C = FMath::Square(Out.Y) + FMath::Square(Out.Z) - FMath::Square(OnChordSurface);
			const double Leaves = (-B + FMath::Sqrt(FMath::Max(B * B - 4.0 * A * C, 0.0))) / (2.0 * A);
			Saddle.Add(OnChord + Along * Leaves + Out);
		}

		return Saddle;
	}

	FPlanModel Truss(const FTrussType& Type)
	{
		const FTrussSection Section = TrussSection(Type.Section);
		const double HalfLength = Type.Length / 2.0;
		const double HalfHeight = Section.Height / 2.0;
		const double HalfDepth = Section.Depth / 2.0;
		FPlanModel Model = FPlanModel::ForStructure();

		for (const double Y : {-HalfHeight, HalfHeight})
		{
			for (const double Z : {-HalfDepth, HalfDepth})
			{
				AddChord(Model, Y, Z, HalfLength - TrussCouplerLength, Section.ChordRadius);

				for (const double End : {-1.0, 1.0})
				{
					AddCoupler(Model, FVector(End * HalfLength, Y, Z), -End, Section.ChordRadius, FMath::Sign(Z));
				}
			}
		}

		AddLattice(Model, Type);
		AddFrames(Model, Type);

		return Model;
	}

	FPlanModel Cable()
	{
		FPlanModel Model = FPlanModel::ForStructure();
		Model.Rod(FVector(0.0, -0.5, 0.0), FVector(0.0, 0.5, 0.0), 0.031, Coated);

		return Model;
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
		// The suspension's posts reach 10 cm over the screen's top, clear of its frame.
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

		// The two cabinets stand back to back, each screen facing out of the lattice, each frame a centimetre behind
		// its screen.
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
			Steel.Block(FVector(4.0 * Foot, DeckTop + 0.06 / 2.0, LedWall().Centre.Z - 0.12), FVector(0.52, 0.06, 0.36), 0.006, Coated);
		}

		for (const FPanel& Wing : Wings())
		{
			WingSteel(Steel, Wing);
		}

		for (const double X : Spines())
		{
			Steel.Block(FVector(X, AnchorHeight - 0.014, SpineCentreZ), FVector(0.244, 0.134, 42.0), 0.006, Matte);
		}

		for (const FPanel& Baffle : VenueLayout::Baffles())
		{
			for (int32 Stile = -5; Stile <= 5; ++Stile)
			{
				Steel.Block(FVector(6.0 * Stile, Baffle.Centre.Y - 0.08, Baffle.Centre.Z - 0.07), FVector(0.084, Baffle.Height + 0.26, 0.145), 0.005, Matte);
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

		/**
		 * A point of a cabinet, turned as the cabinet hangs, in the array's frame, metres.
		 */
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

#include "Hall/HallModels.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/MeshNormals.h"
#include "Math/RandomStream.h"

#include "StageSpace.h"

namespace Perihelion::HallModels
{
	namespace
	{
		using namespace HallLayout;

		/**
		 * The thickness of a chord's web and of its flanges.
		 */
		constexpr double ChordPlate = 0.028;

		/**
		 * The section of a chord, its web level so that its flanges take the posts and diagonals between them.
		 */
		TArray<FVector2D> ChordSection()
		{
			return HSection(ChordSize, ChordSize, 0.018, ChordPlate);
		}

		/**
		 * The section of a post or diagonal, its flanges against the chords'.
		 */
		TArray<FVector2D> MemberSection()
		{
			return HSection(MemberSize, MemberDepth, 0.011, 0.018);
		}

		/**
		 * A hexagonal bolt head standing out of a plate at a point, along an axis of the plan.
		 */
		void Bolt(FPlanModel& Model, const FVector& Foot, const FVector& Out, const double Radius)
		{
			TArray<FVector2D> Head;

			for (int32 Corner = 0; Corner < 6; ++Corner)
			{
				const double Angle = UE_DOUBLE_TWO_PI * Corner / 6.0;
				Head.Add(Radius * FVector2D(FMath::Cos(Angle), FMath::Sin(Angle)));
			}

			const FVector Up = FMath::Abs(Out.Y) > 0.5 ? FVector::XAxisVector : FVector::YAxisVector;
			Model.Profile(Head, Foot, Foot + 0.9 * Radius * Out, Up, static_cast<int32>(ESurface::Zinc));
		}

		/**
		 * A plate over a node of a truss on each side of a chord, its corners cut, bolted to the members it joins.
		 */
		void NodePlates(FPlanModel& Model, const FVector& Node, const double Width, const double Low, const double High)
		{
			constexpr double Thickness = 0.02;
			constexpr double Cut = 0.16;
			const double Half = Width / 2.0;
			const bool bIsTop = -Low > High;
			const TArray<FVector2D> Outline = bIsTop ? TArray<FVector2D>{{-Half + Cut, Low}, {Half - Cut, Low}, {Half, Low + Cut}, {Half, High}, {-Half, High}, {-Half, Low + Cut}}
													 : TArray<FVector2D>{{-Half, Low}, {Half, Low}, {Half, High - Cut}, {Half - Cut, High}, {-Half + Cut, High}, {-Half, High - Cut}};

			for (const double Side : {-1.0, 1.0})
			{
				const double Face = Node.Z + Side * ChordSize / 2.0;
				Model.Profile(Outline, FVector(Node.X, Node.Y, Face), FVector(Node.X, Node.Y, Face + Side * Thickness), FVector::YAxisVector, static_cast<int32>(ESurface::RoofSteel));

				for (const double Across : {-0.27, -0.09, 0.09, 0.27})
				{
					for (const double Up : {-0.12, 0.12, bIsTop ? -0.34 : 0.34})
					{
						Bolt(Model, Node + FVector(Across * Width / 0.8, Up, Side * (ChordSize / 2.0 + Thickness)), FVector(0.0, 0.0, Side), 0.018);
					}
				}
			}
		}

		/**
		 * A bolted splice of a chord, where two lengths a lorry carried were joined on the ground: a cover plate on
		 * each face, eight bolts either side of the joint.
		 */
		void Splice(FPlanModel& Model, const FVector& Joint)
		{
			for (const double Side : {-1.0, 1.0})
			{
				const double Face = Side * (ChordSize / 2.0 + 0.012);
				Bar(Model, FVector(Joint.X, Joint.Y, Face), FVector(0.9, ChordSize - 0.03, 0.024), ESurface::RoofSteel);

				for (int32 Hole = 0; Hole < 8; ++Hole)
				{
					const double Across = (0.1 + 0.1 * (Hole % 4)) * (Hole < 4 ? -1.0 : 1.0);

					for (const double Up : {-0.12, 0.12})
					{
						Bolt(Model, FVector(Joint.X + Across, Joint.Y + Up, Face + Side * 0.012), FVector(0.0, 0.0, Side), 0.016);
					}
				}
			}
		}
	}

	TArray<FVector2D> HSection(const double Width, const double Height, const double Web, const double Flange)
	{
		const double X = Width / 2.0;
		const double Y = Height / 2.0;
		const double Inner = Y - Flange;
		const double Core = Web / 2.0;

		return {{-X, -Y}, {X, -Y}, {X, -Inner}, {Core, -Inner}, {Core, Inner}, {X, Inner}, {X, Y}, {-X, Y}, {-X, Inner}, {-Core, Inner}, {-Core, -Inner}, {-X, -Inner}};
	}

	void Bar(FPlanModel& Model, const FVector& Centre, const FVector& Size, const ESurface Surface)
	{
		const double X = Size.X / 2.0;
		const double Y = Size.Y / 2.0;
		const FVector Half(0.0, 0.0, Size.Z / 2.0);

		Model.Profile(TArray<FVector2D>{{-X, -Y}, {X, -Y}, {X, Y}, {-X, Y}}, Centre - Half, Centre + Half, FVector::YAxisVector, static_cast<int32>(Surface));
	}

	void Tube(FPlanModel& Model, const FVector& Start, const FVector& End, const double Radius, const ESurface Surface)
	{
		const double Length = FVector::Distance(Start, End);
		const FVector Along = (End - Start) / Length;
		const int32 Pieces = Length > FPlanModel::LongestWhole ? FMath::CeilToInt32(Length / FPlanModel::LongestPiece) : 1;

		for (int32 Piece = 0; Piece < Pieces; ++Piece)
		{
			const double From = Piece == 0 ? 0.0 : Piece * Length / Pieces - FPlanModel::PieceOverlap;
			const double To = Piece + 1 == Pieces ? Length : (Piece + 1) * Length / Pieces + FPlanModel::PieceOverlap;
			Model.Rod(Start + From * Along, Start + To * Along, Radius, static_cast<int32>(Surface));
		}
	}

	FPlanModel MainTruss()
	{
		constexpr int32 Steel = static_cast<int32>(ESurface::RoofSteel);
		const TArray<FVector2D> Chord = ChordSection();
		const TArray<FVector2D> Member = MemberSection();
		const double Clear = ChordSize / 2.0 - ChordPlate;
		FPlanModel Truss = FPlanModel::ForStructure();

		for (const double Height : {BottomChord, TopChord})
		{
			Truss.Profile(Chord, FVector(-MainTrussReach, Height, 0.0), FVector(MainTrussReach, Height, 0.0), FVector::ZAxisVector, Steel);

			for (const double Joint : {-27.0, -9.0, 9.0, 27.0})
			{
				Splice(Truss, FVector(Joint, Height, 0.0));
			}

			// The bearing on the column at each end: a plate across the chord's section, bolted through.
			for (const double End : {-1.0, 1.0})
			{
				Bar(Truss, FVector(End * (MainTrussReach - 0.02), Height, 0.0), FVector(0.04, ChordSize + 0.16, ChordSize + 0.1), ESurface::RoofSteel);
			}
		}

		for (int32 Post = -PostsPerSide; Post <= PostsPerSide; ++Post)
		{
			const double X = Post * PanelWidth;
			Truss.Profile(Member, FVector(X, BottomChord, 0.0), FVector(X, TopChord, 0.0), FVector::ZAxisVector, Steel);
			NodePlates(Truss, FVector(X, BottomChord, 0.0), 0.86, -0.17, 0.52);
			NodePlates(Truss, FVector(X, TopChord, 0.0), 0.86, -0.52, 0.17);

			// The cleat a purlin is bolted to over the node.
			Bar(Truss, FVector(X + 0.1, TopChord + ChordSize / 2.0 + 0.1, 0.0), FVector(0.012, 0.2, 0.16), ESurface::RoofSteel);
		}

		for (int32 Panel = 0; Panel < PostsPerSide; ++Panel)
		{
			// Each diagonal falls toward the middle, so the load draws it straight.
			for (const double Side : {-1.0, 1.0})
			{
				const FVector Foot(Side * Panel * PanelWidth, BottomChord + 0.5 * Clear, 0.0);
				const FVector Head(Side * (Panel + 1) * PanelWidth, TopChord - 0.5 * Clear, 0.0);
				const FVector Along = (Head - Foot).GetSafeNormal();
				Truss.Profile(Member, Foot + 0.22 * Along, Head - 0.22 * Along, FVector::ZAxisVector, Steel);
			}
		}

		return Truss;
	}

	FPlanModel RiggingBeam()
	{
		const double Middle = GridUnderside + RiggingBeamSize / 2.0;
		const FVector Half(0.0, 0.0, VenueLayout::HallLength / 2.0);
		FPlanModel Beam = FPlanModel::ForStructure();

		Beam.Profile(HSection(RiggingBeamSize, RiggingBeamSize, 0.011, 0.019), FVector(0.0, Middle, 0.0) - Half, FVector(0.0, Middle, 0.0) + Half, FVector::YAxisVector, static_cast<int32>(ESurface::RoofSteel));

		for (int32 Truss = 0; Truss < MainTrussCount; ++Truss)
		{
			const double Z = FirstMainTrussZ + MainTrussSpacing * Truss - VenueLayout::HallMiddle;

			// Stiffeners in the web under the truss, and the bolts through both flanges.
			for (const double Side : {-1.0, 1.0})
			{
				Bar(Beam, FVector(Side * 0.075, Middle, Z), FVector(0.13, RiggingBeamSize - 0.04, 0.012), ESurface::RoofSteel);

				for (const double Along : {-0.12, 0.12})
				{
					Bolt(Beam, FVector(Side * 0.1, GridUnderside + 0.019, Z + Along) - FVector(0.0, 0.019, 0.0), -FVector::YAxisVector, 0.016);
				}
			}

			// A splice with its cover plate, a third of the way to the next truss.
			if (Truss % 2 == 1)
			{
				Bar(Beam, FVector(0.0, GridUnderside - 0.006, Z + 2.6), FVector(RiggingBeamSize - 0.02, 0.012, 0.6), ESurface::RoofSteel);
				Bar(Beam, FVector(0.0, Middle, Z + 2.6), FVector(0.034, RiggingBeamSize - 0.09, 0.5), ESurface::RoofSteel);
			}
		}

		return Beam;
	}

	FPlanModel TrussBrace()
	{
		FPlanModel Brace = FPlanModel::ForStructure();
		const double Half = MainTrussSpacing / 2.0 - ChordSize / 2.0;

		for (const double Side : {-1.0, 1.0})
		{
			const FVector Foot(0.08 * Side, BottomChord + 0.3, -Side * Half);
			const FVector Head(0.08 * Side, TopChord - 0.3, Side * Half);
			Tube(Brace, Foot, Head, 0.07, ESurface::RoofSteel);

			// The gusset each end is bolted to.
			for (const FVector& End : {Foot, Head})
			{
				Bar(Brace, FVector(0.08 * Side + 0.075, End.Y, End.Z - FMath::Sign(End.Z) * 0.1), FVector(0.016, 0.34, 0.42), ESurface::RoofSteel);
			}
		}

		return Brace;
	}

	FPlanModel ChordBrace()
	{
		FPlanModel Brace = FPlanModel::ForStructure();
		const FVector Half(PanelWidth / 2.0 - 0.2, 0.0, MainTrussSpacing / 2.0 - ChordSize / 2.0);

		for (const double Side : {-1.0, 1.0})
		{
			const FVector Middle(0.0, TopChord + 0.08 * Side, 0.0);
			const FVector Reach(Side * Half.X, 0.0, Half.Z);
			Tube(Brace, Middle - Reach, Middle + Reach, 0.06, ESurface::RoofSteel);
		}

		return Brace;
	}

	FPlanModel Purlin()
	{
		constexpr double Height = 0.3;
		const FVector Middle(0.0, DeckHeight - Height / 2.0, 0.0);
		const FVector Half(0.0, 0.0, VenueLayout::HallLength / 2.0);
		FPlanModel Beam = FPlanModel::ForStructure();
		Beam.Profile(HSection(0.15, Height, 0.008, 0.012), Middle - Half, Middle + Half, FVector::YAxisVector, static_cast<int32>(ESurface::RoofSteel));

		return Beam;
	}

	namespace
	{
		/**
		 * The thickness of the insulation the deck is drawn with, closed on top.
		 */
		constexpr double DeckCover = 0.08;

		/**
		 * Lays ribs of the deck side by side from one across the bay to another, from one x to another.
		 */
		void DeckRibs(FPlanModel& Model, const int32 First, const int32 End, const double FromX, const double ToX)
		{
			// Seen along x with y up, the outline's first axis runs against z.
			TArray<FVector2D> Outline;

			for (int32 Rib = First; Rib < End; ++Rib)
			{
				const double Start = DeckBayDepth / 2.0 - Rib * DeckRibPitch;
				Outline.Append({FVector2D(Start, 0.0), FVector2D(Start - 0.42 * DeckRibPitch, 0.0), FVector2D(Start - 0.55 * DeckRibPitch, DeckDepth), FVector2D(Start - 0.87 * DeckRibPitch, DeckDepth)});
			}

			const double Last = DeckBayDepth / 2.0 - End * DeckRibPitch;
			Outline.Append({FVector2D(Last, 0.0), FVector2D(Last, DeckDepth + DeckCover), FVector2D(DeckBayDepth / 2.0 - First * DeckRibPitch, DeckDepth + DeckCover)});
			Model.Profile(Outline, FVector(FromX, DeckHeight, 0.0), FVector(ToX, DeckHeight, 0.0), FVector::YAxisVector, static_cast<int32>(ESurface::Deck));
		}
	}

	FPlanModel RoofDeck()
	{
		FPlanModel Deck = FPlanModel::ForStructure();
		DeckRibs(Deck, 0, FMath::RoundToInt32(DeckBayDepth / DeckRibPitch), -PanelWidth / 2.0, PanelWidth / 2.0);

		return Deck;
	}

	FPlanModel RoofVent()
	{
		constexpr double Kerb = 0.55;
		constexpr double Plate = 0.05;
		const int32 Ribs = FMath::RoundToInt32(DeckBayDepth / DeckRibPitch);
		const int32 Cut = FMath::CeilToInt32(VentDepth / DeckRibPitch);
		const int32 First = (Ribs - Cut) / 2;
		const double Half = PanelWidth / 2.0;
		const double Opening = Cut * DeckRibPitch / 2.0;
		FPlanModel Deck = FPlanModel::ForStructure();

		DeckRibs(Deck, 0, First, -Half, Half);
		DeckRibs(Deck, First + Cut, Ribs, -Half, Half);
		DeckRibs(Deck, First, First + Cut, -Half, -VentWidth / 2.0);
		DeckRibs(Deck, First, First + Cut, VentWidth / 2.0, Half);

		// The kerb stands round the opening from under the sheet to the lid, trimmed below in steel.
		for (const double Side : {-1.0, 1.0})
		{
			Bar(Deck, FVector(Side * (VentWidth / 2.0 + Plate / 2.0), DeckHeight + Kerb / 2.0 - 0.02, 0.0), FVector(Plate, Kerb + 0.04, 2.0 * Opening + 2.0 * Plate), ESurface::Zinc);
			Bar(Deck, FVector(0.0, DeckHeight + Kerb / 2.0 - 0.02, Side * (Opening + Plate / 2.0)), FVector(VentWidth, Kerb + 0.04, Plate), ESurface::Zinc);
			Bar(Deck, FVector(Side * (VentWidth / 2.0 + 0.08), DeckHeight - 0.07, 0.0), FVector(0.08, 0.12, MainTrussSpacing - 0.5), ESurface::RoofSteel);
		}

		Bar(Deck, FVector(0.0, DeckHeight + Kerb, 0.0), FVector(VentWidth + 0.2, 0.04, 2.0 * Opening + 0.2), ESurface::Black);
		// The lid's opener, a gas strut on a bar across the kerb.
		Bar(Deck, FVector(0.0, DeckHeight + 0.24, 0.0), FVector(VentWidth, 0.05, 0.05), ESurface::Zinc);
		Deck.Rod(FVector(0.35, DeckHeight + 0.24, 0.0), FVector(-0.1, DeckHeight + Kerb - 0.03, 0.0), 0.02, static_cast<int32>(ESurface::Zinc));

		return Deck;
	}

	FPlanModel HallColumn()
	{
		constexpr int32 Steel = static_cast<int32>(ESurface::RoofSteel);
		const double Top = TopChord + ChordSize / 2.0;
		FPlanModel Column = FPlanModel::ForStructure();

		Column.Profile(HSection(0.3, 0.6, 0.014, 0.026), FVector(ColumnAxis, 0.0, 0.0), FVector(ColumnAxis, Top, 0.0), FVector::XAxisVector, Steel);
		Bar(Column, FVector(ColumnAxis, 0.02, 0.0), FVector(0.86, 0.04, 0.6), ESurface::RoofSteel);

		// The brackets the chords' bearings are bolted to.
		for (const double Height : {BottomChord, TopChord})
		{
			Bar(Column, FVector(ColumnAxis - 0.31, Height, 0.0), FVector(0.03, ChordSize + 0.16, 0.5), ESurface::RoofSteel);
		}

		return Column;
	}

	FPlanModel GablePost()
	{
		FPlanModel Post = FPlanModel::ForStructure();
		Post.Profile(HSection(0.3, 0.3, 0.01, 0.017), FVector(0.0, 0.0, 0.36), FVector(0.0, DeckHeight - 0.02, 0.36), FVector::ZAxisVector, static_cast<int32>(ESurface::RoofSteel));

		return Post;
	}

	FPlanModel WallSheet()
	{
		constexpr double Pitch = 0.25;
		constexpr double Depth = 0.045;
		constexpr double RailSpacing = 2.7;
		const double Half = VenueLayout::HallLength / 2.0;
		constexpr int32 Sheets = 12;
		const double Width = VenueLayout::HallLength / Sheets;
		const int32 Ribs = FMath::RoundToInt32(Width / Pitch);
		FPlanModel Wall = FPlanModel::ForStructure();

		// The sheets side by side, their ribs upright; seen from above, an outline runs along the wall and out of the
		// hall.
		for (int32 Sheet = 0; Sheet < Sheets; ++Sheet)
		{
			const double First = Sheet * Width - Half;
			const double Last = First + Width;
			TArray<FVector2D> Outline;

			for (int32 Rib = 0; Rib < Ribs; ++Rib)
			{
				const double Start = First + Rib * Pitch;
				Outline.Append({FVector2D(Start, 0.0), FVector2D(Start + 0.55 * Pitch, 0.0), FVector2D(Start + 0.65 * Pitch, Depth), FVector2D(Start + 0.9 * Pitch, Depth)});
			}

			Outline.Append({FVector2D(Last, 0.0), FVector2D(Last, Depth + 0.08), FVector2D(First, Depth + 0.08)});
			Wall.Profile(Outline, FVector(OuterWall, 0.0, 0.0), FVector(OuterWall, DeckHeight, 0.0), FVector::XAxisVector, static_cast<int32>(ESurface::Liner));
		}

		for (int32 Rail = 1; Rail < FMath::CeilToInt32(DeckHeight / RailSpacing); ++Rail)
		{
			const double Height = RailSpacing * Rail;
			Wall.Profile(HSection(0.1, 0.2, 0.006, 0.008), FVector(OuterWall - 0.1, Height, -Half), FVector(OuterWall - 0.1, Height, Half), FVector::XAxisVector, static_cast<int32>(ESurface::RoofSteel));
		}

		return Wall;
	}

	FPlanModel BeamClamp()
	{
		constexpr int32 Zinc = static_cast<int32>(ESurface::Zinc);
		const double Edge = RiggingBeamSize / 2.0;
		FPlanModel Clamp = FPlanModel::ForStructure();

		// Two jaws hooked over the flange, drawn together under it by a spindle that carries the eye.
		for (const double Side : {-1.0, 1.0})
		{
			Bar(Clamp, FVector(Side * (Edge + 0.012), -0.005, 0.0), FVector(0.024, 0.08, 0.09), ESurface::Zinc);
			Bar(Clamp, FVector(Side * (Edge - 0.015), 0.027, 0.0), FVector(0.054, 0.016, 0.09), ESurface::Zinc);
			Bar(Clamp, FVector(Side * 0.09, -0.045, 0.0), FVector(0.15, 0.04, 0.02), ESurface::Zinc);
		}

		Clamp.Rod(FVector(-Edge - 0.06, -0.05, 0.0), FVector(Edge + 0.03, -0.05, 0.0), 0.011, Zinc);
		Clamp.Ring(FVector(0.0, -0.086, 0.0), FVector::XAxisVector, 0.028, 0.008, Zinc);

		return Clamp;
	}

	FPlanModel ChordBasket()
	{
		constexpr int32 Zinc = static_cast<int32>(ESurface::Zinc);
		const double Chord = VenueLayout::TrussSection(VenueLayout::ETrussSection::Standard).ChordRadius;
		FPlanModel Basket = FPlanModel::ForStructure();

		for (const double Side : {-0.025, 0.025})
		{
			Basket.Ring(FVector(Side, 0.0, 0.0), FVector::XAxisVector, Chord + 0.008, 0.008, static_cast<int32>(ESurface::Black));
		}

		Basket.Ring(FVector(0.0, Chord + 0.035, 0.0), FVector::ZAxisVector, 0.024, 0.007, Zinc);

		return Basket;
	}

	FPlanModel DrapeTrack()
	{
		constexpr int32 Zinc = static_cast<int32>(ESurface::Zinc);
		const double Half = DrapePanelWidth / 2.0;
		FPlanModel Track = FPlanModel::ForStructure();
		Track.Rod(FVector(-Half, 0.035, 0.0), FVector(Half, 0.035, 0.0), 0.03, Zinc);

		// The webbing along the cloth's top, and the ties that hold it to the pipe.
		Bar(Track, FVector(0.0, -0.03, 0.0), FVector(DrapePanelWidth, 0.07, 0.03), ESurface::Drape);

		for (int32 Tie = 0; Tie < 10; ++Tie)
		{
			Track.Ring(FVector((Tie + 0.5) * DrapePanelWidth / 10.0 - Half, 0.03, 0.0), FVector::XAxisVector, 0.04, 0.004, static_cast<int32>(ESurface::Black));
		}

		return Track;
	}

	FPlanModel Drape(const int32 Variant)
	{
		constexpr int32 StepsAcross = 150;
		constexpr int32 StepsUp = 26;
		// How far the folds stand out of the drape's plane, at its webbing and at its foot.
		constexpr double DepthAtTop = 0.035;
		constexpr double DepthAtFoot = 0.095;
		const double Height = DrapeTop - 0.02;
		const FRandomStream Stream(4100 + Variant);
		FPlanModel Cloth = FPlanModel::ForStructure();
		Cloth.Plane(FVector2D(DrapePanelWidth, Height), FTransform(FVector(0.0, Height / 2.0, 0.01)), static_cast<int32>(ESurface::Drape), StepsAcross, StepsUp);
		Cloth.Plane(FVector2D(DrapePanelWidth, Height), FTransform(FPlanModel::Turn(FVector::YAxisVector, 180.0), FVector(0.0, Height / 2.0, -0.01)), static_cast<int32>(ESurface::Drape), StepsAcross, StepsUp);

		// Whole numbers of folds, so every panel meets its neighbour in the drape's plane: the pleats sewn in at the
		// top, and the wider falls some of them gather into on the way down.
		const double Pleats = 13.0 + Variant;
		const double Falls = 5.0 + Variant;
		const double Leaning = Stream.FRandRange(-0.5, 0.5);
		const double Gathering = Stream.FRandRange(0.35, 0.6);
		const double WidePhase = Stream.FRandRange(0.0, UE_DOUBLE_TWO_PI);
		const double NarrowPhase = Stream.FRandRange(0.0, UE_DOUBLE_TWO_PI);
		const double FullPhase = Stream.FRandRange(0.0, UE_DOUBLE_TWO_PI);

		Cloth.Reshape([=](UE::Geometry::FDynamicMesh3& Mesh) {
			const double ToMetres = 1.0 / StageSpace::CentimetresPerMetre;

			for (const int32 Vertex : Mesh.VertexIndicesItr())
			{
				FVector3d Point = Mesh.GetVertex(Vertex);
				const double Across = Point.X * ToMetres / DrapePanelWidth + 0.5;
				const double Down = 1.0 - Point.Y * ToMetres / Height;
				const double Inside = FMath::Sin(UE_DOUBLE_PI * Across);
				// No two folds are as wide or as deep as each other, and they wander a little sideways as they fall;
				// none of it where the panel is sewn to the next.
				const double Uneven = 0.024 * FMath::Sin(UE_DOUBLE_TWO_PI * 1.7 * Across + WidePhase) + 0.013 * FMath::Sin(UE_DOUBLE_TWO_PI * 4.3 * Across + NarrowPhase);
				const double Drift = 0.02 * Leaning * Down + 0.01 * FMath::Sin(UE_DOUBLE_TWO_PI * (1.3 * Down + 2.0 * Across) + FullPhase);
				const double Fullness = 0.7 + 0.3 * FMath::Sin(UE_DOUBLE_TWO_PI * (2.6 * Across + 0.4 * Down) + FullPhase);
				const double Wandered = Across + Inside * (Uneven + Drift);
				const double Pleat = FMath::Sin(UE_DOUBLE_TWO_PI * Pleats * Wandered);
				const double Fall = FMath::Sin(UE_DOUBLE_TWO_PI * Falls * Wandered);
				const double Share = Gathering * FMath::SmoothStep(0.1, 1.0, Down);
				const double Depth = FMath::Lerp(DepthAtTop, DepthAtFoot, FMath::SmoothStep(0.0, 0.8, Down));
				// Cloth hangs in rounded folds with sharper valleys between them.
				const double Wave = FMath::Lerp(Pleat, Fall, Share);
				Point.Z += Depth * Fullness * (Wave + 0.25 * FMath::Abs(Wave)) / ToMetres;
				Mesh.SetVertex(Vertex, Point);
			}

			// On one thread: in parallel the engine adds a vertex's normals up in whatever order its threads come to
			// them, so two runs round them differently and the asset is never the same twice.
			constexpr bool bIsParallel = false;
			UE::Geometry::FMeshNormals::QuickRecomputeOverlayNormals(Mesh, false, true, true, bIsParallel);
		});

		// The chain in the hem.
		Bar(Cloth, FVector(0.0, 0.03, 0.0), FVector(DrapePanelWidth, 0.05, 0.05), ESurface::Drape);

		return Cloth;
	}
}

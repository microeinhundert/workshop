#include "Hall/HallModels.h"

namespace Perihelion::HallModels
{
	namespace
	{
		using namespace HallLayout;

		/**
		 * Half the length of a stand's bay.
		 */
		constexpr double HalfBay = StandBayWidth / 2.0;

		/**
		 * How thick a precast terrace unit is.
		 */
		constexpr double TerraceThickness = 0.14;

		/**
		 * How thick the concrete walls beside a vomitory or a portal are.
		 */
		constexpr double MouthWall = 0.2;

		/**
		 * The joint between two precast or two fascia panels.
		 */
		constexpr double Joint = 0.012;

		/**
		 * The radius of a handrail's tube.
		 */
		constexpr double RailRadius = 0.024;

		/**
		 * The radius of the bars under a handrail.
		 */
		constexpr double BarRadius = 0.01;

		/**
		 * The length of a step light's lens across its half of the aisle.
		 */
		constexpr double StepLensWidth = 0.5;

		/**
		 * The height of a step light's lens.
		 */
		constexpr double StepLensHeight = 0.015;

		/**
		 * How many panes the control room's window has.
		 */
		constexpr int32 WindowPanes = 12;

		/**
		 * How wide each of them is.
		 */
		constexpr double WindowPane = ControlRoomWidth / WindowPanes;

		/**
		 * How far the window leans out over the hall from its sill to its head, which throws the room's own reflection
		 * down out of sight.
		 */
		constexpr double WindowLean = 0.3;

		/**
		 * How wide a door's frame shows round it.
		 */
		constexpr double DoorFrame = 0.08;

		/**
		 * How far a step light's channel stands out of its riser.
		 */
		constexpr double StepLensProud = 0.012;

		/**
		 * How far behind the fascia's front the wall beside the audience floor stands.
		 */
		constexpr double FloorWallFace = FloorWall - StandFront;

		/**
		 * The section of a stand's terraces from one row to another: each row's floor and the riser up to the next, on
		 * units of one thickness, and the way behind the last row where asked. Where rows lie before the first, the
		 * section starts with the riser up to it, unless an opening lies under it.
		 */
		TArray<FVector2D> Terraces(const FStand& Stand, const int32 First, const int32 End, const bool bHasWalkway, const bool bHasRiser)
		{
			const double Last = bHasWalkway ? Stand.Back() : FStand::Front(End);
			TArray<FVector2D> Outline;

			for (int32 Row = First; Row < End; ++Row)
			{
				const double Rear = Row + 1 == End ? Last : FStand::Front(Row + 1);
				Outline.Append({FVector2D(FStand::Front(Row), Stand.Floor(Row)), FVector2D(Rear, Stand.Floor(Row))});
			}

			for (int32 Row = End - 1; Row >= First; --Row)
			{
				const double Under = Stand.Floor(Row) - TerraceThickness;
				const double Rear = Row + 1 == End ? Last : FStand::Front(Row + 1) + TerraceThickness;

				if (Row > First)
				{
					Outline.Append({FVector2D(Rear, Under), FVector2D(FStand::Front(Row) + TerraceThickness, Under)});
					continue;
				}

				const double Foot = bHasRiser ? Under - Stand.RowRise : Under;
				Outline.Append({FVector2D(Rear, Under), FVector2D(FStand::Front(Row) + (bHasRiser ? TerraceThickness : 0.0), Under)});

				if (bHasRiser)
				{
					Outline.Append({FVector2D(FStand::Front(Row) + TerraceThickness, Foot), FVector2D(FStand::Front(Row), Foot)});
				}
			}

			return Outline;
		}

		/**
		 * Runs a stand's section along the stand from one place to another.
		 */
		void Run(FPlanModel& Model, const TConstArrayView<FVector2D> Outline, const double From, const double To, const ESurface Surface)
		{
			Model.Profile(Outline, FVector(0.0, 0.0, From), FVector(0.0, 0.0, To), FVector::YAxisVector, static_cast<int32>(Surface));
		}

		/**
		 * The middle of a half aisle at an end of a bay, along the stand.
		 */
		double AisleMiddle(const double Side)
		{
			return Side * (HalfBay - AisleWidth / 4.0);
		}

		/**
		 * Where a row's step light sits: in the riser, close under the row's nosing.
		 */
		FVector StepLens(const FStand& Stand, const int32 Row, const double Middle)
		{
			return FVector(FStand::Front(Row), Stand.Floor(Row) - 0.03, Middle);
		}

		/**
		 * The two raker beams a bay's terraces lie on.
		 */
		void Rakers(FPlanModel& Model, const FStand& Stand, const double Depth)
		{
			constexpr double Width = 0.35;
			const double Low = Stand.Floor(0) - TerraceThickness;
			const double High = Stand.Floor(Stand.Rows - 1) - TerraceThickness;
			const TArray<FVector2D> Outline = {{FirstRow, Low - 0.32}, {FStand::Front(Stand.Rows) + 0.2, High - Depth}, {Stand.Back(), High - Depth}, {Stand.Back(), High}, {FStand::Front(Stand.Rows), High}, {FirstRow, Low}};

			for (const double Middle : {-0.62 * HalfBay, 0.62 * HalfBay})
			{
				Run(Model, Outline, Middle - Width / 2.0, Middle + Width / 2.0, ESurface::Terrace);
			}
		}

		/**
		 * The steps of the two half aisles at a bay's ends, from one row to another, a zinc nosing on each edge and
		 * the channel of a strip of light under every row's.
		 */
		void AisleSteps(FPlanModel& Model, const FStand& Stand, const int32 First, const int32 End)
		{
			constexpr double Nosing = 0.045;
			const double Half = AisleWidth / 2.0;

			for (const double Side : {-1.0, 1.0})
			{
				const double Middle = AisleMiddle(Side);

				for (int32 Row = First; Row < End; ++Row)
				{
					Bar(Model, FVector(FStand::Front(Row) + Nosing / 2.0, Stand.Floor(Row) + 0.002, Middle), FVector(Nosing, 0.008, Half), ESurface::Zinc);

					if (Row > 0)
					{
						Bar(Model, StepLens(Stand, Row, Middle) - FVector(StepLensProud / 2.0, 0.0, 0.0), FVector(StepLensProud, StepLensHeight + 0.012, StepLensWidth + 0.03), ESurface::Black);
					}

					for (int32 Step = 1; Row + 1 < End && Step < Stand.StepsPerRow; ++Step)
					{
						const double Front = FStand::Front(Row + 1) - RowDepth * (Stand.StepsPerRow - Step) / Stand.StepsPerRow;
						const double Rise = Stand.RowRise * Step / Stand.StepsPerRow;
						const double Rear = FStand::Front(Row + 1);
						Bar(Model, FVector((Front + Rear) / 2.0, Stand.Floor(Row) + Rise / 2.0, Middle), FVector(Rear - Front, Rise, Half), ESurface::Terrace);
						Bar(Model, FVector(Front + Nosing / 2.0, Stand.Floor(Row) + Rise + 0.002, Middle), FVector(Nosing, 0.008, Half), ESurface::Zinc);
					}
				}
			}
		}

		/**
		 * A rail on posts along z, its top at a height over a foot, with bars under it.
		 */
		void Rail(FPlanModel& Model, const FVector& Middle, const double Length, const double Height, const int32 Bars)
		{
			constexpr int32 Zinc = static_cast<int32>(ESurface::Zinc);
			constexpr double PostSpacing = 2.0;
			const int32 Posts = FMath::Max(1, FMath::CeilToInt32(Length / PostSpacing));
			const FVector Half(0.0, 0.0, Length / 2.0);
			const FVector Top(0.0, Height - RailRadius, 0.0);
			Model.Rod(Middle + Top - Half, Middle + Top + Half, RailRadius, Zinc);

			for (int32 Bar = 1; Bar <= Bars; ++Bar)
			{
				const FVector Up(0.0, Height * Bar / (Bars + 1.0), 0.0);
				Model.Rod(Middle + Up - Half, Middle + Up + Half, BarRadius, Zinc);
			}

			for (int32 Post = 0; Post < Posts; ++Post)
			{
				const FVector Along(0.0, 0.0, (Post + 0.5) * Length / Posts - Length / 2.0);
				Model.Rod(Middle + Along, Middle + Along + Top, 0.8 * RailRadius, Zinc);
			}
		}

		/**
		 * The fascia before a bay's first row: panels of fair-faced concrete, the rail its strip of light sits
		 * on, a drip under it and the handrail on top. Its panels stop at a height over the fascia's middle where a
		 * portal's mouth breaks it, as wide as the mouth's walls.
		 */
		void Fascia(FPlanModel& Model, const TOptional<double>& MouthTop)
		{
			constexpr int32 Panels = 4;
			constexpr double PanelThickness = 0.04;
			constexpr double PanelWidth = StandBayWidth / Panels;
			const double Half = FasciaHeight / 2.0;

			/**
			 * A panel with its upstand from one place along the bay to another and from one height to another.
			 */
			const auto Panel = [&Model](const double From, const double To, const double Low, const double High) {
				Model.Block(FVector(PanelThickness / 2.0, (Low + High) / 2.0, (From + To) / 2.0), FVector(PanelThickness, High - Low, To - From - Joint), 0.004, static_cast<int32>(ESurface::Concrete));
				Bar(Model, FVector((PanelThickness + FirstRow) / 2.0, (Low + High) / 2.0, (From + To) / 2.0), FVector(FirstRow - PanelThickness, High - Low, To - From), ESurface::Terrace);
			};

			if (MouthTop)
			{
				const double Mouth = PortalWidth / 2.0 + MouthWall;
				Panel(-HalfBay, -Mouth, -Half, Half);
				Panel(-Mouth, Mouth, *MouthTop, Half);
				Panel(Mouth, HalfBay, -Half, Half);
			}
			else
			{
				for (int32 Each = 0; Each < Panels; ++Each)
				{
					Panel(Each * PanelWidth - HalfBay, (Each + 1) * PanelWidth - HalfBay, -Half, Half);
				}

				Bar(Model, FVector(0.1, -Half - 0.012, 0.0), FVector(0.24, 0.024, StandBayWidth), ESurface::RoofSteel);
			}

			// The rail behind the strip of light, and the cap over the panels.
			Bar(Model, FVector(-0.015, 0.5, 0.0), FVector(0.03, 0.06, StandBayWidth), ESurface::Black);

			Bar(Model, FVector(0.1, Half + 0.008, 0.0), FVector(0.24, 0.016, StandBayWidth), ESurface::Zinc);
			Rail(Model, FVector(0.1, Half, 0.0), StandBayWidth, GuardHeight - FirstRowDrop - Half, 0);
		}

		/**
		 * A bay's half pilaster at its stage's end, where two of its wall's panels meet.
		 */
		void Pilaster(FPlanModel& Model, const double Face, const double Low, const double High)
		{
			Model.Block(FVector(Face - 0.06, (Low + High) / 2.0, -HalfBay), FVector(0.3, High - Low, 0.4), 0.015, static_cast<int32>(ESurface::Concrete));
		}

		/**
		 * The front, over the middle of the upper tier's fascia, of the walls that close the tier's ends, at a distance
		 * behind the fascia's front: as high as a guard over the rows beside it.
		 */
		double TierWallTop(const double Behind)
		{
			const double Rows = (Behind - FirstRow) / RowDepth;

			return FMath::Clamp(UpperTier.RowRise * Rows, 0.0, UpperTier.Floor(UpperTier.Rows - 1) + FirstRowDrop) - FirstRowDrop + GuardHeight + 0.1;
		}
	}

	FPlanModel StepLights(const FStand& Stand)
	{
		// The faces look back over the rows, against the stand's outward axis.
		const FQuat Inward = FPlanModel::Turn(FVector::YAxisVector, -90.0);
		FPlanModel Lenses = FPlanModel::ForStructure();

		for (int32 Row = 1; Row < Stand.Rows; ++Row)
		{
			for (const double Side : {-1.0, 1.0})
			{
				const FVector Face = StepLens(Stand, Row, AisleMiddle(Side)) - FVector(StepLensProud + 0.002, 0.0, 0.0);
				Lenses.Plane(FVector2D(StepLensWidth, StepLensHeight), FTransform(Inward, Face), static_cast<int32>(ESurface::StepLens));
			}
		}

		return Lenses;
	}

	FPlanModel BalconyBay()
	{
		FPlanModel Bay = FPlanModel::ForStructure();
		Fascia(Bay, {});
		Run(Bay, Terraces(Balcony, 0, Balcony.Rows, true, false), -HalfBay, HalfBay, ESurface::Terrace);
		Rakers(Bay, Balcony, 0.55);
		AisleSteps(Bay, Balcony, 0, Balcony.Rows);

		return Bay;
	}

	FPlanModel PortalBay()
	{
		constexpr double LidThickness = 0.15;
		const double Floor = (VenueLayout::BackWall - VenueLayout::RakeStart) * VenueLayout::RakeSlope - VenueLayout::FirstBalconyHeight;
		const double Mouth = PortalWidth / 2.0 + MouthWall;
		const double Deep = Balcony.Back();
		FPlanModel Bay = FPlanModel::ForStructure();
		Fascia(Bay, PortalHead + LidThickness);

		// The first two rows run only beside the portal's walls, the other two over it.
		for (const double Side : {-1.0, 1.0})
		{
			Run(Bay, Terraces(Balcony, 0, 2, false, false), FMath::Min(Side * Mouth, Side * HalfBay), FMath::Max(Side * Mouth, Side * HalfBay), ESurface::Terrace);
			Bay.Block(FVector(Deep / 2.0, (Floor + PortalHead) / 2.0, Side * (Mouth - MouthWall / 2.0)), FVector(Deep, PortalHead - Floor, MouthWall), 0.01, static_cast<int32>(ESurface::Concrete));
		}

		Run(Bay, Terraces(Balcony, 2, Balcony.Rows, true, false), -HalfBay, HalfBay, ESurface::Terrace);
		AisleSteps(Bay, Balcony, 0, Balcony.Rows);
		Bay.Block(FVector(Deep / 2.0, PortalHead + LidThickness / 2.0, 0.0), FVector(Deep, LidThickness, 2.0 * Mouth), 0.01, static_cast<int32>(ESurface::Concrete));
		// Its floor, level from the top of the rake, and the closed way beyond its doors.
		Bar(Bay, FVector((Deep + 0.5) / 2.0, Floor - 0.1, 0.0), FVector(Deep - 0.5, 0.2, PortalWidth), ESurface::Concrete);
		Bar(Bay, FVector(Deep, (Floor + PortalHead) / 2.0, 0.0), FVector(0.1, PortalHead - Floor, PortalWidth), ESurface::Concrete);

		// The guard round the lid.
		Rail(Bay, FVector(0.1, FasciaHeight / 2.0, 0.0), 2.0 * Mouth, PortalHead + LidThickness + GuardHeight - FasciaHeight / 2.0, 2);

		return Bay;
	}

	FPlanModel BalconyWall(const double Top, const bool bHasDoorway)
	{
		constexpr double Thickness = BalconyWallThickness;
		const double Floor = Balcony.Floor(Balcony.Rows - 1);
		const double Low = Floor - TerraceThickness;
		const double Face = Balcony.Back();
		FPlanModel Wall = FPlanModel::ForStructure();

		/**
		 * A stretch of the wall between two places along the bay and two heights.
		 */
		const auto Stretch = [&Wall, Face](const double From, const double To, const double Bottom, const double Upper) {
			Bar(Wall, FVector(Face + Thickness / 2.0, (Bottom + Upper) / 2.0, (From + To) / 2.0), FVector(Thickness, Upper - Bottom, To - From), ESurface::Panel);
		};

		/**
		 * The rail that keeps shoes and trolleys off the panels, and the skirting, between two places along the bay.
		 */
		const auto Rails = [&Wall, Face, Floor](const double From, const double To) {
			Bar(Wall, FVector(Face - 0.012, Floor + 0.08, (From + To) / 2.0), FVector(0.024, 0.16, To - From), ESurface::RoofSteel);
			Bar(Wall, FVector(Face - 0.02, Floor + 0.95, (From + To) / 2.0), FVector(0.04, 0.14, To - From), ESurface::Zinc);
		};

		Pilaster(Wall, Face, Low, Top);

		if (!bHasDoorway)
		{
			Stretch(-HalfBay, HalfBay, Low, Top);
			Rails(-HalfBay, HalfBay);

			return Wall;
		}

		constexpr double Opening = AisleWidth / 2.0 + DoorFrame;

		for (const double Side : {-1.0, 1.0})
		{
			const double Near = Side * Opening;
			const double Far = Side * HalfBay;
			Stretch(FMath::Min(Near, Far), FMath::Max(Near, Far), Low, Top);
			Rails(FMath::Min(Near, Far), FMath::Max(Near, Far));
		}

		Stretch(-Opening, Opening, Floor + DoorHeight + DoorFrame, Top);
		Stretch(-Opening, Opening, Low, Floor);

		return Wall;
	}

	FPlanModel Concourse()
	{
		constexpr double Shell = 0.1;
		constexpr double LeafThickness = 0.055;
		constexpr double Jamb = AisleWidth / 2.0;
		constexpr int32 Paint = static_cast<int32>(ESurface::Door);
		const FVector Room = ConcourseSize;
		const double Middle = BalconyWallThickness + Room.X / 2.0;
		const double End = BalconyWallThickness + Room.X;
		FPlanModel Piece = FPlanModel::ForStructure();

		Bar(Piece, FVector(Middle, -Shell / 2.0, 0.0), FVector(Room.X, Shell, Room.Z), ESurface::Terrace);
		Bar(Piece, FVector(Middle, Room.Y + Shell / 2.0, 0.0), FVector(Room.X, Shell, Room.Z), ESurface::Concrete);
		Bar(Piece, FVector(End + Shell / 2.0, Room.Y / 2.0, 0.0), FVector(Shell, Room.Y + 2.0 * Shell, Room.Z + 2.0 * Shell), ESurface::Concrete);
		Bar(Piece, FVector(End - 0.012, 0.08, 0.0), FVector(0.024, 0.16, Room.Z), ESurface::RoofSteel);
		Bar(Piece, FVector(End - 0.02, 0.95, 0.0), FVector(0.04, 0.14, Room.Z), ESurface::Zinc);

		for (const double Side : {-1.0, 1.0})
		{
			Bar(Piece, FVector(Middle, Room.Y / 2.0, Side * (Room.Z + Shell) / 2.0), FVector(Room.X, Room.Y + 2.0 * Shell, Shell), ESurface::Concrete);
			Piece.Block(FVector(BalconyWallThickness / 2.0, (DoorHeight + DoorFrame) / 2.0, Side * (Jamb + DoorFrame / 2.0)), FVector(BalconyWallThickness + 0.03, DoorHeight + DoorFrame, DoorFrame), 0.004, Paint);
		}

		Piece.Block(FVector(BalconyWallThickness / 2.0, DoorHeight + DoorFrame / 2.0, 0.0), FVector(BalconyWallThickness + 0.03, DoorFrame, AisleWidth), 0.004, Paint);

		// The leaf stands open into the concourse, square to the wall, with its kick plate and the bar that opens it.
		const double Leaf = BalconyWallThickness + 0.03 + AisleWidth / 2.0;
		const double Hinge = -(Jamb + LeafThickness / 2.0 + 0.01);
		Piece.Block(FVector(Leaf, DoorHeight / 2.0 + 0.003, Hinge), FVector(AisleWidth - 0.01, DoorHeight - 0.012, LeafThickness), 0.004, Paint);
		Bar(Piece, FVector(Leaf, 0.17, Hinge + LeafThickness / 2.0 + 0.002), FVector(AisleWidth - 0.08, 0.3, 0.004), ESurface::Zinc);
		Piece.Rod(FVector(Leaf - 0.43 * AisleWidth, 1.05, Hinge + 0.1), FVector(Leaf + 0.43 * AisleWidth, 1.05, Hinge + 0.1), 0.016, static_cast<int32>(ESurface::Zinc));

		return Piece;
	}

	FPlanModel ControlRoom()
	{
		constexpr double Half = ControlRoomWidth / 2.0;
		constexpr double Skin = 0.1;
		constexpr double Beam = 0.2;
		constexpr double Header = ControlRoomTop - ControlRoomHead;
		const double Back = Balcony.Back();
		const double Middle = (ControlRoomFront + Back) / 2.0;
		const double Deep = Back - ControlRoomFront;
		FPlanModel Room = FPlanModel::ForStructure();

		// Beams out of the wall carry the floor, the outer two within its sides; the channel along the front closes
		// their ends.
		for (int32 Each = 0; Each <= WindowPanes / 2; ++Each)
		{
			const double Along = FMath::Clamp(Each * 2.0 * WindowPane - Half, 0.06 - Half, Half - 0.06);
			Bar(Room, FVector(Middle, ControlRoomUnderside + Beam / 2.0, Along), FVector(Deep, Beam, 0.12), ESurface::RoofSteel);
		}

		Bar(Room, FVector(Middle, ControlRoomUnderside + Beam + 0.025, 0.0), FVector(Deep, 0.05, ControlRoomWidth), ESurface::RoofSteel);
		Bar(Room, FVector(ControlRoomFront + 0.04, ControlRoomUnderside + 0.125, 0.0), FVector(0.08, 0.25, ControlRoomWidth), ESurface::RoofSteel);

		// Its front under the sill and over the head, in panels as wide as the panes, and its closed sides and roof.
		for (int32 Pane = 0; Pane < WindowPanes; ++Pane)
		{
			const double Along = (Pane + 0.5) * WindowPane - Half;
			Room.Block(FVector(ControlRoomFront + WindowLean + Skin / 2.0, (ControlRoomFloor + ControlRoomSill) / 2.0, Along), FVector(Skin, ControlRoomSill - ControlRoomFloor, WindowPane - Joint), 0.004, static_cast<int32>(ESurface::Liner));
			Room.Block(FVector(ControlRoomFront + Skin / 2.0, ControlRoomHead + Header / 2.0, Along), FVector(Skin, Header, WindowPane - Joint), 0.004, static_cast<int32>(ESurface::Liner));
		}

		Bar(Room, FVector(ControlRoomFront + WindowLean / 2.0 + 0.05, ControlRoomFloor + 0.01, 0.0), FVector(WindowLean + 0.1, 0.02, ControlRoomWidth), ESurface::Zinc);
		Bar(Room, FVector(Middle, ControlRoomTop - Skin / 2.0, 0.0), FVector(Deep, Skin, ControlRoomWidth), ESurface::Liner);
		Bar(Room, FVector(Back - 0.02, (ControlRoomFloor + ControlRoomTop - Skin) / 2.0, 0.0), FVector(0.04, ControlRoomTop - Skin - ControlRoomFloor, ControlRoomWidth - 2.0 * Skin), ESurface::Concrete);

		for (const double Side : {-1.0, 1.0})
		{
			Bar(Room, FVector(Middle, (ControlRoomFloor + ControlRoomTop) / 2.0, Side * (Half - Skin / 2.0)), FVector(Deep, ControlRoomTop - ControlRoomFloor, Skin), ESurface::Liner);
		}

		// The window's bars, from the sill out to the head.
		for (int32 Each = 0; Each <= WindowPanes; ++Each)
		{
			const double Along = FMath::Clamp(Each * WindowPane - Half, -Half + Skin, Half - Skin);
			Room.Rod(FVector(ControlRoomFront + WindowLean + 0.05, ControlRoomSill, Along), FVector(ControlRoomFront + 0.05, ControlRoomHead, Along), 0.022, static_cast<int32>(ESurface::Black));
		}

		Bar(Room, FVector(ControlRoomFront + WindowLean + 0.06, ControlRoomSill + 0.015, 0.0), FVector(0.14, 0.03, ControlRoomWidth - 2.0 * Skin), ESurface::Black);
		Bar(Room, FVector(ControlRoomFront + 0.06, ControlRoomHead - 0.015, 0.0), FVector(0.14, 0.03, ControlRoomWidth - 2.0 * Skin), ESurface::Black);

		// The desk along the window, and at each place two screens that face whoever sits there, and a chair.
		constexpr double Top = ControlRoomFloor + 0.74;
		const double Desk = ControlRoomFront + WindowLean + Skin + 0.42;
		Bar(Room, FVector(Desk, Top - 0.02, 0.0), FVector(0.8, 0.04, ControlRoomWidth - 1.2), ESurface::Black);

		// Each place looks out through the middle of a pane, and its screens stand to either side of that look.
		for (const double Along : {-4.5 * WindowPane, -1.5 * WindowPane, 1.5 * WindowPane, 4.5 * WindowPane})
		{
			for (const double Screen : {-0.86, 0.86})
			{
				Room.Block(FVector(Desk - 0.18, Top + 0.33, Along + Screen), FVector(0.03, 0.36, 0.62), 0.006, static_cast<int32>(ESurface::Black));
				Bar(Room, FVector(Desk - 0.1635, Top + 0.33, Along + Screen), FVector(0.002, 0.33, 0.59), ESurface::ControlRoomScreen);
				Bar(Room, FVector(Desk - 0.2, Top + 0.08, Along + Screen), FVector(0.03, 0.16, 0.06), ESurface::Black);
			}

			Bar(Room, FVector(Desk, ControlRoomFloor + 0.35, Along + WindowPane), FVector(0.7, 0.7, 0.04), ESurface::Black);
			const FVector Chair(Desk + 0.75, ControlRoomFloor, Along);
			Room.Block(Chair + FVector(0.0, 0.47, 0.0), FVector(0.48, 0.08, 0.48), 0.03, static_cast<int32>(ESurface::Black));
			Room.Block(Chair + FVector(0.25, 0.82, 0.0), FVector(0.06, 0.55, 0.44), 0.025, static_cast<int32>(ESurface::Black), FPlanModel::Turn(FVector::ZAxisVector, -8.0));
			Room.Rod(Chair + FVector(0.0, 0.08, 0.0), Chair + FVector(0.0, 0.44, 0.0), 0.03, static_cast<int32>(ESurface::Zinc));
			Room.Drum(Chair + FVector(0.0, 0.04, 0.0), FVector::YAxisVector, 0.28, 0.05, 0.01, static_cast<int32>(ESurface::Black));
		}

		return Room;
	}

	FPlanModel ControlRoomGlass()
	{
		constexpr double Half = ControlRoomWidth / 2.0;
		constexpr double Rise = ControlRoomHead - ControlRoomSill;
		// A face looks along its +z: turned to look out of the room, then down over the hall by the window's lean.
		const FQuat Out = FPlanModel::Turn(FVector::ZAxisVector, FMath::RadiansToDegrees(FMath::Atan2(WindowLean, Rise))) * FPlanModel::Turn(FVector::YAxisVector, -90.0);
		FPlanModel Panes = FPlanModel::ForStructure();

		for (int32 Pane = 0; Pane < WindowPanes; ++Pane)
		{
			const FVector Middle(ControlRoomFront + WindowLean / 2.0 + 0.05, (ControlRoomSill + ControlRoomHead) / 2.0, (Pane + 0.5) * WindowPane - Half);
			Panes.Plane(FVector2D(WindowPane - 0.04, FMath::Sqrt(FMath::Square(Rise) + FMath::Square(WindowLean))), FTransform(Out, Middle), 0);
		}

		return Panes;
	}

	FPlanModel ConcourseLight()
	{
		FPlanModel Panel = FPlanModel::ForStructure();
		Bar(Panel, FVector(ConcourseLightPlace.X, ConcourseLightPlace.Y + 0.015, 0.0), FVector(ConcoursePanel, 0.02, ConcoursePanel), ESurface::LampLens);

		return Panel;
	}

	FPlanModel UpperTierBay(const bool bHasVomitory)
	{
		constexpr double GalleryDepth = 1.7;
		constexpr double WallHeight = 2.5;
		const FStand& Tier = UpperTier;
		const double Walkway = Tier.Floor(Tier.Rows - 1);
		FPlanModel Bay = FPlanModel::ForStructure();
		Fascia(Bay, {});
		Rakers(Bay, Tier, 0.9);

		if (!bHasVomitory)
		{
			Run(Bay, Terraces(Tier, 0, Tier.Rows, true, false), -HalfBay, HalfBay, ESurface::Terrace);
		}
		else
		{
			const double Mouth = ExitWidth / 2.0 + MouthWall;
			const double Floor = Tier.Floor(VomitoryFirstRow);
			const double Front = FStand::Front(VomitoryFirstRow);
			const double Over = FStand::Front(VomitoryEndRow);
			const double Head = Tier.Floor(VomitoryEndRow) - TerraceThickness;
			const double Rear = Over + 3.0;
			Run(Bay, Terraces(Tier, 0, VomitoryFirstRow, false, false), -HalfBay, HalfBay, ESurface::Terrace);
			Run(Bay, Terraces(Tier, VomitoryEndRow, Tier.Rows, true, false), -HalfBay, HalfBay, ESurface::Terrace);

			const TArray<FVector2D> Wall = {{Front, Floor - 0.3}, {Rear, Floor - 0.3}, {Rear, Head}, {Over + 0.05, Head}, {Over + 0.05, Tier.Floor(VomitoryEndRow) + 0.9}, {Over - 0.2, Tier.Floor(VomitoryEndRow) + 0.9}, {Front, Floor + GuardHeight}};

			for (const double Side : {-1.0, 1.0})
			{
				const double Inner = Side * Mouth;
				const double Outer = Side * HalfBay;
				Run(Bay, Terraces(Tier, VomitoryFirstRow, VomitoryEndRow, false, true), FMath::Min(Inner, Outer), FMath::Max(Inner, Outer), ESurface::Terrace);
				// The riser from the last of those rows to the first that runs over the mouth.
				Bar(Bay, FVector(Over + TerraceThickness / 2.0, Tier.Floor(VomitoryEndRow) - 0.3, (Inner + Outer) / 2.0), FVector(TerraceThickness, 0.58, HalfBay - Mouth), ESurface::Terrace);
				Run(Bay, Wall, FMath::Min(Inner, Inner - Side * MouthWall), FMath::Max(Inner, Inner - Side * MouthWall), ESurface::Concrete);
			}

			// The wall that guards the row over the mouth, the way's floor and its closed end.
			Bay.Block(FVector(Over - 0.05, Tier.Floor(VomitoryEndRow) + 0.375, 0.0), FVector(0.1, 1.05, ExitWidth), 0.01, static_cast<int32>(ESurface::Concrete));
			Bar(Bay, FVector((Front + Rear) / 2.0, Floor - 0.08, 0.0), FVector(Rear - Front, 0.16, ExitWidth), ESurface::Concrete);
			Bar(Bay, FVector(Rear, (Floor + Head) / 2.0, 0.0), FVector(0.1, Head - Floor, 2.0 * Mouth), ESurface::Concrete);
			Rail(Bay, FVector(Front + 0.05, Floor, 0.0), ExitWidth - 0.5, GuardHeight, 3);
			// The batten that lights the way in, behind the wall over the mouth and out of the hall's sight.
			Bay.Block(VomitoryLightPlace + FVector(0.0, 0.035, 0.0), FVector(0.09, 0.05, 1.25), 0.005, static_cast<int32>(ESurface::Black));
		}

		AisleSteps(Bay, Tier, 0, Tier.Rows);

		// A handrail up the middle of the aisle at the bay's far end, broken at every second row so that people cross
		// it.
		for (int32 Row = 1; Row + 1 < Tier.Rows; Row += 2)
		{
			const FVector Foot(FStand::Front(Row) + 0.15, Tier.Floor(Row), HalfBay);
			const FVector Head(FStand::Front(Row + 1) + 0.15, Tier.Floor(Row + 1), HalfBay);
			const FVector Up(0.0, 0.95, 0.0);

			for (const FVector& Post : {Foot, Head})
			{
				Bay.Rod(Post, Post + Up, 0.8 * RailRadius, static_cast<int32>(ESurface::Zinc));
			}

			Bay.Rod(Foot + Up, Head + Up, RailRadius, static_cast<int32>(ESurface::Zinc));
		}

		// The wall behind the way at the tier's back, and on it the gallery to the plant, guarded toward the hall.
		const double Back = Tier.Back();
		Bar(Bay, FVector(Back + 0.1, Walkway + WallHeight / 2.0 - TerraceThickness / 2.0, 0.0), FVector(0.2, WallHeight + TerraceThickness, StandBayWidth), ESurface::Panel);
		Pilaster(Bay, Back, Walkway - TerraceThickness, Walkway + WallHeight);
		Bar(Bay, FVector(Back + GalleryDepth / 2.0, Walkway + WallHeight + 0.05, 0.0), FVector(GalleryDepth, 0.1, StandBayWidth), ESurface::Concrete);
		Rail(Bay, FVector(Back + 0.08, Walkway + WallHeight + 0.1, 0.0), StandBayWidth, GuardHeight, 2);

		return Bay;
	}

	FPlanModel FloorWallBay(const TOptional<double> Threshold)
	{
		constexpr double Thickness = 0.28;
		constexpr double Top = 3.6;
		constexpr double RailHeight = 0.95;
		constexpr int32 Concrete = static_cast<int32>(ESurface::Concrete);
		const double Middle = FloorWallFace + Thickness / 2.0;
		FPlanModel Bay = FPlanModel::ForStructure();

		/**
		 * A piece of the wall from one place along the bay to another and from one height to another.
		 */
		const auto Wall = [&Bay, Middle](const double From, const double To, const double Low, const double High) {
			Bay.Block(FVector(Middle, (Low + High) / 2.0, (From + To) / 2.0), FVector(Thickness, High - Low, To - From), 0.008, Concrete);
		};

		/**
		 * The steel rail along the wall that takes the cases and the barriers, from one place to another.
		 */
		const auto Guard = [&Bay](const double From, const double To) {
			Bar(Bay, FVector(FloorWallFace - 0.03, RailHeight, (From + To) / 2.0), FVector(0.06, 0.18, To - From), ESurface::Zinc);
		};

		if (!Threshold)
		{
			Wall(-HalfBay, HalfBay, 0.0, Top);
			Guard(-HalfBay, HalfBay);
		}
		else
		{
			const double Opening = ExitWidth / 2.0 + 0.08;
			const double Head = *Threshold + DoorHeight + 0.08;
			Wall(-HalfBay, -Opening, 0.0, Top);
			Wall(Opening, HalfBay, 0.0, Top);
			Wall(-Opening, Opening, Head, Top);
			Guard(-HalfBay, -Opening - 0.15);
			Guard(Opening + 0.15, HalfBay);

			if (*Threshold > 0.0)
			{
				Wall(-Opening, Opening, 0.0, *Threshold);
			}
		}

		Bay.Block(FVector(FloorWallFace - 0.05, Top / 2.0, -HalfBay), FVector(0.42, Top, 0.45), 0.015, Concrete);

		// The cable tray and the conduits under the balcony, along the head of the wall.
		Bar(Bay, FVector(FloorWallFace - 0.16, 3.42, 0.0), FVector(0.3, 0.004, StandBayWidth), ESurface::Zinc);

		for (const double Edge : {-0.31, -0.01})
		{
			Bar(Bay, FVector(FloorWallFace + Edge, 3.45, 0.0), FVector(0.004, 0.06, StandBayWidth), ESurface::Zinc);
		}

		for (int32 Conduit = 0; Conduit < 3; ++Conduit)
		{
			const FVector From(FloorWallFace - 0.02, 3.12 + 0.05 * Conduit, -HalfBay);
			Bay.Rod(From, From + FVector(0.0, 0.0, StandBayWidth), 0.0125, static_cast<int32>(ESurface::Zinc));
		}

		return Bay;
	}

	FPlanModel StairTower(const int32 Side)
	{
		constexpr double Thickness = 0.25;
		constexpr double Front = 5.75;
		constexpr int32 Columns = 6;
		constexpr double Storey = 3.35;
		constexpr int32 Concrete = static_cast<int32>(ESurface::Concrete);
		const double TierHeight = VenueLayout::FirstBalconyHeight + 2.0 * VenueLayout::BalconySpacing;
		const double Inner = FloorWallFace;
		const double Outer = UpperTier.Back();
		const double Width = (Outer - Inner) / Columns;
		FPlanModel Tower = FPlanModel::ForStructure();

		/**
		 * A wall across the tower, drawn from the stand's section: run along z, with its first axis out of the hall on
		 * either side.
		 */
		const auto Across = [&Tower, Side](TArray<FVector2D> Outline, const double From, const double To, const ESurface Surface) {
			for (FVector2D& Point : Outline)
			{
				Point.X = Side * (StandFront + Point.X);
			}

			Run(Tower, Outline, From, To, Surface);
		};

		/**
		 * A block of the tower by its place behind the fascia's front, on the tower's side.
		 */
		const auto Beside = [&Tower, Side](const FVector& Centre, const FVector& Size, const double Radius, const ESurface Surface) {
			Tower.Block(FVector(Side * (StandFront + Centre.X), Centre.Y, Centre.Z), Size, Radius, static_cast<int32>(Surface));
		};

		// The wall toward the stage: precast panels a storey high, cut at the top along the tier's guard.
		for (int32 Column = 0; Column < Columns; ++Column)
		{
			const double Left = Inner + Column * Width + Joint / 2.0;
			const double Right = Left + Width - Joint;
			const double LeftTop = TierHeight + TierWallTop(Left);
			const double RightTop = TierHeight + TierWallTop(Right);

			for (int32 Level = 0; Level < FMath::CeilToInt32(RightTop / Storey); ++Level)
			{
				const double Low = Storey * Level;
				const double High = Low + Storey - Joint;

				if (Low >= LeftTop)
				{
					// Only a corner of the panel lies under the guard.
					const double Meets = FMath::Lerp(Left, Right, (Low - LeftTop) / (RightTop - LeftTop));
					Across({{Meets, Low}, {Right, Low}, {Right, FMath::Min(High, RightTop)}}, Front, Front + Thickness, ESurface::Concrete);
					continue;
				}

				TArray<FVector2D> Panel = {{Left, Low}, {Right, Low}, {Right, FMath::Min(High, RightTop)}};

				if (High > LeftTop && High < RightTop)
				{
					Panel.Add(FVector2D(FMath::Lerp(Left, Right, (High - LeftTop) / (RightTop - LeftTop)), High));
				}

				Panel.Add(FVector2D(Left, FMath::Min(High, LeftTop)));
				Across(MoveTemp(Panel), Front, Front + Thickness, ESurface::Concrete);
			}
		}

		// The wall toward the audience floor, and the one that closes the upper tier's rows behind it.
		const double InnerTop = TierHeight - 0.65;

		for (int32 Level = 0; Level < FMath::CeilToInt32(InnerTop / Storey); ++Level)
		{
			const double Low = Storey * Level;
			const double High = FMath::Min(Low + Storey - Joint, InnerTop);
			Beside(FVector(Inner + Thickness / 2.0, (Low + High) / 2.0, (Front + StandStart) / 2.0), FVector(Thickness, High - Low, StandStart - Front), 0.008, ESurface::Concrete);
		}

		// Its edge stands behind the fascias' panels, not in their plane.
		constexpr double Edge = 0.06;
		Across({{Edge, 3.35}, {Outer, 3.35}, {Outer, TierHeight + TierWallTop(Outer)}, {FStand::Front(UpperTier.Rows), TierHeight + TierWallTop(Outer)}, {Edge, TierHeight + TierWallTop(Edge)}}, StandStart - 0.2, StandStart, ESurface::Concrete);

		for (int32 Column = 0; Column < Columns; ++Column)
		{
			Beside(FVector(Inner + (Column + 0.5) * Width, 0.1, (Front + StandStart) / 2.0), FVector(Width, 0.2, StandStart - Front), 0.01, ESurface::Concrete);
		}

		// The three fascias run on along the tower to its corner.
		for (int32 Level = 0; Level < VenueLayout::BalconyCount; ++Level)
		{
			const double Height = VenueLayout::FirstBalconyHeight + VenueLayout::BalconySpacing * Level;
			const double Along = (VenueLayout::SideBalconyStart + StandStart) / 2.0;
			const double Length = StandStart - VenueLayout::SideBalconyStart;
			Beside(FVector(0.02, Height, Along), FVector(0.04, FasciaHeight, Length - Joint), 0.004, ESurface::Concrete);
			Beside(FVector((Inner + 0.04) / 2.0, Height, Along), FVector(Inner - 0.04, FasciaHeight - 0.02, Length - 0.06), 0.01, ESurface::RoofSteel);
			Beside(FVector(0.1, Height + FasciaHeight / 2.0 + 0.008, Along), FVector(0.24, 0.016, Length), 0.003, ESurface::Zinc);
		}

		// The cap on the sloping wall.
		for (const double Z : {Front + Thickness / 2.0, StandStart - 0.1})
		{
			const FVector Foot(Side * (StandFront + (Z < 7.0 ? Inner : 0.0)), TierHeight + TierWallTop(Z < 7.0 ? Inner : 0.0) + 0.03, Z);
			const FVector Head(Side * (StandFront + FStand::Front(UpperTier.Rows)), TierHeight + TierWallTop(Outer) + 0.03, Z);
			Tube(Tower, Foot, Head, 0.03, ESurface::Zinc);
			Tower.Rod(Head, FVector(Side * (StandFront + Outer), Head.Y, Z), 0.03, static_cast<int32>(ESurface::Zinc));
		}

		// The risers that feed the stage, up the wall beside the audience: a tray and the cables in it.
		for (int32 Length = 0; Length < 4; ++Length)
		{
			Beside(FVector(Inner + 2.6, 1.7 + 3.0 * Length, Front - 0.03), FVector(0.5, 2.996, 0.03), 0.003, ESurface::Zinc);
		}

		for (int32 Cable = 0; Cable < 7; ++Cable)
		{
			const double X = Side * (StandFront + Inner + 2.42 + 0.06 * Cable);
			Tube(Tower, FVector(X, 0.2, Front - 0.07), FVector(X, 12.1, Front - 0.07), 0.018 + 0.004 * (Cable % 3), ESurface::Black);
		}

		return Tower;
	}

	FPlanModel CornerCore()
	{
		const double TierHeight = VenueLayout::FirstBalconyHeight + 2.0 * VenueLayout::BalconySpacing;
		const double Top = TierHeight + TierWallTop(UpperTier.Back());
		const double Depth = VenueLayout::HallEnd - BackStandFront - 0.6;
		FPlanModel Core = FPlanModel::ForStructure();

		// Precast panels a storey high, three across, sealed behind their joints.
		constexpr double Seal = 0.03;
		Bar(Core, FVector(StandFront + UpperTier.Back() / 2.0, Top / 2.0, BackStandFront + Depth / 2.0), FVector(UpperTier.Back() - 2.0 * Seal, Top - 2.0 * Seal, Depth - 2.0 * Seal), ESurface::Concrete);
		constexpr int32 Across = 3;
		constexpr double Storey = 3.35;
		const double Width = UpperTier.Back() / Across;

		for (int32 Column = 0; Column < Across; ++Column)
		{
			for (int32 Level = 0; Level < FMath::CeilToInt32(Top / Storey); ++Level)
			{
				const double Low = Storey * Level;
				const double High = FMath::Min(Low + Storey - Joint, Top);
				Core.Block(FVector(StandFront + (Column + 0.5) * Width, (Low + High) / 2.0, BackStandFront + Depth / 2.0), FVector(Width - Joint, High - Low, Depth), 0.01, static_cast<int32>(ESurface::Concrete));
			}
		}

		Bar(Core, FVector(StandFront + UpperTier.Back() / 2.0, Top + 0.03, BackStandFront + 0.12), FVector(UpperTier.Back(), 0.06, 0.3), ESurface::Zinc);

		return Core;
	}

	FPlanModel SeatRow(const int32 Seats, const double Pitch)
	{
		constexpr int32 Shell = static_cast<int32>(ESurface::Seat);
		const double Length = Seats * Pitch;
		FPlanModel Row = FPlanModel::ForStructure();

		// The beam along the riser that carries them.
		Bar(Row, FVector(-0.05, 0.36, 0.0), FVector(0.06, 0.04, Length), ESurface::Zinc);

		for (int32 Seat = 0; Seat < Seats; ++Seat)
		{
			const double Z = (Seat + 0.5) * Pitch - Length / 2.0;
			// The back leans against the sitter's weight; the seat, tipped up, stands before it.
			Row.Block(FVector(-0.125, 0.585, Z), FVector(0.03, 0.41, Pitch - 0.06), 0.013, Shell, FPlanModel::Turn(FVector::ZAxisVector, -10.0));
			Row.Block(FVector(-0.235, 0.5, Z), FVector(0.05, 0.4, Pitch - 0.09), 0.02, Shell, FPlanModel::Turn(FVector::ZAxisVector, 6.0));
			Bar(Row, FVector(-0.14, 0.4, Z), FVector(0.16, 0.05, 0.05), ESurface::Black);
			Bar(Row, FVector(-0.18, 0.64, Z - Pitch / 2.0), FVector(0.3, 0.03, 0.04), ESurface::Black);
			Bar(Row, FVector(-0.07, 0.5, Z - Pitch / 2.0), FVector(0.05, 0.28, 0.03), ESurface::Black);
		}

		return Row;
	}

	FPlanModel DoorSet(const double Width, const int32 Leaves, const bool bIsSetBack)
	{
		constexpr double Frame = DoorFrame;
		constexpr double LeafThickness = 0.055;
		constexpr int32 Paint = static_cast<int32>(ESurface::Door);
		const double Leaf = Width / Leaves;
		// The leaves' faces: deep in an opening, or proud of a wall and of the rail along it.
		const double Face = bIsSetBack ? 0.12 : -0.055;
		const double FrameDepth = bIsSetBack ? 0.24 : 0.1;
		const double FrameMiddle = bIsSetBack ? FrameDepth / 2.0 - 0.01 : -FrameDepth / 2.0 + 0.005;
		FPlanModel Door = FPlanModel::ForStructure();

		for (const double Side : {-1.0, 1.0})
		{
			Door.Block(FVector(FrameMiddle, (DoorHeight + Frame) / 2.0, Side * (Width + Frame) / 2.0), FVector(FrameDepth, DoorHeight + Frame, Frame), 0.004, Paint);
		}

		Door.Block(FVector(FrameMiddle, DoorHeight + Frame / 2.0, 0.0), FVector(FrameDepth, Frame, Width), 0.004, Paint);

		for (int32 Each = 0; Each < Leaves; ++Each)
		{
			const double Middle = (Each + 0.5) * Leaf - Width / 2.0;
			// Its hinges on the frame's side, its lock in the pair's middle.
			const double Lock = Each % 2 == 0 ? 1.0 : -1.0;
			Door.Block(FVector(Face + LeafThickness / 2.0, DoorHeight / 2.0 + 0.003, Middle), FVector(LeafThickness, DoorHeight - 0.012, Leaf - 0.01), 0.004, Paint);
			Bar(Door, FVector(Face - 0.002, 0.17, Middle), FVector(0.004, 0.3, Leaf - 0.08), ESurface::Zinc);
			Bar(Door, FVector(Face - 0.002, 1.55, Middle + 0.28 * Lock * Leaf), FVector(0.006, 0.62, 0.16), ESurface::DoorPane);

			// The bar across the leaf that opens it when it is pushed.
			Door.Rod(FVector(Face - 0.075, 1.05, Middle - 0.43 * Leaf), FVector(Face - 0.075, 1.05, Middle + 0.43 * Leaf), 0.016, static_cast<int32>(ESurface::Zinc));

			for (const double End : {-0.4, 0.4})
			{
				Bar(Door, FVector(Face - 0.045, 1.05, Middle + End * Leaf), FVector(0.09, 0.11, 0.05), ESurface::Black);
			}
		}

		return Door;
	}

	FPlanModel ExitSignHousing()
	{
		constexpr double FaceBack = 0.003;
		FPlanModel Sign = FPlanModel::ForStructure();
		const FVector Size(VenueLayout::ExitSignWidth + ExitSignMargin, VenueLayout::ExitSignTall + ExitSignMargin, ExitSignDepth - FaceBack);
		Sign.Block(FVector(0.0, 0.0, -FaceBack - Size.Z / 2.0), Size, 0.006, static_cast<int32>(ESurface::Black));

		return Sign;
	}
}

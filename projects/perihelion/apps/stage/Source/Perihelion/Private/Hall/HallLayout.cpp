#include "HallLayout.h"

#include "Algo/AnyOf.h"
#include "Math/RandomStream.h"

#include "PixelLines.h"
#include "StageAssets.h"
#include "StageSpace.h"

namespace Perihelion::HallLayout
{
	namespace
	{
		using StageSpace::PlanTurn;

		/**
		 * The radius the venue's cable of unit length is modelled with (`SM_Cable`).
		 */
		constexpr double CableRadius = 0.031;

		/**
		 * The radius of a wire rope that holds a truss.
		 */
		constexpr double SlingRadius = 0.008;

		/**
		 * The radius of the threaded rod a carrier beam hangs on.
		 */
		constexpr double RodRadius = 0.012;

		/**
		 * The radius of the wires that hold the lighter things: the spine LEDs, the pixel lines, a sign, a drape's
		 * track.
		 */
		constexpr double WireRadius = 0.005;

		/**
		 * How far under the flange a beam clamp grips its eye hangs.
		 */
		constexpr double ClampEye = 0.115;

		/**
		 * How far over a carrier beam's axis the top of its upper flange lies.
		 */
		constexpr double CarrierTop = 0.213;

		/**
		 * How much wider a carrier beam's flange is than a rigging beam's, whose width the clamp is modelled for.
		 */
		constexpr double CarrierClampWidening = 1.4;

		/**
		 * The top of the spine LEDs' housings, where their wires end.
		 */
		constexpr double SpineTop = VenueLayout::AnchorHeight + 0.053;

		/**
		 * The depths the spine LEDs' wires hang at: clear of every carrier beam and roof truss they pass.
		 */
		constexpr double SpineWireDepths[] = {29.0, 36.5, 40.5, 46.5, 53.5, 60.0, 64.0, 67.8};

		/**
		 * The depths the wires of the drapes beside the stage hang at: clear of every roof truss they pass.
		 */
		constexpr double SideDrapeDepths[] = {-18.5, -15.2, -11.5, -8.5, -4.4, -1.4, 1.2, 4.8};

		/**
		 * The bays of a stand that have a vomitory or a door in their wall, from the stage on.
		 */
		constexpr int32 DoorBays[] = {1, 4, 7};

		/**
		 * The bays of the back stands that have a door in their wall.
		 */
		constexpr int32 BackDoorBays[] = {2, 5};

		/**
		 * The bays of the first back balcony an exit from the floor runs through.
		 */
		constexpr int32 PortalBays[] = {0, 2, 5, 7};

		/**
		 * The levels a side's stands have a balcony on; its third is the upper tier's.
		 */
		constexpr int32 SideBalconies = 2;

		/**
		 * The bays of the deck across the hall whose middle sheet holds a smoke vent, by the purlins left of them from
		 * the middle one.
		 */
		constexpr int32 VentColumns[] = {-5, -2, 1, 4};

		/**
		 * Whether a list holds a number.
		 */
		template <int32 Count> constexpr bool Holds(const int32 (&List)[Count], const int32 Number)
		{
			for (const int32 Each : List)
			{
				if (Each == Number)
				{
					return true;
				}
			}

			return false;
		}

		/**
		 * One of the hall's three runs of stands.
		 */
		enum class ERun : uint8
		{
			/**
			 * The house right side.
			 */
			Right,

			/**
			 * The house left side.
			 */
			Left,

			/**
			 * The back of the hall.
			 */
			Back,
		};

		/**
		 * The frame of a bay of a stand in the stage plan: from its fascia's front outward along x, at a height, its
		 * middle along the stand at the origin.
		 */
		FTransform BayFrame(const ERun Run, const double Height, const int32 Bay)
		{
			const double Along = (Bay - (StandBays - 1) / 2.0) * StandBayWidth;
			const double Deep = StandStart + StandBays * StandBayWidth / 2.0 + Along;

			switch (Run)
			{
				case ERun::Right:
					return FTransform(FVector(StandFront, Height, Deep));
				case ERun::Left:
					return FTransform(PlanTurn(FVector::YAxisVector, 180.0), FVector(-StandFront, Height, Deep));
				case ERun::Back:
					return FTransform(PlanTurn(FVector::YAxisVector, -90.0), FVector(Along, Height, BackStandFront));
			}

			checkNoEntry();

			return FTransform::Identity;
		}

		/**
		 * Where the catwalks along the hall run, across it, from the house left.
		 */
		constexpr double WaysAlong[] = {-34.4, -16.4, 16.4, 34.4};

		/**
		 * Where the catwalks across the hall run, toward the audience.
		 */
		constexpr double WaysAcross[] = {-2.0, 22.0, 54.0};

		/**
		 * Where the catwalks along the hall start, over the stage's back.
		 */
		constexpr double WayStart = -18.0;

		/**
		 * Where they end, over the last seats.
		 */
		constexpr double WayEnd = 74.0;

		/**
		 * The straight runs the house lights hang along, 4 m apart: under each way along the hall, and under the ways
		 * across from one side of the hall to the other.
		 */
		TArray<FCatwalk> LampRuns()
		{
			constexpr double AcrossEnd = 34.0;
			TArray<FCatwalk> Runs;

			for (const double X : WaysAlong)
			{
				Runs.Add({.Start = FVector(X, CatwalkHeight, WayStart), .End = FVector(X, CatwalkHeight, WayEnd)});
			}

			for (const double Z : WaysAcross)
			{
				Runs.Add({.Start = FVector(-AcrossEnd, CatwalkHeight, Z), .End = FVector(AcrossEnd, CatwalkHeight, Z)});
			}

			return Runs;
		}

		/**
		 * The pieces the catwalks are built of: whole ones, those whose rails open where another way joins, and the
		 * rails across the ends.
		 */
		void AddCatwalks(TArray<FPiece>& Pieces)
		{
			FPiece Whole{.Name = StageAssets::CatwalkMesh, .Mesh = StageAssets::CatwalkMesh, .bBouncesLight = false};
			FPiece Crossings{.Name = StageAssets::CatwalkCrossingMesh, .Mesh = StageAssets::CatwalkCrossingMesh, .bBouncesLight = false};
			FPiece FrontTurns{.Name = StageAssets::CatwalkTurnMesh(1), .Mesh = StageAssets::CatwalkTurnMesh(1), .bBouncesLight = false};
			FPiece BackTurns{.Name = StageAssets::CatwalkTurnMesh(-1), .Mesh = StageAssets::CatwalkTurnMesh(-1), .bBouncesLight = false};
			FPiece Ends{.Name = StageAssets::CatwalkEndMesh, .Mesh = StageAssets::CatwalkEndMesh, .bBouncesLight = false};

			// Turned so that a piece's far end lies toward the audience, or toward the stage.
			const FQuat ToAudience = PlanTurn(FVector::YAxisVector, -90.0);
			const FQuat ToStage = PlanTurn(FVector::YAxisVector, 90.0);

			for (const FCatwalk& Way : Catwalks())
			{
				const FVector Along = (Way.End - Way.Start).GetSafeNormal();
				const double Length = FVector::Distance(Way.Start, Way.End);
				const int32 Count = FMath::RoundToInt32(Length / CatwalkPiece);
				const double Piece = Length / Count;
				const bool bIsAlongHall = Way.Start.X == Way.End.X;

				for (int32 Each = 0; Each < Count; ++Each)
				{
					const FVector Middle = Way.Start + (Each + 0.5) * Piece * Along;

					if (!bIsAlongHall)
					{
						// What lies between two ways is not a whole number of pieces long: each is a hand's width
						// longer or shorter.
						Whole.Places.Add(FTransform(FQuat::Identity, Middle, FVector(Piece / CatwalkPiece, 1.0, 1.0)));
						continue;
					}

					const bool bJoinsAhead = Algo::AnyOf(WaysAcross, [&Middle](const double Z) {
						return FMath::IsNearlyEqual(Middle.Z + CatwalkPiece / 2.0, Z, 0.01);
					});
					const bool bJoinsBehind = Algo::AnyOf(WaysAcross, [&Middle](const double Z) {
						return FMath::IsNearlyEqual(Middle.Z - CatwalkPiece / 2.0, Z, 0.01);
					});

					if (!bJoinsAhead && !bJoinsBehind)
					{
						Whole.Places.Add(FTransform(ToAudience, Middle));
						continue;
					}

					const FTransform Place(bJoinsAhead ? ToAudience : ToStage, Middle);
					const bool bIsOuter = FMath::Abs(Way.Start.X) > WaysAlong[UE_ARRAY_COUNT(WaysAlong) - 2];

					if (!bIsOuter)
					{
						Crossings.Places.Add(Place);
						continue;
					}

					// The outer ways open toward the middle of the hall alone.
					const bool bOpensToFront = Place.InverseTransformVectorNoScale(FVector(-Way.Start.X, 0.0, 0.0)).Z > 0.0;
					(bOpensToFront ? FrontTurns : BackTurns).Places.Add(Place);
				}

				if (bIsAlongHall)
				{
					Ends.Places.Add(FTransform(ToStage, Way.Start));
					Ends.Places.Add(FTransform(ToAudience, Way.End));
				}
			}

			Pieces.Append({MoveTemp(Whole), MoveTemp(Crossings), MoveTemp(FrontTurns), MoveTemp(BackTurns), MoveTemp(Ends)});
		}

		/**
		 * Where the door behind a bay of a balcony stands: the middle of its threshold on the wall's face.
		 */
		FTransform Doorway(const FTransform& Bay)
		{
			return FTransform(FVector(Balcony.Back(), Balcony.Floor(Balcony.Rows - 1), 0.0)) * Bay;
		}

		/**
		 * The height of a level of the stands, the middle of its fascia.
		 */
		double LevelHeight(const int32 Level)
		{
			return VenueLayout::FirstBalconyHeight + VenueLayout::BalconySpacing * Level;
		}

		/**
		 * A wire from one point to another: the venue's cable of unit length, drawn to a radius and a length.
		 */
		FTransform Wire(const FVector& From, const FVector& To, const double Radius)
		{
			const FVector Span = To - From;
			const double Thickness = Radius / CableRadius;

			return FTransform(FQuat::FindBetweenNormals(FVector::YAxisVector, Span.GetSafeNormal()), (From + To) / 2.0, FVector(Thickness, Span.Size(), Thickness));
		}

		/**
		 * The eye of the clamp on a rigging beam, under a point of the beam's underside.
		 */
		FVector EyeUnder(const FVector& Point)
		{
			return Point - FVector(0.0, ClampEye, 0.0);
		}

		/**
		 * The roof's steel, its deck, and the walls that close the hall under it.
		 */
		void AddShell(TArray<FPiece>& Pieces)
		{
			FPiece Trusses{.Name = StageAssets::MainTrussMesh, .Mesh = StageAssets::MainTrussMesh};
			FPiece Columns{.Name = StageAssets::HallColumnMesh, .Mesh = StageAssets::HallColumnMesh};
			FPiece TrussBraces{.Name = StageAssets::TrussBraceMesh, .Mesh = StageAssets::TrussBraceMesh};
			FPiece ChordBraces{.Name = StageAssets::ChordBraceMesh, .Mesh = StageAssets::ChordBraceMesh};

			for (int32 Truss = 0; Truss < MainTrussCount; ++Truss)
			{
				const double Z = MainTrusses()[Truss];
				Trusses.Places.Add(FTransform(FVector(0.0, 0.0, Z)));
				Columns.Places.Add(FTransform(FVector(0.0, 0.0, Z)));
				Columns.Places.Add(FTransform(PlanTurn(FVector::YAxisVector, 180.0), FVector(0.0, 0.0, Z)));

				if (Truss + 1 == MainTrussCount)
				{
					continue;
				}

				const double Between = Z + MainTrussSpacing / 2.0;

				for (const double X : {-24.0, 0.0, 24.0})
				{
					TrussBraces.Places.Add(FTransform(FVector(X, 0.0, Between)));
				}

				for (int32 Panel = -PostsPerSide; (Truss == 0 || Truss + 2 == MainTrussCount) && Panel < PostsPerSide; ++Panel)
				{
					ChordBraces.Places.Add(FTransform(FVector((Panel + 0.5) * PanelWidth, 0.0, Between)));
				}
			}

			FPiece Beams{.Name = StageAssets::RiggingBeamMesh, .Mesh = StageAssets::RiggingBeamMesh};

			for (const double X : RiggingBeams())
			{
				Beams.Places.Add(FTransform(FVector(X, 0.0, VenueLayout::HallMiddle)));
			}

			FPiece Purlins{.Name = StageAssets::PurlinMesh, .Mesh = StageAssets::PurlinMesh};
			FPiece Deck{.Name = StageAssets::RoofDeckMesh, .Mesh = StageAssets::RoofDeckMesh};
			FPiece Vents{.Name = StageAssets::RoofVentMesh, .Mesh = StageAssets::RoofVentMesh};

			for (int32 Column = -PostsPerSide; Column <= PostsPerSide; ++Column)
			{
				Purlins.Places.Add(FTransform(FVector(Column * PanelWidth, 0.0, VenueLayout::HallMiddle)));
			}

			for (int32 Bay = 0; Bay < DeckBays; ++Bay)
			{
				const double Z = VenueLayout::UpstageEnd + (Bay + 0.5) * DeckBayDepth;

				for (int32 Column = -PostsPerSide; Column < PostsPerSide; ++Column)
				{
					FPiece& Sheet = Bay > 0 && Holds(VentColumns, Column) ? Vents : Deck;
					Sheet.Places.Add(FTransform(FVector((Column + 0.5) * PanelWidth, 0.0, Z)));
				}

				// The strips from the last purlins to the outer walls.
				for (const double Side : {-1.0, 1.0})
				{
					const double Inner = PostsPerSide * PanelWidth;
					Deck.Places.Add(FTransform(FQuat::Identity, FVector(Side * (Inner + OuterWall) / 2.0, 0.0, Z), FVector((OuterWall - Inner) / PanelWidth, 1.0, 1.0)));
				}
			}

			// The hall is as long as it is wide, so one sheet of wall closes each of its four sides.
			FPiece Walls{.Name = StageAssets::OuterWallMesh, .Mesh = StageAssets::OuterWallMesh};
			FPiece Posts{.Name = StageAssets::GablePostMesh, .Mesh = StageAssets::GablePostMesh};

			for (const double Turn : {0.0, 90.0, 180.0, -90.0})
			{
				Walls.Places.Add(FTransform(PlanTurn(FVector::YAxisVector, Turn), FVector(0.0, 0.0, VenueLayout::HallMiddle)));
			}

			for (int32 Post = -5; Post <= 5; ++Post)
			{
				Posts.Places.Add(FTransform(FVector(Post * GablePostSpacing, 0.0, VenueLayout::UpstageEnd)));
				Posts.Places.Add(FTransform(PlanTurn(FVector::YAxisVector, 180.0), FVector(Post * GablePostSpacing, 0.0, VenueLayout::HallEnd)));
			}

			Pieces.Append({MoveTemp(Trusses), MoveTemp(Beams), MoveTemp(TrussBraces), MoveTemp(ChordBraces), MoveTemp(Purlins), MoveTemp(Deck), MoveTemp(Vents), MoveTemp(Columns), MoveTemp(Walls), MoveTemp(Posts)});
		}

		/**
		 * What the roof's steel carries besides the show: the catwalks with the house lights under them, the ducts and
		 * the sprinklers.
		 */
		void AddServices(TArray<FPiece>& Pieces)
		{
			AddCatwalks(Pieces);
			FPiece Lamps{.Name = StageAssets::HouseLightMesh, .Mesh = StageAssets::HouseLightMesh};

			for (const FVector& Light : HouseLights())
			{
				Lamps.Places.Add(FTransform(Light));
			}

			FPiece Lenses{.Name = StageAssets::HouseLightLensMesh, .Mesh = StageAssets::HouseLightLensMesh, .bBouncesLight = false, .bIsWorkingLight = true};

			for (const FVector& Light : WorkingLights())
			{
				Lenses.Places.Add(FTransform(Light));
			}

			Pieces.Add(MoveTemp(Lenses));
			Pieces.Add({.Name = StageAssets::BalconyLightLensMesh, .Mesh = StageAssets::BalconyLightLensMesh, .Places = TArray<FTransform>(BalconyLights()), .bBouncesLight = false, .bIsWorkingLight = true});
			Pieces.Append({MoveTemp(Lamps), FPiece{.Name = StageAssets::BalconyLightMesh, .Mesh = StageAssets::BalconyLightMesh, .Places = TArray<FTransform>(BalconyLights())}});

			// Bare zinc over the stands, painted black over the stage and the floor, where nothing may draw the eye.
			for (const bool bIsBlack : {false, true})
			{
				constexpr int32 Lengths = 31;
				constexpr double Start = -18.0;
				FPiece Ducts{.Name = StageAssets::DuctMesh(bIsBlack), .Mesh = StageAssets::DuctMesh(bIsBlack)};
				FPiece Nozzles{.Name = StageAssets::DuctNozzleMesh(bIsBlack), .Mesh = StageAssets::DuctNozzleMesh(bIsBlack)};

				for (const double Side : {-1.0, 1.0})
				{
					const double X = Side * (bIsBlack ? 11.2 : 29.2);

					for (int32 Length = 0; Length < Lengths; ++Length)
					{
						const FVector Middle(X, DuctHeight, Start + (Length + 0.5) * DuctPiece);
						Ducts.Places.Add(FTransform(Middle));

						if (Length % 2 == 1)
						{
							// The outer ducts blow toward the stands, the inner ones toward the middle of the floor.
							const bool bIsTurned = (Side > 0.0) != bIsBlack;
							Nozzles.Places.Add(FTransform(PlanTurn(FVector::YAxisVector, bIsTurned ? 180.0 : 0.0), Middle));
						}
					}
				}

				Pieces.Append({MoveTemp(Ducts), MoveTemp(Nozzles)});
			}

			FPiece Branches{.Name = StageAssets::SprinklerBranchMesh, .Mesh = StageAssets::SprinklerBranchMesh};

			for (int32 Column = -PostsPerSide; Column < PostsPerSide; ++Column)
			{
				// Beside its purlin, clear of the posts under it.
				Branches.Places.Add(FTransform(FVector(Column * PanelWidth + 0.6, 0.0, VenueLayout::HallMiddle)));
			}

			Pieces.Add(MoveTemp(Branches));
		}

		/**
		 * What the show hangs from the rigging grid by, and the drapes with their tracks.
		 */
		void AddSuspension(TArray<FPiece>& Pieces)
		{
			FPiece Clamps{.Name = StageAssets::BeamClampMesh, .Mesh = StageAssets::BeamClampMesh};
			FPiece Baskets{.Name = StageAssets::ChordBasketMesh, .Mesh = StageAssets::ChordBasketMesh};
			FPiece Wires{.Name = TEXT("HallWires"), .Mesh = StageAssets::CableMesh};
			const VenueLayout::FTrussSection Section = VenueLayout::TrussSection(VenueLayout::ETrussSection::Standard);

			for (const FVector& Sling : RoofTrussSlings())
			{
				Clamps.Places.Add(FTransform(Sling));

				for (const double Side : {-0.5, 0.5})
				{
					const FVector Chord(Sling.X, VenueLayout::RoofHeight + Section.Height / 2.0, Sling.Z + Side * Section.Depth);
					Wires.Places.Add(Wire(EyeUnder(Sling), Chord + FVector(0.0, Section.ChordRadius, 0.0), SlingRadius));
					Baskets.Places.Add(FTransform(Chord));
				}
			}

			for (const FVector& Rod : CarrierRods())
			{
				const FVector OnBeam(Rod.X, VenueLayout::RoofHeight + CarrierTop, Rod.Z);
				Clamps.Places.Add(FTransform(Rod));
				Wires.Places.Add(Wire(EyeUnder(Rod), OnBeam + FVector(0.0, ClampEye, 0.0), RodRadius));
				Clamps.Places.Add(FTransform(PlanTurn(FVector::YAxisVector, 90.0) * PlanTurn(FVector::ZAxisVector, 180.0), OnBeam, FVector(CarrierClampWidening, 1.0, 1.0)));
			}

			for (const FVector& Hung : SpineWires())
			{
				Clamps.Places.Add(FTransform(Hung));
				Wires.Places.Add(Wire(EyeUnder(Hung), FVector(Hung.X, SpineTop, Hung.Z), WireRadius));
			}

			for (const FVector& Hung : PixelLines::Wires())
			{
				Clamps.Places.Add(FTransform(Hung));
				Wires.Places.Add(Wire(EyeUnder(Hung), FVector(Hung.X, PixelLines::Height + PixelLines::BattenTop, Hung.Z), WireRadius));
			}

			for (const FVector& Lead : PixelLines::Feeds())
			{
				Wires.Places.Add(Wire(Lead, FVector(Lead.X, PixelLines::Height + PixelLines::BattenTop, Lead.Z), WireRadius));
			}

			FPiece Tracks{.Name = StageAssets::DrapeTrackMesh, .Mesh = StageAssets::DrapeTrackMesh};
			TArray<FPiece> Cloth;

			for (int32 Variant = 0; Variant < DrapeVariants; ++Variant)
			{
				Cloth.Add({.Name = StageAssets::DrapeMesh(Variant), .Mesh = StageAssets::DrapeMesh(Variant)});
			}

			/**
			 * Hangs a run of drape: its panels side by side about a middle, each as wide as fills the run, from the
			 * track down to a foot.
			 */
			const auto Hang = [&Tracks, &Cloth](const FVector& Middle, const double Width, const double Turn, const double Foot) {
				const int32 Panels = FMath::RoundToInt32(Width / DrapePanelWidth);
				const FQuat Rotation = PlanTurn(FVector::YAxisVector, Turn);
				const double Stretch = Width / (Panels * DrapePanelWidth);

				for (int32 Panel = 0; Panel < Panels; ++Panel)
				{
					const FVector Along = Rotation.RotateVector(FVector((Panel + 0.5) * Width / Panels - Width / 2.0, 0.0, 0.0));
					Cloth[(Panel * 2 + Panel / 3) % DrapeVariants].Places.Add(FTransform(Rotation, Middle + Along + FVector(0.0, Foot, 0.0), FVector(Stretch, (DrapeTop - Foot) / DrapeTop, 1.0)));
					Tracks.Places.Add(FTransform(Rotation, Middle + Along + FVector(0.0, DrapeTop, 0.0), FVector(Stretch, 1.0, 1.0)));
				}
			};

			/**
			 * Hangs a track from the rigging beam over a point of it.
			 */
			const auto Suspend = [&Clamps, &Wires](const double X, const double Z) {
				const FVector Hung(X, GridUnderside, Z);
				Clamps.Places.Add(FTransform(Hung));
				Wires.Places.Add(Wire(EyeUnder(Hung), FVector(X, DrapeTop, Z), WireRadius));
			};

			Hang(FVector(0.0, 0.0, UpstageDrapeZ), 2.0 * SideDrape, 0.0, 0.02);

			for (const double X : RiggingBeams())
			{
				Suspend(X, UpstageDrapeZ);
			}

			for (const double Side : {-1.0, 1.0})
			{
				// The drape falls past the platform's end to the floor.
				Hang(FVector(Side * SideDrape, 0.0, (UpstageDrapeZ + SideDrapeEnd) / 2.0), SideDrapeEnd - UpstageDrapeZ, -90.0 * Side, 0.02);

				for (const double Z : SideDrapeDepths)
				{
					Suspend(Side * SideDrape, Z);
				}
			}

			Pieces.Append({MoveTemp(Clamps), MoveTemp(Baskets), MoveTemp(Wires), MoveTemp(Tracks)});
			Pieces.Append(MoveTemp(Cloth));
		}

		/**
		 * The stands' bays with what stands in them and behind them, gathered bay by bay.
		 */
		struct FStandPieces
		{
			/**
			 * The balconies' bays.
			 */
			FPiece Balconies{.Name = StageAssets::BalconyBayMesh, .Mesh = StageAssets::BalconyBayMesh};

			/**
			 * The bays a portal opens in.
			 */
			FPiece Portals{.Name = StageAssets::PortalBayMesh, .Mesh = StageAssets::PortalBayMesh};

			/**
			 * The walls behind the balconies.
			 */
			FPiece Walls{.Name = StageAssets::BalconyWallMesh, .Mesh = StageAssets::BalconyWallMesh};

			/**
			 * The walls behind a run's highest balcony, up to what lies over it.
			 */
			FPiece TallWalls{.Name = StageAssets::BalconyTallWallMesh, .Mesh = StageAssets::BalconyTallWallMesh};

			/**
			 * The upper tier's bays.
			 */
			FPiece Tiers{.Name = StageAssets::UpperTierBayMesh, .Mesh = StageAssets::UpperTierBayMesh};

			/**
			 * The upper tier's bays a vomitory opens in.
			 */
			FPiece Vomitories{.Name = StageAssets::VomitoryBayMesh, .Mesh = StageAssets::VomitoryBayMesh};

			/**
			 * The walls under the stands.
			 */
			FPiece FloorWalls{.Name = StageAssets::FloorWallBayMesh, .Mesh = StageAssets::FloorWallBayMesh};

			/**
			 * The walls under the stands with an exit from the level floor.
			 */
			FPiece ExitWalls{.Name = StageAssets::FloorExitBayMesh, .Mesh = StageAssets::FloorExitBayMesh};

			/**
			 * The walls under the stands with an exit from the raked floor.
			 */
			FPiece RaisedExitWalls{.Name = StageAssets::RaisedExitBayMesh, .Mesh = StageAssets::RaisedExitBayMesh};

			/**
			 * The whole rows of seats.
			 */
			FPiece Seats{.Name = StageAssets::SeatRowMesh, .Mesh = StageAssets::SeatRowMesh, .bBouncesLight = false};

			/**
			 * The rows beside an opening.
			 */
			FPiece ShortSeats{.Name = StageAssets::ShortSeatRowMesh, .Mesh = StageAssets::ShortSeatRowMesh, .bBouncesLight = false};

			/**
			 * The exits' doors.
			 */
			FPiece ExitDoors{.Name = StageAssets::ExitDoorMesh, .Mesh = StageAssets::ExitDoorMesh};

			/**
			 * The portals' doors.
			 */
			FPiece PortalDoors{.Name = StageAssets::PortalDoorMesh, .Mesh = StageAssets::PortalDoorMesh};

			/**
			 * The closed doors behind the balconies.
			 */
			FPiece Doors{.Name = StageAssets::BalconyDoorMesh, .Mesh = StageAssets::BalconyDoorMesh};

			/**
			 * The walls round an open door.
			 */
			FPiece DoorwayWalls{.Name = StageAssets::DoorwayWallMesh, .Mesh = StageAssets::DoorwayWallMesh};

			/**
			 * The walls round an open door behind a run's highest balcony.
			 */
			FPiece TallDoorwayWalls{.Name = StageAssets::TallDoorwayWallMesh, .Mesh = StageAssets::TallDoorwayWallMesh};

			/**
			 * Seats a bay row by row: whole rows, and two short ones where a vomitory takes a row's middle.
			 */
			void Seat(const FTransform& Bay, const FStand& Stand, const int32 FirstParted, const int32 EndParted)
			{
				// A short row fills what is left between an opening's wall and the aisle.
				constexpr double ShortRowOffset = 2.4;

				for (int32 Row = 0; Row < Stand.Rows; ++Row)
				{
					const FVector Foot(FStand::Front(Row) + RowDepth, Stand.Floor(Row), 0.0);

					if (Row < FirstParted || Row >= EndParted)
					{
						Seats.Places.Add(FTransform(Foot) * Bay);
						continue;
					}

					for (const double Side : {-1.0, 1.0})
					{
						ShortSeats.Places.Add(FTransform(Foot + FVector(0.0, 0.0, Side * ShortRowOffset)) * Bay);
					}
				}
			}

			/**
			 * Adds a bay of a side run's balcony with its seats, the wall behind it and its door, open or closed.
			 */
			void AddSideBalcony(const ERun Run, const int32 Level, const int32 Bay)
			{
				const FTransform Frame = BayFrame(Run, LevelHeight(Level), Bay);
				const FVector Threshold = Doorway(Frame).GetTranslation();
				const bool bIsDoorOpen = OpenDoors().ContainsByPredicate([&Threshold](const FTransform& Door) {
					return Door.GetTranslation().Equals(Threshold, 0.01);
				});
				Balconies.Places.Add(Frame);
				Seat(Frame, Balcony, 0, 0);

				if (bIsDoorOpen)
				{
					(Level == 0 ? DoorwayWalls : TallDoorwayWalls).Places.Add(Frame);

					return;
				}

				(Level == 0 ? Walls : TallWalls).Places.Add(Frame);

				if (Holds(DoorBays, Bay))
				{
					Doors.Places.Add(Doorway(Frame));
				}
			}

			/**
			 * Adds a bay of a side run's upper tier with its seats, and the wall under the run with its exit.
			 */
			void AddSideTier(const ERun Run, const int32 Bay)
			{
				const FTransform Tier = BayFrame(Run, LevelHeight(SideBalconies), Bay);
				const bool bHasVomitory = Holds(DoorBays, Bay);
				(bHasVomitory ? Vomitories : Tiers).Places.Add(Tier);
				Seat(Tier, UpperTier, bHasVomitory ? VomitoryFirstRow : 0, bHasVomitory ? VomitoryEndRow : 0);

				const FTransform Ground = BayFrame(Run, 0.0, Bay);

				if (Bay >= SideExitBays)
				{
					FloorWalls.Places.Add(Ground);

					return;
				}

				(SideThreshold(Bay) > 0.0 ? RaisedExitWalls : ExitWalls).Places.Add(Ground);
				ExitDoors.Places.Add(FTransform(FVector(FloorWall - StandFront, SideThreshold(Bay), 0.0)) * Ground);
			}

			/**
			 * Adds a bay of the back run's balcony with its seats, the wall behind it, its door and its portal.
			 */
			void AddBackBalcony(const int32 Level, const int32 Bay)
			{
				const FTransform Frame = BayFrame(ERun::Back, LevelHeight(Level), Bay);
				const bool bHasPortal = Level == 0 && Holds(PortalBays, Bay);
				(bHasPortal ? Portals : Balconies).Places.Add(Frame);
				(Level + 1 == VenueLayout::BalconyCount ? TallWalls : Walls).Places.Add(Frame);

				// The portal's lid lies in the place of the first two rows.
				for (int32 Row = bHasPortal ? 2 : 0; Row < Balcony.Rows; ++Row)
				{
					Seats.Places.Add(FTransform(FVector(FStand::Front(Row) + RowDepth, Balcony.Floor(Row), 0.0)) * Frame);
				}

				if (Holds(BackDoorBays, Bay))
				{
					Doors.Places.Add(Doorway(Frame));
				}

				if (bHasPortal)
				{
					const double Rake = (VenueLayout::BackWall - VenueLayout::RakeStart) * VenueLayout::RakeSlope;
					PortalDoors.Places.Add(FTransform(FVector(Balcony.Back() - 0.6, Rake - LevelHeight(0), 0.0)) * Frame);
				}
			}
		};

		/**
		 * The stands: their bays, the walls behind and under them, their seats and what closes their ends.
		 */
		void AddStands(TArray<FPiece>& Pieces)
		{
			FStandPieces Stands;

			for (const ERun Run : {ERun::Right, ERun::Left})
			{
				for (int32 Bay = 0; Bay < StandBays; ++Bay)
				{
					for (int32 Level = 0; Level < SideBalconies; ++Level)
					{
						Stands.AddSideBalcony(Run, Level, Bay);
					}

					Stands.AddSideTier(Run, Bay);
				}
			}

			for (int32 Bay = 0; Bay < StandBays; ++Bay)
			{
				for (int32 Level = 0; Level < VenueLayout::BalconyCount; ++Level)
				{
					Stands.AddBackBalcony(Level, Bay);
				}
			}

			FPiece Cores{.Name = StageAssets::CornerCoreMesh, .Mesh = StageAssets::CornerCoreMesh};
			Cores.Places.Add(FTransform::Identity);
			Cores.Places.Add(FTransform(PlanTurn(FVector::YAxisVector, 180.0), FVector(0.0, 0.0, BackStandFront + VenueLayout::HallEnd)));

			Pieces.Append({MoveTemp(Stands.DoorwayWalls), MoveTemp(Stands.TallDoorwayWalls), FPiece{.Name = StageAssets::ConcourseMesh, .Mesh = StageAssets::ConcourseMesh, .Places = TArray<FTransform>(OpenDoors())},
				FPiece{.Name = StageAssets::ConcoursePanelMesh, .Mesh = StageAssets::ConcoursePanelMesh, .Places = TArray<FTransform>(OpenDoors()), .bBouncesLight = false},
				FPiece{.Name = StageAssets::ControlRoomMesh, .Mesh = StageAssets::ControlRoomMesh, .Places = {ControlRoom()}},
				FPiece{.Name = StageAssets::ControlRoomGlassMesh, .Mesh = StageAssets::ControlRoomGlassMesh, .Places = {ControlRoom()}, .bBouncesLight = false, .bIsGlass = true}});

			FPiece BalconyLenses{.Name = StageAssets::BalconyStepLightsMesh, .Mesh = StageAssets::BalconyStepLightsMesh, .Places = Stands.Balconies.Places};
			BalconyLenses.Places.Append(Stands.Portals.Places);
			FPiece TierLenses{.Name = StageAssets::TierStepLightsMesh, .Mesh = StageAssets::TierStepLightsMesh, .Places = Stands.Tiers.Places};
			TierLenses.Places.Append(Stands.Vomitories.Places);

			Pieces.Append({MoveTemp(BalconyLenses), MoveTemp(TierLenses), MoveTemp(Stands.Balconies), MoveTemp(Stands.Portals), MoveTemp(Stands.Walls), MoveTemp(Stands.TallWalls), MoveTemp(Stands.Tiers), MoveTemp(Stands.Vomitories),
				MoveTemp(Stands.FloorWalls), MoveTemp(Stands.ExitWalls), MoveTemp(Stands.RaisedExitWalls), MoveTemp(Stands.Seats), MoveTemp(Stands.ShortSeats), MoveTemp(Stands.ExitDoors), MoveTemp(Stands.PortalDoors), MoveTemp(Stands.Doors), MoveTemp(Cores),
				FPiece{.Name = StageAssets::StairTowerMesh(-1), .Mesh = StageAssets::StairTowerMesh(-1), .Places = {FTransform::Identity}},
				FPiece{.Name = StageAssets::StairTowerMesh(1), .Mesh = StageAssets::StairTowerMesh(1), .Places = {FTransform::Identity}}});
		}

		/**
		 * The exit signs' housings, and the wires of the two that hang before the drapes.
		 */
		void AddSigns(TArray<FPiece>& Pieces)
		{
			Pieces.Add({.Name = StageAssets::ExitSignHousingMesh, .Mesh = StageAssets::ExitSignHousingMesh, .Places = TArray<FTransform>(ExitSigns())});
			FPiece Wires{.Name = TEXT("ExitSignWires"), .Mesh = StageAssets::CableMesh};

			for (const FTransform& Sign : ExitSigns())
			{
				if (Sign.GetTranslation().Z > SideDrapeEnd)
				{
					continue;
				}

				for (const double End : {-0.4, 0.4})
				{
					const FVector Corner = Sign.TransformPosition(FVector(End * VenueLayout::ExitSignWidth, VenueLayout::ExitSignTall / 2.0, -ExitSignDepth / 2.0));
					Wires.Places.Add(Wire(FVector(Corner.X, DrapeTop, Corner.Z), Corner, 0.6 * WireRadius));
				}
			}

			Pieces.Add(MoveTemp(Wires));
		}
	}

	double SideThreshold(const int32 Bay)
	{
		const double Middle = StandStart + (Bay + 0.5) * StandBayWidth;

		return FMath::Max(0.0, Middle - VenueLayout::RakeStart) * VenueLayout::RakeSlope;
	}

	TConstArrayView<double> MainTrusses()
	{
		static const TArray<double> Built = [] {
			TArray<double> Zs;

			for (int32 Truss = 0; Truss < MainTrussCount; ++Truss)
			{
				Zs.Add(FirstMainTrussZ + MainTrussSpacing * Truss);
			}

			return Zs;
		}();

		return Built;
	}

	TConstArrayView<double> RiggingBeams()
	{
		static const TArray<double> Built = [] {
			TArray<double> Xs;

			for (int32 Beam = -RiggingBeamsPerSide; Beam <= RiggingBeamsPerSide; ++Beam)
			{
				Xs.Add(Beam * PanelWidth);
			}

			return Xs;
		}();

		return Built;
	}

	TConstArrayView<FVector> RoofTrussSlings()
	{
		static const TArray<FVector> Built = [] {
			TArray<FVector> Points;

			for (int32 Row = 0; Row < VenueLayout::RoofTrussCount; ++Row)
			{
				for (int32 Beam = -RiggingBeamsPerSide; Beam <= RiggingBeamsPerSide; Beam += 2)
				{
					Points.Add(FVector(Beam * PanelWidth, GridUnderside, VenueLayout::FirstRoofTrussZ + VenueLayout::RoofTrussSpacing * Row));
				}
			}

			return Points;
		}();

		return Built;
	}

	TConstArrayView<FVector> CarrierRods()
	{
		static const TArray<FVector> Built = [] {
			TArray<FVector> Points;

			for (const double Z : VenueLayout::Carriers())
			{
				for (int32 Beam = 1 - RiggingBeamsPerSide; Beam < RiggingBeamsPerSide; Beam += 2)
				{
					Points.Add(FVector(Beam * PanelWidth, GridUnderside, Z));
				}
			}

			return Points;
		}();

		return Built;
	}

	TConstArrayView<FVector> SpineWires()
	{
		static const TArray<FVector> Built = [] {
			TArray<FVector> Points;

			for (const double X : VenueLayout::Spines())
			{
				for (const double Z : SpineWireDepths)
				{
					Points.Add(FVector(X, GridUnderside, Z));
				}
			}

			return Points;
		}();

		return Built;
	}

	TConstArrayView<FCatwalk> Catwalks()
	{
		static const TArray<FCatwalk> Built = [] {
			TArray<FCatwalk> Ways;

			for (const double X : WaysAlong)
			{
				Ways.Add({.Start = FVector(X, CatwalkHeight, WayStart), .End = FVector(X, CatwalkHeight, WayEnd)});
			}

			// Each way across is three, from the channel of one way along the hall to the channel of the next.
			constexpr double ToChannel = CatwalkWidth / 2.0 + 0.034;

			for (const double Z : WaysAcross)
			{
				for (int32 Span = 0; Span + 1 < static_cast<int32>(UE_ARRAY_COUNT(WaysAlong)); ++Span)
				{
					Ways.Add({.Start = FVector(WaysAlong[Span] + ToChannel, CatwalkHeight, Z), .End = FVector(WaysAlong[Span + 1] - ToChannel, CatwalkHeight, Z)});
				}
			}

			return Ways;
		}();

		return Built;
	}

	TConstArrayView<FVector> HouseLights()
	{
		static const TArray<FVector> Built = [] {
			// The glass hangs under the catwalk's tray.
			constexpr double Under = 0.78;
			TArray<FVector> Places;

			for (const FCatwalk& Way : LampRuns())
			{
				const FVector Along = (Way.End - Way.Start).GetSafeNormal();
				const int32 Pieces = FMath::RoundToInt32(FVector::Distance(Way.Start, Way.End) / CatwalkPiece);

				for (int32 Piece = 0; Piece < Pieces; ++Piece)
				{
					Places.Add(Way.Start + (Piece + 0.5) * CatwalkPiece * Along - FVector(0.0, Under, 0.0));
				}
			}

			return Places;
		}();

		return Built;
	}

	TConstArrayView<FVector> WorkingLights()
	{
		static const TArray<FVector> Built = [] {
			constexpr int32 Every = 3;
			TArray<FVector> Places;
			int32 First = 0;

			for (const FCatwalk& Way : LampRuns())
			{
				const int32 Pieces = FMath::RoundToInt32(FVector::Distance(Way.Start, Way.End) / CatwalkPiece);

				for (int32 Piece = 0; Piece < Pieces; ++Piece)
				{
					if ((Piece - Pieces / 2) % Every == 0)
					{
						Places.Add(HouseLights()[First + Piece]);
					}
				}

				First += Pieces;
			}

			return Places;
		}();

		return Built;
	}

	TConstArrayView<FTransform> BalconyLights()
	{
		static const TArray<FTransform> Built = [] {
			// Over the way at the balcony's back and over its first rows, against what lies over them.
			const FVector OverWay(4.3, VenueLayout::BalconySpacing + Balcony.Floor(Balcony.Rows - 1) - 0.24, 0.0);
			const FVector OverRows(1.6, VenueLayout::BalconySpacing + Balcony.Floor(1) - 0.24, 0.0);
			TArray<FTransform> Places;

			for (int32 Bay = 0; Bay < StandBays; ++Bay)
			{
				for (int32 Level = 0; Level < SideBalconies; ++Level)
				{
					for (const ERun Run : {ERun::Right, ERun::Left, ERun::Back})
					{
						Places.Add(FTransform(OverWay) * BayFrame(Run, LevelHeight(Level), Bay));
						Places.Add(FTransform(OverRows) * BayFrame(Run, LevelHeight(Level), Bay));
					}
				}
			}

			return Places;
		}();

		return Built;
	}

	TConstArrayView<FTransform> OpenDoors()
	{
		static const TArray<FTransform> Built = [] {
			/**
			 * A door that stands open: its side, its level and its bay from the stage on.
			 */
			struct FOpen
			{
				/**
				 * The side of the hall.
				 */
				ERun Run;

				/**
				 * The balcony, 0 the lower.
				 */
				int32 Level;

				/**
				 * The bay, one of `DoorBays`.
				 */
				int32 Bay;
			};

			constexpr FOpen Open[] = {{ERun::Right, 0, 1}, {ERun::Right, 0, 7}, {ERun::Right, 1, 4}, {ERun::Left, 0, 1}, {ERun::Left, 0, 4}, {ERun::Left, 1, 1}, {ERun::Left, 1, 7}};
			TArray<FTransform> Places;

			for (const FOpen& Door : Open)
			{
				Places.Add(Doorway(BayFrame(Door.Run, LevelHeight(Door.Level), Door.Bay)));
			}

			return Places;
		}();

		return Built;
	}

	FTransform ControlRoom()
	{
		return FTransform(PlanTurn(FVector::YAxisVector, -90.0), FVector(0.0, LevelHeight(VenueLayout::BalconyCount - 1), BackStandFront));
	}

	TConstArrayView<FVector> ControlRoomLights()
	{
		static const TArray<FVector> Built = [] {
			TArray<FVector> Places;

			for (const double Along : {-1.0, 0.0, 1.0})
			{
				Places.Add(ControlRoom().TransformPosition(FVector((ControlRoomFront + Balcony.Back()) / 2.0, ControlRoomTop - 0.12, Along * ControlRoomWidth / 3.0)));
			}

			return Places;
		}();

		return Built;
	}

	double Variety(const FStringView Mesh, const int32 Instance)
	{
		// The golden ratio's steps never bring two neighbours close, and each mesh starts at a place of its own.
		constexpr double Step = 0.61803398875;
		const FRandomStream Stream(static_cast<int32>(FCrc::StrCrc32(*FString(Mesh)) & MAX_int32));

		return FMath::Frac(Stream.GetFraction() + Step * Instance);
	}

	TConstArrayView<FTransform> VomitoryLights()
	{
		static const TArray<FTransform> Built = [] {
			TArray<FTransform> Places;

			for (const ERun Run : {ERun::Right, ERun::Left})
			{
				for (const int32 Bay : DoorBays)
				{
					Places.Add(FTransform(VomitoryLightPlace) * BayFrame(Run, LevelHeight(SideBalconies), Bay));
				}
			}

			return Places;
		}();

		return Built;
	}

	TConstArrayView<FExit> FloorExits()
	{
		static const TArray<FExit> Built = [] {
			TArray<FExit> Exits;

			for (const ERun Run : {ERun::Right, ERun::Left})
			{
				for (int32 Bay = 0; Bay < SideExitBays; ++Bay)
				{
					Exits.Add({.Threshold = BayFrame(Run, 0.0, Bay).TransformPosition(FVector(FloorWall - StandFront, SideThreshold(Bay), 0.0)), .Width = ExitWidth});
				}
			}

			for (const int32 Bay : PortalBays)
			{
				const double Rake = (BackStandFront - VenueLayout::RakeStart) * VenueLayout::RakeSlope;
				Exits.Add({.Threshold = BayFrame(ERun::Back, Rake, Bay).GetTranslation(), .Width = PortalWidth});
			}

			return Exits;
		}();

		return Built;
	}

	TConstArrayView<FTransform> ExitSigns()
	{
		static const TArray<FTransform> Built = [] {
			// A sign's face looks back at the seats, against the stand's outward axis.
			const FQuat Inward = PlanTurn(FVector::YAxisVector, -90.0);
			const double Over = DoorHeight + 0.12 + 0.5 * VenueLayout::ExitSignTall + ExitSignMargin;
			const FVector OverBalconyDoor(Balcony.Back() - ExitSignDepth, Balcony.Floor(Balcony.Rows - 1) + Over, 0.0);
			TArray<FTransform> Signs;

			for (const ERun Run : {ERun::Right, ERun::Left})
			{
				for (int32 Bay = 0; Bay < SideExitBays; ++Bay)
				{
					Signs.Add(FTransform(Inward, FVector(FloorWall - StandFront - ExitSignDepth, SideThreshold(Bay) + Over, 0.0)) * BayFrame(Run, 0.0, Bay));
				}

				for (const int32 Bay : DoorBays)
				{
					for (int32 Level = 0; Level < SideBalconies; ++Level)
					{
						Signs.Add(FTransform(Inward, OverBalconyDoor) * BayFrame(Run, LevelHeight(Level), Bay));
					}

					// Over a vomitory, on the wall that guards the row above its mouth.
					const FVector OverMouth(FStand::Front(VomitoryEndRow) - 0.1 - ExitSignDepth, UpperTier.Floor(VomitoryEndRow) + 0.3, 0.0);
					Signs.Add(FTransform(Inward, OverMouth) * BayFrame(Run, LevelHeight(SideBalconies), Bay));
				}
			}

			for (const int32 Bay : PortalBays)
			{
				// Under the portal's lid, just inside its mouth.
				Signs.Add(FTransform(Inward, FVector(0.35, PortalHead - ExitSignMargin - 0.5 * VenueLayout::ExitSignTall, 0.0)) * BayFrame(ERun::Back, LevelHeight(0), Bay));
			}

			for (const int32 Bay : BackDoorBays)
			{
				for (int32 Level = 0; Level < VenueLayout::BalconyCount; ++Level)
				{
					Signs.Add(FTransform(Inward, OverBalconyDoor) * BayFrame(ERun::Back, LevelHeight(Level), Bay));
				}
			}

			// The ways off beside the stage, before the drapes.
			for (const double Side : {-1.0, 1.0})
			{
				Signs.Add(FTransform(PlanTurn(FVector::YAxisVector, -90.0 * Side), FVector(Side * (SideDrape - 0.25), 4.2, -4.0)));
			}

			return Signs;
		}();

		return Built;
	}

	TConstArrayView<FPiece> Pieces()
	{
		static const TArray<FPiece> Built = [] {
			TArray<FPiece> All;
			AddShell(All);
			AddServices(All);
			AddSuspension(All);
			AddStands(All);
			AddSigns(All);

			return All;
		}();

		return Built;
	}
}

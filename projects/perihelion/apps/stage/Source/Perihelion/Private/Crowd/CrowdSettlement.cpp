#include "CrowdSettlement.h"

#if WITH_EDITOR

#include "Algo/Count.h"

#include "Crowd/CrowdContacts.h"
#include "Crowd/CrowdLayout.h"
#include "Crowd/CrowdMotion.h"
#include "Crowd/CrowdStanding.h"
#include "Crowd/CrowdSweeps.h"
#include "FrontOfHouse.h"
#include "PerihelionCrowd.h"
#include "PropsLayout.h"
#include "StageSpace.h"
#include "Views.h"

namespace Perihelion::CrowdSettlement
{
	namespace
	{
		using CrowdLayout::FPerson;
		using CrowdSweeps::FOverlap;
		using CrowdSweeps::FSweep;

		/**
		 * How deep two sweeps may lie in each other, centimetres: a sweep bulges over every hollow of the body in it,
		 * so this much of two is never the bodies.
		 */
		constexpr float Allowed = 0.5f;

		/**
		 * How much deeper than that two may still lie once everyone stands: two who press each other to and fro come to
		 * rest a hair past it.
		 */
		constexpr float Slack = 0.4f;

		/**
		 * How far from someone a neighbour who could meet them stands, centimetres.
		 */
		constexpr double Reach = 175.0;

		/**
		 * How much air is left before what does not give way, centimetres.
		 */
		constexpr float SolidRoom = 1.5f;

		/**
		 * The farthest a person is moved in one round, centimetres.
		 */
		constexpr float Step = 3.0f;

		/**
		 * The farthest anybody steps from where the layout laid them, centimetres; who looks for a gap may go farther.
		 */
		constexpr float Leash = 60.0f;

		/**
		 * How often the whole floor is gone over at most: some 600 times settle it, and the last ones are quick, since
		 * only who is still pressed is looked at.
		 */
		constexpr int32 MostRounds = 2000;

		/**
		 * How often people whose neighbours leave them no room try another track, in rounds.
		 */
		constexpr int32 RoundsPerChange = 12;

		/**
		 * How often people who are still pressed look for a gap farther off, in rounds.
		 */
		constexpr int32 RoundsPerSearch = 20;

		/**
		 * How many may still be pressed for that: while the whole floor is still giving way, a gap does not last.
		 */
		constexpr int32 MostSearching = 150;

		/**
		 * How far from where the layout laid them they look, centimetres: still beside the friends they came with.
		 */
		constexpr float SearchReach = 170.0f;

		/**
		 * How near someone of the same body may stand, centimetres: nobody stands beside their double.
		 */
		constexpr float DoubleReach = 95.0f;

		/**
		 * How near someone on the same track may stand, centimetres: nobody who could be touched moves in step.
		 */
		constexpr float InStepReach = 95.0f;

		/**
		 * How much air the lens of a View among people keeps, centimetres to every side.
		 */
		constexpr float LensRoom = 45.0f;

		/**
		 * How far behind the rail someone stands who still steps up to it, metres.
		 */
		constexpr double RailStep = 0.35;

		/**
		 * How much of the rail lies between two who hold it, metres.
		 */
		constexpr double RailShare = 1.05;

		/**
		 * Something that stands on the floor and does not give way.
		 */
		struct FObstacle
		{
			/**
			 * Where it stands, centimetres of Unreal's world.
			 */
			FVector2f At = FVector2f::ZeroVector;

			/**
			 * How far it reaches round that.
			 */
			FSweep Sweep;

			/**
			 * Whether it is a section of the barrier before the stage, whose rail some hold.
			 */
			bool bHasRail = false;
		};

		/**
		 * One of the audience as they are settled.
		 */
		struct FSettler
		{
			/**
			 * Where the layout laid them, centimetres of Unreal's world.
			 */
			FVector2f Home = FVector2f::ZeroVector;

			/**
			 * Where they stand now.
			 */
			FVector2f At = FVector2f::ZeroVector;

			/**
			 * The track they play on.
			 */
			int32 Track = 0;

			/**
			 * Whether they hold the barrier's rail, and so move along it alone.
			 */
			bool bHoldsRail = false;

			/**
			 * The room their motion takes.
			 */
			FSweep Sweep;

			/**
			 * The round in which they last moved, or took another track.
			 */
			int32 MovedIn = 0;

			/**
			 * The people near enough to meet.
			 */
			TArray<int32> Beside;

			/**
			 * The obstacles near enough.
			 */
			TArray<int32> Obstacles;
		};

		/**
		 * A place on the floor in Unreal's world.
		 */
		FVector2f OnFloor(const FVector& Plan)
		{
			const FVector At = StageSpace::Position(Plan);

			return FVector2f(static_cast<float>(At.X), static_cast<float>(At.Y));
		}

		/**
		 * A box of the stage plan, placed, as an obstacle.
		 */
		FObstacle Block(const FBox& Box, const FTransform& Placement)
		{
			FObstacle Obstacle;
			Obstacle.At = OnFloor(Placement.TransformPosition(Box.GetCenter() * FVector(1.0, 0.0, 1.0)));

			for (int32 Corner = 0; Corner < 4; ++Corner)
			{
				const FVector Plan(Corner % 2 == 0 ? Box.Min.X : Box.Max.X, 0.0, Corner < 2 ? Box.Min.Z : Box.Max.Z);
				const FVector2f Off = OnFloor(Placement.TransformPosition(Plan)) - Obstacle.At;

				for (int32 Layer = 0; Layer < CrowdSweeps::LayerCount; ++Layer)
				{
					const double Foot = Layer * CrowdSweeps::LayerHeight / StageSpace::CentimetresPerMetre;

					if (Foot >= Box.Max.Y || Foot + CrowdSweeps::LayerHeight / StageSpace::CentimetresPerMetre <= Box.Min.Y)
					{
						continue;
					}

					for (int32 Index = 0; Index < CrowdSweeps::WayCount; ++Index)
					{
						float& Out = Obstacle.Sweep.Out[Layer * CrowdSweeps::WayCount + Index];
						Out = FMath::Max(Out, FVector2f::DotProduct(Off, CrowdSweeps::Way(Index)));
					}
				}
			}

			return Obstacle;
		}

		/**
		 * What the audience keeps out of: the barriers before the stage and round the front-of-house position, and the
		 * air round the lenses of the Views that stand among them.
		 */
		TArray<FObstacle> ObstaclesOf()
		{
			// A section of barrier (`FrontOfStageMeshes::Barricade`): its rail and panel, and its braced foot behind.
			const FBox Section(FVector(-0.59, 0.0, -0.7), FVector(0.59, 1.155, 0.046));
			TArray<FObstacle> Obstacles;

			for (const FVector& Place : PropsLayout::Barricades())
			{
				Obstacles.Add_GetRef(Block(Section, FTransform(Place))).bHasRail = true;
			}

			for (const FTransform& Place : FrontOfHouse::Barriers())
			{
				Obstacles.Add(Block(Section, Place));
			}

			for (const TPair<EPerihelionView, int32> Lens : {TPair<EPerihelionView, int32>(EPerihelionView::InCrowd, 0), TPair<EPerihelionView, int32>(EPerihelionView::Floor, 0), TPair<EPerihelionView, int32>(EPerihelionView::Floor, 4)})
			{
				const FVector Eye = Views::At(Lens.Key, Lens.Value, 0.0, 1.0, 0.0, 0.0).Position;
				FObstacle& Air = Obstacles.AddDefaulted_GetRef();
				Air.At = OnFloor(Eye);

				for (int32 Layer = 0; Layer < CrowdSweeps::LayerCount; ++Layer)
				{
					if (FMath::Abs((Layer + 0.5) * CrowdSweeps::LayerHeight - Eye.Y * StageSpace::CentimetresPerMetre) < LensRoom)
					{
						for (int32 Index = 0; Index < CrowdSweeps::WayCount; ++Index)
						{
							Air.Sweep.Out[Layer * CrowdSweeps::WayCount + Index] = LensRoom;
						}
					}
				}
			}

			return Obstacles;
		}

		/**
		 * The floor being settled.
		 */
		class FFloor
		{
		public:
			/**
			 * Lays the audience out as the layout has it.
			 */
			explicit FFloor(const UPerihelionCrowd& InCrowd) : Crowd(InCrowd), Bodies(InCrowd), Sweeps(InCrowd, Bodies), Obstacles(ObstaclesOf()), Standing(FStandingCrowd::Laid(InCrowd))
			{
				Settlers.SetNum(static_cast<int32>(Algo::CountIf(Standing.People, [](const FPerson& Person) {
					return !Person.bIsWorking;
				})));

				for (int32 Index = 0; Index < Settlers.Num(); ++Index)
				{
					FSettler& Settler = Settlers[Index];
					Settler.Home = Settler.At = OnFloor(Standing.People[Index].Position);
					Settler.Track = Standing.Tracks[Index];
				}

				TakeTheRail();

				for (int32 Index = 0; Index < Settlers.Num(); ++Index)
				{
					Settlers[Index].Sweep = SweepOn(Index, Settlers[Index].Track);
				}
			}

			/**
			 * Settles them.
			 */
			FSettled Settle()
			{
				for (Round = 0; Round < MostRounds; ++Round)
				{
					if (Round % 8 == 0)
					{
						FindNeighbours();
					}

					if (Round % RoundsPerChange == RoundsPerChange - 1)
					{
						for (int32 Index = 0; Index < Settlers.Num(); ++Index)
						{
							ChangeTrack(Index);
						}
					}

					if (Round % RoundsPerSearch == RoundsPerSearch - 1 && StillPressed < MostSearching)
					{
						for (int32 Index = 0; Index < Settlers.Num(); ++Index)
						{
							FindGap(Index);
						}

						FindNeighbours();
					}

					StillPressed = GiveWay();

					if (StillPressed == 0 && IsSettled())
					{
						break;
					}
				}

				return Outcome();
			}

		private:
			/**
			 * Gives the rail to some of the first row, an arm's length and more between two of them: they step up to
			 * it, face the stage and are as tall as their hands on it ask.
			 */
			void TakeTheRail()
			{
				const double RailZ = PropsLayout::Barricades()[0].Z + CrowdAssets::RailAhead * CrowdAssets::RailScale / StageSpace::CentimetresPerMetre;
				TArray<double> Taken;
				TArray<int32> Holders;

				for (int32 Index = 0; Index < Settlers.Num(); ++Index)
				{
					FPerson& Person = Standing.People[Index];

					if (Person.bHoldsPhone || Person.Position.Z > RailZ + RailStep || FMath::Abs(FMath::FindDeltaAngleDegrees(Person.Facing, 0.0)) > 60.0 || Taken.ContainsByPredicate([&Person](const double X) {
						return FMath::Abs(X - Person.Position.X) < RailShare;
					}))
					{
						continue;
					}

					FSettler& Settler = Settlers[Index];
					Settler.bHoldsRail = true;
					Holders.Add(Index);
					Taken.Add(Person.Position.X);
					Person.Position.Z = RailZ;
					Person.Facing = 0.0;
					Person.Height = CrowdAssets::RailScale * Crowd.Bodies[Person.Body].HeightMetres;
					Person.Build = 1.0;
					Settler.Home = Settler.At = OnFloor(Person.Position);
				}

				// The tracks in turn along the rail, so that no two beside each other let go of it together.
				Holders.Sort([this](const int32 First, const int32 Second) {
					return Standing.People[First].Position.X < Standing.People[Second].Position.X;
				});

				for (int32 Place = 0; Place < Holders.Num(); ++Place)
				{
					Settlers[Holders[Place]].Track = CrowdMotion::FirstRailTrack + Place % CrowdMotion::RailTrackCount;
				}
			}

			/**
			 * The sweep a person would have on a track.
			 */
			FSweep SweepOn(const int32 Index, const int32 Track) const
			{
				return Sweeps.Standing(Track, Standing.People[Index].Body, FStandingCrowd::Placement(Standing.People[Index], Crowd));
			}

			/**
			 * Lets a person who is pressed, or moves in step with a neighbour, look for a gap round where the layout
			 * laid them, the nearest first, in which one of the tracks of their band has all the room it takes; where
			 * there is none, they take the widest.
			 */
			void FindGap(const int32 Index)
			{
				FSettler& Settler = Settlers[Index];
				FVector2f Out;
				float Deepest = 0.0f;
				float Least = Pressed(Index, Settler.Sweep, Out, Deepest);
				const bool bIsInStep = IsInStep(Index, Settler.Track);

				if (Settler.bHoldsRail || (Deepest <= Allowed + 0.5f * Slack && !bIsInStep))
				{
					return;
				}

				Least = bIsInStep ? UE_MAX_FLT : Least;

				FSettler Best = Settler;
				const TArray<int32> Tracks = TracksFor(Index);
				TArray<FSweep> Swept;

				for (const int32 Track : Tracks)
				{
					Swept.Add(SweepOn(Index, Track));
				}

				// Whoever has found none for half the rounds looks between the places they tried.
				const int32 Finer = Round < MostRounds / 2 ? 1 : 4;
				const float Between = 8.0f / static_cast<float>(Finer);
				const float Turned = 360.0f / static_cast<float>(Finer * CrowdSweeps::WayCount);

				for (int32 Ring = 1; static_cast<float>(Ring) * Between <= SearchReach; ++Ring)
				{
					const float Off = static_cast<float>(Ring) * Between;

					for (int32 Turn = 0; Turn < Finer * CrowdSweeps::WayCount; ++Turn)
					{
						const int32 Lap = Turn / CrowdSweeps::WayCount;
						const float Aside = static_cast<float>(Lap) * Turned;
						Settler.At = Settler.Home + CrowdSweeps::Way((Turn * 7 + Index) % CrowdSweeps::WayCount).GetRotated(Aside) * Off;

						if (!IsStanding(Settler.At))
						{
							continue;
						}

						FindBeside(Index);

						for (int32 Which = 0; Which < Tracks.Num() && Least > 0.0f; ++Which)
						{
							if (const float Pressing = Pressed(Index, Swept[Which], Out, Deepest); Pressing < Least && !IsInStep(Index, Tracks[Which]))
							{
								Least = Pressing;
								Best = Settler;
								Best.Track = Tracks[Which];
								Best.Sweep = Swept[Which];
								Best.MovedIn = Round;
							}
						}

						if (Least <= 0.0f)
						{
							Settler = MoveTemp(Best);

							return;
						}
					}
				}

				Settler = MoveTemp(Best);
			}

			/**
			 * The tracks a person may play on: their band's, a phone holder's or an empty-handed one's.
			 */
			TArray<int32> TracksFor(const int32 Index) const
			{
				const bool bHoldsPhone = Standing.People[Index].bHoldsPhone;
				const int32 First = CrowdMotion::Character(Settlers[Index].Track).Band * CrowdMotion::TracksPerBand + (bHoldsPhone ? 0 : CrowdMotion::PhoneTracksPerBand);
				const int32 Count = bHoldsPhone ? CrowdMotion::PhoneTracksPerBand : CrowdMotion::TracksPerBand - CrowdMotion::PhoneTracksPerBand;
				TArray<int32> Tracks;

				for (int32 Turn = 0; Turn < Count; ++Turn)
				{
					// Everyone begins at another of them, so none is favoured.
					Tracks.Add(First + (Index + Turn) % Count);
				}

				return Tracks;
			}

			/**
			 * Finds who and what stands near enough to one person to meet them, looking everyone over.
			 */
			void FindBeside(const int32 Index)
			{
				FSettler& Settler = Settlers[Index];
				Settler.Beside.Reset();

				for (int32 Other = 0; Other < Settlers.Num(); ++Other)
				{
					if (Other != Index && FVector2f::Distance(Settlers[Other].At, Settler.At) < Reach)
					{
						Settler.Beside.Add(Other);
					}
				}

				FindObstacles(Settler);
			}

			/**
			 * Finds what of the hall a person could meet: never the barrier whose rail they hold.
			 */
			void FindObstacles(FSettler& Settler) const
			{
				Settler.Obstacles.Reset();

				for (int32 Obstacle = 0; Obstacle < Obstacles.Num(); ++Obstacle)
				{
					if (FVector2f::Distance(Obstacles[Obstacle].At, Settler.At) < Reach && !(Obstacles[Obstacle].bHasRail && Settler.bHoldsRail))
					{
						Settler.Obstacles.Add(Obstacle);
					}
				}
			}

			/**
			 * Finds who and what stands near enough to everyone to meet them.
			 */
			void FindNeighbours()
			{
				TMap<FIntPoint, TArray<int32>> Cells;

				/**
				 * The cell of the floor a point lies in.
				 */
				const auto CellOf = [](const FVector2f& At) {
					return FIntPoint(FMath::FloorToInt32(At.X / Reach), FMath::FloorToInt32(At.Y / Reach));
				};

				for (int32 Index = 0; Index < Settlers.Num(); ++Index)
				{
					Cells.FindOrAdd(CellOf(Settlers[Index].At)).Add(Index);
				}

				for (int32 Index = 0; Index < Settlers.Num(); ++Index)
				{
					FSettler& Settler = Settlers[Index];
					Settler.Beside.Reset();

					for (int32 Beside = 0; Beside < 9; ++Beside)
					{
						if (const TArray<int32>* const Others = Cells.Find(CellOf(Settler.At) + FIntPoint(Beside % 3 - 1, Beside / 3 - 1)))
						{
							for (const int32 Other : *Others)
							{
								if (Other != Index && FVector2f::Distance(Settlers[Other].At, Settler.At) < Reach)
								{
									Settler.Beside.Add(Other);
								}
							}
						}
					}

					FindObstacles(Settler);
				}
			}

			/**
			 * How deep a person's sweep, theirs or another, lies in all round them, in sum; and the way out.
			 */
			float Pressed(const int32 Index, const FSweep& Swept, FVector2f& Out, float& Deepest) const
			{
				const FSettler& Settler = Settlers[Index];
				float Sum = 0.0f;
				Out = FVector2f::ZeroVector;
				Deepest = 0.0f;

				/**
				 * Takes what presses on them from one side, of which they give a share.
				 */
				const auto Take = [&](const float Depth, const FVector2f& Away, const float Share) {
					if (Depth > Allowed)
					{
						Sum += Depth - Allowed;
						Out += Away * (Depth - Allowed + 0.2f) * Share;
						Deepest = FMath::Max(Deepest, Depth);
					}
				};

				for (const int32 Other : Settler.Beside)
				{
					const FVector2f Offset = Settlers[Other].At - Settler.At;
					const FOverlap Overlap = CrowdSweeps::Overlap(Swept, Settlers[Other].Sweep, Offset);
					Take(Overlap.Depth, Overlap.Away, 0.5f);

					if (const float Apart = Offset.Size(); Standing.People[Other].Body == Standing.People[Index].Body && Apart < DoubleReach)
					{
						Take(DoubleReach - Apart + Allowed, -Offset / FMath::Max(Apart, 1.0f), 0.5f);
					}
				}

				for (const int32 Obstacle : Settler.Obstacles)
				{
					const FOverlap Overlap = CrowdSweeps::Overlap(Swept, Obstacles[Obstacle].Sweep, Obstacles[Obstacle].At - Settler.At);
					Take(Overlap.Depth + SolidRoom, Overlap.Away, 1.0f);
				}

				return Sum;
			}

			/**
			 * Whether a place on the floor is one people stand on.
			 */
			static bool IsStanding(const FVector2f& At)
			{
				const FVector Plan = StageSpace::PlanPosition(FVector(At.X, At.Y, 0.0));

				return CrowdLayout::Density(Plan.X, Plan.Z) > 0.0;
			}

			/**
			 * Whether a person or a neighbour of theirs moved in this round or the last: where nobody did, nothing
			 * presses that did not before.
			 */
			bool IsStirred(const FSettler& Settler) const
			{
				return Settler.MovedIn >= Round - 1 || Settler.Beside.ContainsByPredicate([this](const int32 Other) {
					return Settlers[Other].MovedIn >= Round - 1;
				});
			}

			/**
			 * Lets everyone who is pressed step out of it, one after the other; returns how many were pressed by more
			 * than a hair.
			 */
			int32 GiveWay()
			{
				int32 Moved = 0;

				for (int32 Index = 0; Index < Settlers.Num(); ++Index)
				{
					FSettler& Settler = Settlers[Index];

					if (!IsStirred(Settler))
					{
						continue;
					}

					FVector2f Out;
					float Deepest = 0.0f;

					if (Pressed(Index, Settler.Sweep, Out, Deepest) <= 0.0f)
					{
						continue;
					}

					Moved += Deepest > Allowed + 0.5f * Slack ? 1 : 0;
					Settler.MovedIn = Round;
					const FVector2f Way = Out.GetClampedToMaxSize(Step);
					const FVector2f Tries[] = {Way, FVector2f(Way.X, 0.0f), FVector2f(0.0f, Way.Y)};

					for (const FVector2f& Try : Tries)
					{
						// Along the rail is across the floor, Unreal's y.
						const FVector2f To = Settler.At + (Settler.bHoldsRail ? FVector2f(0.0f, Try.Y) : Try);

						if (FVector2f::Distance(To, Settler.Home) <= FMath::Max(Leash, FVector2f::Distance(Settler.At, Settler.Home)) && IsStanding(To))
						{
							Settler.At = To;
							break;
						}
					}
				}

				return Moved;
			}

			/**
			 * Whether someone who could be touched plays on a track.
			 */
			bool IsInStep(const int32 Index, const int32 Track) const
			{
				return Settlers[Index].Beside.ContainsByPredicate([&](const int32 Other) {
					return Settlers[Other].Track == Track && FVector2f::Distance(Settlers[Other].At, Settlers[Index].At) < InStepReach;
				});
			}

			/**
			 * Whether everyone has their room and nobody who could be touched moves in step: asked of everybody, with
			 * their neighbours as they stand now, since who stepped near since these were last looked up presses
			 * unseen. Whoever is not settled is looked at in the next round.
			 */
			bool IsSettled()
			{
				FindNeighbours();
				bool bIsSettled = true;

				for (int32 Index = 0; Index < Settlers.Num(); ++Index)
				{
					FSettler& Settler = Settlers[Index];
					FVector2f Out;
					float Deepest = 0.0f;
					Pressed(Index, Settler.Sweep, Out, Deepest);

					if (Deepest > Allowed + Slack || IsInStep(Index, Settler.Track))
					{
						Settler.MovedIn = Round + 1;
						bIsSettled = false;
					}
				}

				return bIsSettled;
			}

			/**
			 * Lets a person who is pressed, or moves in step with a neighbour, take the track of their band whose
			 * motion has the most room where they stand.
			 */
			void ChangeTrack(const int32 Index)
			{
				FSettler& Settler = Settlers[Index];

				if (Settler.bHoldsRail)
				{
					return;
				}

				FVector2f Out;
				float Deepest = 0.0f;
				const bool bWasInStep = IsInStep(Index, Settler.Track);
				float Best = Pressed(Index, Settler.Sweep, Out, Deepest);

				if (Deepest <= Allowed + 0.5f * Slack && !bWasInStep)
				{
					return;
				}

				Best = bWasInStep ? UE_MAX_FLT : 0.8f * Best;
				int32 Chosen = Settler.Track;
				FSweep ChosenSweep;

				for (const int32 Track : TracksFor(Index))
				{
					if (Track == Settler.Track || IsInStep(Index, Track))
					{
						continue;
					}

					const FSweep Swept = SweepOn(Index, Track);

					if (const float Pressing = Pressed(Index, Swept, Out, Deepest); Pressing < Best)
					{
						Best = Pressing;
						Chosen = Track;
						ChosenSweep = Swept;
					}
				}

				if (Chosen != Settler.Track)
				{
					Settler.Track = Chosen;
					Settler.Sweep = ChosenSweep;
					Settler.MovedIn = Round;
				}
			}

			/**
			 * Where everyone ended up.
			 */
			FSettled Outcome()
			{
				FSettled Settled;
				FindNeighbours();

				for (int32 Index = 0; Index < Settlers.Num(); ++Index)
				{
					const FSettler& Settler = Settlers[Index];
					const FVector Plan = StageSpace::PlanPosition(FVector(Settler.At.X, Settler.At.Y, 0.0));
					FVector2f Out;
					float Deepest = 0.0f;
					Pressed(Index, Settler.Sweep, Out, Deepest);

					if (Deepest > Allowed + Slack)
					{
						Settled.Unsettled.Add(Index);
					}

					Settled.Deepest = FMath::Max(Settled.Deepest, static_cast<double>(Deepest));
					const double Move = FVector2f::Distance(Settler.At, Settler.Home) / StageSpace::CentimetresPerMetre;
					Settled.MeanMove += Move / Settlers.Num();
					Settled.FarthestMove = FMath::Max(Settled.FarthestMove, Move);
					Settled.Places.Add({.X = static_cast<float>(Plan.X),
						.Z = static_cast<float>(Plan.Z),
						.Facing = static_cast<float>(Standing.People[Index].Facing),
						.Track = Settler.Track,
						.Height = static_cast<float>(Standing.People[Index].Height),
						.Build = static_cast<float>(Standing.People[Index].Build)});
				}

				return Settled;
			}

			/**
			 * The crowd.
			 */
			const UPerihelionCrowd& Crowd;

			/**
			 * Its bodies as bars.
			 */
			const CrowdContacts::FBodies Bodies;

			/**
			 * The room every track takes on every body.
			 */
			const CrowdSweeps::FSweeps Sweeps;

			/**
			 * What does not give way.
			 */
			const TArray<FObstacle> Obstacles;

			/**
			 * The people as the layout has them, the crew last, who stay where their desks are.
			 */
			FStandingCrowd Standing;

			/**
			 * The audience.
			 */
			TArray<FSettler> Settlers;

			/**
			 * How many were pressed the last time.
			 */
			int32 StillPressed = MAX_int32;

			/**
			 * How often the floor has been gone over.
			 */
			int32 Round = 0;
		};
	}

	FSettled Settle(const UPerihelionCrowd& Crowd)
	{
		return FFloor(Crowd).Settle();
	}
}

#endif

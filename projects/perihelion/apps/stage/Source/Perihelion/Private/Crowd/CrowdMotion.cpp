#include "Crowd/CrowdMotion.h"

#include "Containers/StaticArray.h"
#include "Math/RandomStream.h"

#include "Score.h"
#include "Score/Opening.h"

namespace Perihelion::CrowdMotion
{
	namespace
	{
		/**
		 * The beats of the whole show, which loops.
		 */
		// NOLINTNEXTLINE(bugprone-incorrect-roundings): the beats are positive, where adding a half rounds to the nearest, and the engine's rounding is not constexpr.
		constexpr int32 ShowBeats = static_cast<int32>(Score::LoopSeconds * Score::Tempo / 60.0 + 0.5);

		/**
		 * The energy each act gives the crowd before its drop, 0 to 1: the quiet acts 1 and 4 give little.
		 */
		constexpr double ActEnergy[] = {0.6, 0.3, 0.62, 0.66, 0.32, 0.75};

		/**
		 * The energy a drop adds.
		 */
		constexpr double DropEnergy = 0.2;

		/**
		 * The energy a drop of a quiet act adds, one whose own energy moves nobody to bounce.
		 */
		constexpr double QuietDropEnergy = 0.1;

		/**
		 * The energy of an audience that waits in the dark for the show to begin: nobody bounces, however eager.
		 */
		constexpr double OpeningEnergy = 0.2;

		/**
		 * The acts whose phrases open with the flames, which the crowd cheers.
		 */
		constexpr bool bActOpensWithFlames[] = {true, false, false, true, false, false};

		/**
		 * How much a track's eagerness moves the energy its people feel, either way.
		 */
		constexpr double EagernessReach = 0.2;

		/**
		 * The energy a person must feel to bounce.
		 */
		constexpr double BounceEnergy = 0.45;

		/**
		 * The energy a person must feel to jump.
		 */
		constexpr double JumpEnergy = 0.8;

		/**
		 * The energy a person must feel to raise their arms in a drop.
		 */
		constexpr double ArmsEnergy = 0.7;

		/**
		 * The energy a person must feel to cheer the flames.
		 */
		constexpr double CheerEnergy = 0.5;

		/**
		 * The energy below which a phone holder films.
		 */
		constexpr double PhoneEnergy = 0.5;

		/**
		 * The phrase beats the flames are cheered for, from the phrase's first.
		 */
		constexpr int32 CheerBeats = 3;

		/**
		 * The share of tracks that bounce at half time.
		 */
		constexpr double HalfTimeShare = 0.25;

		/**
		 * What the arms of a track do.
		 */
		struct FArms
		{
			/**
			 * In a drop.
			 */
			EPerihelionCrowdMotion Drop;

			/**
			 * As the flames fire.
			 */
			EPerihelionCrowdMotion Cheer;

			/**
			 * Filming.
			 */
			EPerihelionCrowdMotion Filming;

			/**
			 * Whether they film the drops of the music too, and the flames that follow one: a phone that goes down as
			 * they fire comes too late for a cheer. They join in a drop where the desk holds the energy.
			 */
			bool bFilmsDrops = false;
		};

		/**
		 * The raise that brings arms to a motion over the head, or a phone before the face; the
		 * motion itself where its hands are before the chest as they are at rest, whose elbows cross
		 * over to any other such motion's (`CrowdRepertoire.cpp` says why the others may not).
		 */
		constexpr EPerihelionCrowdMotion RaiseTo(const EPerihelionCrowdMotion Motion, const bool bFromRail = false)
		{
			switch (Motion)
			{
				case EPerihelionCrowdMotion::HandsUp:
				case EPerihelionCrowdMotion::ClapHigh:
				case EPerihelionCrowdMotion::Cheer:
				case EPerihelionCrowdMotion::FistsUp:
				case EPerihelionCrowdMotion::HandsLoose:
					return bFromRail ? EPerihelionCrowdMotion::RaiseFromRail : EPerihelionCrowdMotion::RaiseBoth;
				case EPerihelionCrowdMotion::FistUp:
				case EPerihelionCrowdMotion::HandUp:
				case EPerihelionCrowdMotion::PointUp:
					return EPerihelionCrowdMotion::RaiseOne;
				case EPerihelionCrowdMotion::PhoneHigh:
					return EPerihelionCrowdMotion::RaisePhone;
				case EPerihelionCrowdMotion::PhoneUp:
					return EPerihelionCrowdMotion::LiftPhone;
				default:
					return Motion;
			}
		}

		/**
		 * How far along its raise a motion's hands wait, 0 to 1: over the head for all
		 * but those held loosely by the brow, which would go up past it and drop again.
		 */
		constexpr double RaisedShare(const EPerihelionCrowdMotion Motion)
		{
			return Motion == EPerihelionCrowdMotion::HandsLoose ? 0.78 : 1.0;
		}

		/**
		 * Whether arms may go from one motion straight into another: both
		 * hold the elbows below the shoulder, or the same raise lifts both.
		 */
		constexpr bool MayCrossOver(const EPerihelionCrowdMotion From, const EPerihelionCrowdMotion To)
		{
			const bool bIsLow = RaiseTo(From) == From;

			return bIsLow == (RaiseTo(To) == To) && (bIsLow || RaiseTo(From) == RaiseTo(To));
		}

		/**
		 * The arms of each track of a band, in the tracks' order: the phone holders' first, then the empty-handed. A
		 * drop finds every way of joining in on every band: both hands open, high or loosely by the brow, one hand, a
		 * finger, a fist or two, claps, and a phone that films it. No one of them has more than a quarter of the floor,
		 * and every band can give a person arms that need little room beside them, or before them, or neither.
		 */
		constexpr FArms BandArms[TracksPerBand] = {
			{.Drop = EPerihelionCrowdMotion::HandsUp, .Cheer = EPerihelionCrowdMotion::HandsUp, .Filming = EPerihelionCrowdMotion::PhoneUp},
			{.Drop = EPerihelionCrowdMotion::HandUp, .Cheer = EPerihelionCrowdMotion::HandUp, .Filming = EPerihelionCrowdMotion::PhoneHigh, .bFilmsDrops = true},
			{.Drop = EPerihelionCrowdMotion::HandUp, .Cheer = EPerihelionCrowdMotion::HandUp, .Filming = EPerihelionCrowdMotion::PhoneHigh},
			{.Drop = EPerihelionCrowdMotion::HandsUp, .Cheer = EPerihelionCrowdMotion::Cheer, .Filming = EPerihelionCrowdMotion::PhoneUp},
			{.Drop = EPerihelionCrowdMotion::FistUp, .Cheer = EPerihelionCrowdMotion::FistUp, .Filming = EPerihelionCrowdMotion::PhoneUp},
			{.Drop = EPerihelionCrowdMotion::HandsLoose, .Cheer = EPerihelionCrowdMotion::HandsUp, .Filming = EPerihelionCrowdMotion::PhoneUp},
			{.Drop = EPerihelionCrowdMotion::ClapHigh, .Cheer = EPerihelionCrowdMotion::HandsUp, .Filming = EPerihelionCrowdMotion::PhoneUp},
			{.Drop = EPerihelionCrowdMotion::PointUp, .Cheer = EPerihelionCrowdMotion::HandUp, .Filming = EPerihelionCrowdMotion::PhoneUp},
			{.Drop = EPerihelionCrowdMotion::Clap, .Cheer = EPerihelionCrowdMotion::HandsUp, .Filming = EPerihelionCrowdMotion::PhoneUp},
			{.Drop = EPerihelionCrowdMotion::HandUp, .Cheer = EPerihelionCrowdMotion::PointUp, .Filming = EPerihelionCrowdMotion::PhoneUp},
			{.Drop = EPerihelionCrowdMotion::FistsUp, .Cheer = EPerihelionCrowdMotion::Cheer, .Filming = EPerihelionCrowdMotion::PhoneUp},
			{.Drop = EPerihelionCrowdMotion::HandsUp, .Cheer = EPerihelionCrowdMotion::HandsUp, .Filming = EPerihelionCrowdMotion::PhoneUp},
		};

		/**
		 * Whether arms may go from what a track does in a drop to what it does
		 * for the flames on every track, however near the one follows the other.
		 */
		consteval bool TracksCrossOver()
		{
			for (const FArms& Arms : BandArms)
			{
				const bool bIsLow = RaiseTo(Arms.Drop) == Arms.Drop || RaiseTo(Arms.Cheer) == Arms.Cheer;

				if (!bIsLow && !MayCrossOver(Arms.Drop, Arms.Cheer))
				{
					return false;
				}
			}

			return true;
		}

		static_assert(TracksCrossOver(), "A track's drop and its cheer are lifted by one clip, or an arm swings out before its person between them.");

		/**
		 * The arms of each track at the barrier in a drop, which come up from its
		 * rail: both, since the one that stayed on it would slide as the body bounces.
		 */
		constexpr EPerihelionCrowdMotion RailDrops[RailTrackCount] = {EPerihelionCrowdMotion::HandsUp, EPerihelionCrowdMotion::FistsUp, EPerihelionCrowdMotion::HandsLoose};

		/**
		 * How far a track's timing strays from the beat, beats either way.
		 */
		constexpr double TimingSpread = 0.06;

		/**
		 * How far apart two people who move in step pass unnoticed, metres.
		 */
		constexpr double StepReach = 3.0;

		/**
		 * What a track decides to do on one beat.
		 */
		struct FDecision
		{
			/**
			 * The whole-body motion.
			 */
			EPerihelionCrowdMotion Body = EPerihelionCrowdMotion::IdleSway;

			/**
			 * The arm motion, which counts only where the arms are raised.
			 */
			EPerihelionCrowdMotion Arms = EPerihelionCrowdMotion::HandsUp;

			/**
			 * Whether the arms are raised, 1 or 0, as the weight the arm layer moves to.
			 */
			double ArmsWeight = 0.0;
		};

		/**
		 * The tracks' characters, drawn once from a fixed seed.
		 */
		TStaticArray<FTrackCharacter, TrackCount> DrawCharacters()
		{
			const FRandomStream Stream(1279);
			TStaticArray<FTrackCharacter, TrackCount> Characters;

			for (int32 Band = 0; Band < BandCount; ++Band)
			{
				// Every band gets the full spread of eagerness, in its own order, so no band is quieter than another.
				TStaticArray<double, TracksPerBand> Eagerness;

				for (int32 Index = 0; Index < TracksPerBand; ++Index)
				{
					Eagerness[Index] = (Index + 0.5) / TracksPerBand;
				}

				for (int32 Index = TracksPerBand - 1; Index > 0; --Index)
				{
					Swap(Eagerness[Index], Eagerness[Stream.RandRange(0, Index)]);
				}

				for (int32 Index = 0; Index < TracksPerBand; ++Index)
				{
					FTrackCharacter& Character = Characters[Band * TracksPerBand + Index];
					Character.Band = Band;
					Character.bHoldsPhone = Index < PhoneTracksPerBand;
					// A phone is in the right hand, so its holders never play mirrored.
					Character.bIsMirrored = !Character.bHoldsPhone && (Index + Band) % 2 == 1;
					Character.bIsHalfTime = Stream.GetFraction() < HalfTimeShare;
					Character.Drop = BandArms[Index].Drop;
					Character.Cheer = BandArms[Index].Cheer;
					Character.Filming = BandArms[Index].Filming;
					Character.bFilmsDrops = BandArms[Index].bFilmsDrops;
					Character.PhaseBeats = Stream.RandRange(0, 7) + Stream.FRandRange(-TimingSpread, TimingSpread);
					Character.Eagerness = Eagerness[Index];
				}
			}

			// At the barrier one keeps hold through the quietest drops, one lets go in the loudest and one in most.
			for (int32 Index = 0; Index < RailTrackCount; ++Index)
			{
				FTrackCharacter& Character = Characters[FirstRailTrack + Index];
				Character.bHoldsRail = true;
				Character.bIsMirrored = Index == 1;
				Character.Drop = RailDrops[Index];
				Character.PhaseBeats = 3.0 * Index + 0.03 * (Index - 1);
				Character.Eagerness = (Index + 0.5) / RailTrackCount;
			}

			return Characters;
		}

		/**
		 * What the music, or the desk, moves a track to do on a beat of the show, 0 to `ShowBeats - 1`.
		 */
		FDecision Feel(const FTrackCharacter& Track, const int32 Beat, const FCrowdState& Desk)
		{
			const double Energy = FMath::Clamp(EnergyAt(Beat, Desk) + EagernessReach * (2.0 * Track.Eagerness - 1.0), 0.0, 1.0);
			const int32 Act = Beat / Score::BeatsPerAct;
			const int32 PhraseBeat = Beat % Score::BeatsPerPhrase;
			const bool bIsOpening = IsOpeningBeat(Beat, Desk);
			const bool bIsDrop = !bIsOpening && PhraseBeat >= Score::BeatsPerPhrase / 2;
			const bool bIsFlames = !bIsOpening && bActOpensWithFlames[Act] && PhraseBeat < CheerBeats;
			FDecision Decision;
			Decision.Body = EPerihelionCrowdMotion::IdleSway;

			if (Energy >= JumpEnergy)
			{
				Decision.Body = EPerihelionCrowdMotion::Jump;
			}
			else if (Energy >= BounceEnergy)
			{
				Decision.Body = EPerihelionCrowdMotion::Bounce;
			}

			if (Track.bHoldsRail)
			{
				Decision.Body = Energy >= BounceEnergy ? EPerihelionCrowdMotion::BounceAtRail : EPerihelionCrowdMotion::HoldRail;
			}

			if (Track.bHoldsPhone && (Energy < PhoneEnergy || (Track.bFilmsDrops && (bIsDrop || bIsFlames) && !Desk.bIsEnergyHeld)))
			{
				// Who films stands still.
				Decision.Body = EPerihelionCrowdMotion::IdleSway;
				Decision.Arms = Track.Filming;
				Decision.ArmsWeight = 1.0;
			}
			else if (bIsDrop && Energy >= ArmsEnergy)
			{
				Decision.Arms = Track.Drop;
				Decision.ArmsWeight = 1.0;
			}
			else if (!Desk.bIsEnergyHeld && bIsFlames && Energy >= CheerEnergy)
			{
				Decision.Arms = Track.Cheer;
				Decision.ArmsWeight = 1.0;
			}

			return Decision;
		}

		/**
		 * What a track decides on a beat of the show: what it feels, but that nobody throws
		 * an arm down. Who comes from a drop into the quiet keeps bouncing until their arms
		 * are down too, and who films has their arms down two beats before, and stands still
		 * for the beat before and the one after, to take the phone up and to put it away.
		 */
		FDecision Decide(const FTrackCharacter& Track, const int32 Beat, const FCrowdState& Desk)
		{
			FDecision Decision = Feel(Track, Beat, Desk);

			/**
			 * What the track feels some beats from now.
			 */
			const auto FeelsIn = [&](const int32 Beats) {
				return Feel(Track, (Beat + Beats + ShowBeats) % ShowBeats, Desk);
			};

			/**
			 * Whether a decision is to film.
			 */
			const auto Films = [](const FDecision& Each) {
				return Each.ArmsWeight > 0.0 && IsFilming(Each.Arms);
			};

			if (Films(Decision))
			{
				return Decision;
			}

			const FDecision Last = FeelsIn(-1);

			if (Decision.Body == EPerihelionCrowdMotion::IdleSway && Last.ArmsWeight > 0.0 && !Films(Last))
			{
				Decision.Body = EPerihelionCrowdMotion::Bounce;
			}

			if (Films(FeelsIn(1)) || Films(Last))
			{
				Decision.Body = EPerihelionCrowdMotion::IdleSway;
				Decision.ArmsWeight = 0.0;
			}
			else if (Films(FeelsIn(2)))
			{
				Decision.ArmsWeight = 0.0;
			}

			return Decision;
		}

		/**
		 * The beat a track's band hears at a show time, from the show's start, within the loop.
		 */
		double HeardBeats(const FTrackCharacter& Track, const double ShowSeconds)
		{
			const double Heard = FMath::Fmod(ShowSeconds - HearingDelay(Track.Band) + Score::LoopSeconds, Score::LoopSeconds);

			return Heard * Score::Tempo / 60.0;
		}

		/**
		 * Where a track is in a whole-body motion, beats: a half-time bounce moves at half the beat.
		 */
		double BodyBeat(const FTrackCharacter& Track, const EPerihelionCrowdMotion Motion, const double Beats)
		{
			return Motion == EPerihelionCrowdMotion::Bounce && Track.bIsHalfTime ? 0.5 * Beats : Beats;
		}

		/**
		 * A share of a change, eased in and out.
		 */
		double Ease(const double Share)
		{
			return FMath::InterpEaseInOut(0.0, 1.0, FMath::Clamp(Share, 0.0, 1.0), 2.0);
		}

		/**
		 * The share of a change of the arms that takes them into a raise, and as much out of it.
		 */
		constexpr double RaiseJoin = 0.16;

		/**
		 * That share for a raise that starts as the arm hangs, which needs no more than a moment to join.
		 */
		constexpr double HangingJoin = 0.05;

		/**
		 * Lays the arms of a raise at a share of its time: into it over what the arms leave, up, and into the motion
		 * over the head. A raise run backwards brings them down.
		 */
		void Raise(const FLayerPose& Low, const FLayerPose& High, const double Share, const bool bFromRail, FTrackPose& Pose)
		{
			FLayerPose& Fading = Pose.Layers[static_cast<int32>(CrowdAssets::ELayer::FadingArms)];
			FLayerPose& Arms = Pose.Layers[static_cast<int32>(CrowdAssets::ELayer::Arms)];
			const double Join = IsFilming(High.Motion) ? HangingJoin : RaiseJoin;
			// As a heavy arm goes: from rest and to rest.
			const double Up = FMath::SmoothStep(Join, 1.0 - Join, Share);
			const FLayerPose Raising{.Motion = RaiseTo(High.Motion, bFromRail), .Beat = Up * RaisedShare(High.Motion), .Weight = 1.0};

			if (Share < 1.0 - Join)
			{
				Fading = Low;
				Arms = Raising;
				Arms.Weight = Ease(Share / Join);
			}
			else
			{
				Fading = Raising;
				Arms = High;
				Arms.Weight = Ease((Share - 1.0 + Join) / Join);
			}
		}

		/**
		 * Whether the arms of a body that nothing lies over hang at its sides,
		 * where every other body's are before its chest or on the rail.
		 */
		bool HangsArms(const EPerihelionCrowdMotion Body)
		{
			return Body == EPerihelionCrowdMotion::IdleSway;
		}

		/**
		 * Lays over a body that takes its hands up from its sides, at a share of the way
		 * they have come, the arms recorded for it; run backwards it lets them down.
		 */
		void TakeUp(const double Share, FTrackPose& Pose)
		{
			const double Weight = FMath::Min(Ease(Share / HangingJoin), Ease((1.0 - Share) / RaiseJoin));
			Pose.Layers[static_cast<int32>(CrowdAssets::ELayer::Arms)] = {.Motion = EPerihelionCrowdMotion::TakeUpHands, .Beat = FMath::SmoothStep(HangingJoin, 1.0 - RaiseJoin, Share), .Weight = Weight};
		}

		/**
		 * Lays the arms on their way from what a track decided to what it decided next.
		 */
		void ChangeArms(const FTrackCharacter& Track, const FDecision& Before, const FDecision& Now, const double Share, const double Moves, FTrackPose& Pose)
		{
			const FLayerPose Leaves{.Motion = Before.Arms, .Beat = Moves, .Weight = Before.ArmsWeight};
			const FLayerPose Takes{.Motion = Now.Arms, .Beat = Moves, .Weight = Now.ArmsWeight};
			const bool bLeavesHigh = Leaves.Weight > 0.0 && RaiseTo(Leaves.Motion) != Leaves.Motion;
			const bool bTakesHigh = Takes.Weight > 0.0 && RaiseTo(Takes.Motion) != Takes.Motion;
			FLayerPose& Fading = Pose.Layers[static_cast<int32>(CrowdAssets::ELayer::FadingArms)];
			FLayerPose& Arms = Pose.Layers[static_cast<int32>(CrowdAssets::ELayer::Arms)];
			Fading = {.Motion = Leaves.Motion, .Beat = Moves, .Weight = 0.0};

			if (bTakesHigh && !bLeavesHigh)
			{
				Raise(Leaves, Takes, Share, Track.bHoldsRail, Pose);
			}
			else if (bLeavesHigh && !bTakesHigh)
			{
				Raise(Takes, Leaves, 1.0 - Share, Track.bHoldsRail, Pose);
			}
			else if (Leaves.Weight == 0.0 && Takes.Weight == 0.0 && HangsArms(Before.Body) != HangsArms(Now.Body))
			{
				TakeUp(HangsArms(Before.Body) ? Share : 1.0 - Share, Pose);
			}
			else if (Leaves.Weight > 0.0 && Takes.Weight > 0.0 && Leaves.Motion != Takes.Motion)
			{
				// Two motions that may cross over: the new one rises
				// over the old, which stays whole until it is covered.
				Fading = Share < 1.0 ? Leaves : Fading;
				Arms = Takes;
				Arms.Weight = Ease(Share);
			}
			else
			{
				Arms = Takes.Weight > 0.0 ? Takes : Leaves;
				Arms.Weight = FMath::Lerp(Leaves.Weight, Takes.Weight, FMath::SmoothStep(0.0, 1.0, Share));
			}
		}

		/**
		 * Takes some of a person's neighbours into how far away the nearest on each
		 * track of the person's kind stands, metres; those tracks run on from `First`.
		 */
		void FindNearer(const CrowdLayout::FPerson& Person, const TConstArrayView<int32> Neighbours, const TConstArrayView<CrowdLayout::FPerson> People, const TConstArrayView<int32> Tracks, const int32 First, const TArrayView<double> Nearest)
		{
			for (const int32 Other : Neighbours)
			{
				if (const int32 Among = Tracks[Other] - First; Nearest.IsValidIndex(Among))
				{
					Nearest[Among] = FMath::Min(Nearest[Among], FVector::Dist2D(FVector(Person.Position.X, Person.Position.Z, 0.0), FVector(People[Other].Position.X, People[Other].Position.Z, 0.0)));
				}
			}
		}
	}

	bool IsFilming(const EPerihelionCrowdMotion Motion)
	{
		return Motion == EPerihelionCrowdMotion::PhoneUp || Motion == EPerihelionCrowdMotion::PhoneHigh || Motion == EPerihelionCrowdMotion::RaisePhone || Motion == EPerihelionCrowdMotion::LiftPhone;
	}

	double Excitement(const FTrackPose& Pose)
	{
		const EPerihelionCrowdMotion Body = Pose.Layer(CrowdAssets::ELayer::Body).Motion;
		const FLayerPose& Arms = Pose.Layer(CrowdAssets::ELayer::Arms);
		double Moved = 0.15;

		if (Body == EPerihelionCrowdMotion::Jump)
		{
			Moved = 0.75;
		}
		else if (Body == EPerihelionCrowdMotion::Bounce || Body == EPerihelionCrowdMotion::BounceAtRail)
		{
			Moved = 0.45;
		}

		return FMath::Min(1.0, Moved + (IsFilming(Arms.Motion) || Arms.Motion == EPerihelionCrowdMotion::TakeUpHands ? 0.0 : 0.3 * Arms.Weight));
	}

	int32 BandOf(const double Z)
	{
		return FMath::Clamp(FMath::FloorToInt32((Z - CrowdLayout::FrontEdge) / BandDepth), 0, BandCount - 1);
	}

	double HearingDelay(const int32 Band)
	{
		return (CrowdLayout::FrontEdge + (Band + 0.5) * BandDepth - SoundSourceZ) / SpeedOfSound;
	}

	const FTrackCharacter& Character(const int32 Track)
	{
		static const TStaticArray<FTrackCharacter, TrackCount> Characters = DrawCharacters();
		check(Track >= 0 && Track < TrackCount);

		return Characters[Track];
	}

	TArray<int32> TracksOf(const TConstArrayView<CrowdLayout::FPerson> People)
	{
		TArray<int32> Tracks;
		TMap<FIntPoint, TArray<int32>> Cells;

		for (int32 Index = 0; Index < People.Num(); ++Index)
		{
			const CrowdLayout::FPerson& Person = People[Index];
			const int32 First = BandOf(Person.Position.Z) * TracksPerBand + (Person.bHoldsPhone ? 0 : PhoneTracksPerBand);
			const int32 Count = Person.bHoldsPhone ? PhoneTracksPerBand : TracksPerBand - PhoneTracksPerBand;
			const FIntPoint Cell(FMath::FloorToInt32(Person.Position.X / StepReach), FMath::FloorToInt32(Person.Position.Z / StepReach));
			TStaticArray<double, TracksPerBand> Nearest(InPlace, StepReach);

			for (int32 Beside = 0; Beside < 9; ++Beside)
			{
				if (const TArray<int32>* const Neighbours = Cells.Find(Cell + FIntPoint(Beside % 3 - 1, Beside / 3 - 1)))
				{
					FindNearer(Person, *Neighbours, People, Tracks, First, MakeArrayView(Nearest.GetData(), Count));
				}
			}

			// Those as far as each other take their turn, so every track finds its share of the band.
			int32 Chosen = Index % Count;

			for (int32 Turn = 1; Turn < Count; ++Turn)
			{
				const int32 Among = (Index + Turn) % Count;
				const bool bIsBetter = Person.bIsWorking ? Character(First + Among).Eagerness < Character(First + Chosen).Eagerness : Nearest[Among] > Nearest[Chosen];
				Chosen = bIsBetter ? Among : Chosen;
			}

			Tracks.Add(First + Chosen);
			Cells.FindOrAdd(Cell).Add(Index);
		}

		return Tracks;
	}

	int32 KindIndexOf(const int32 Track)
	{
		if (Track >= FirstRailTrack)
		{
			return BandCount * (TracksPerBand - PhoneTracksPerBand) + Track - FirstRailTrack;
		}

		const FTrackCharacter& Of = Character(Track);
		const int32 InBand = Track - Of.Band * TracksPerBand;

		return Of.bHoldsPhone ? Of.Band * PhoneTracksPerBand + InBand : Of.Band * (TracksPerBand - PhoneTracksPerBand) + InBand - PhoneTracksPerBand;
	}

	double ClipSeconds(const double Beat, const double LoopBeats, const double PlayLength)
	{
		// Floored, so a track timed early at the show's start sits at its loop's end rather than before its start.
		return (Beat / LoopBeats - FMath::FloorToDouble(Beat / LoopBeats)) * PlayLength;
	}

	double MusicEnergy(const int32 Beat)
	{
		const int32 Act = FMath::Clamp(Beat / Score::BeatsPerAct, 0, static_cast<int32>(UE_ARRAY_COUNT(ActEnergy)) - 1);
		const double Drop = ActEnergy[Act] < BounceEnergy ? QuietDropEnergy : DropEnergy;
		const bool bIsDrop = Beat % Score::BeatsPerPhrase >= Score::BeatsPerPhrase / 2;

		return ActEnergy[Act] + (bIsDrop ? Drop : 0.0);
	}

	bool IsOpeningBeat(const int32 Beat, const FCrowdState& Desk)
	{
		return Desk.bIsFromOpening && Beat >= ShowBeats - Opening::Beats;
	}

	double EnergyAt(const int32 Beat, const FCrowdState& Desk)
	{
		if (Desk.bIsEnergyHeld)
		{
			return Desk.Energy;
		}

		return IsOpeningBeat(Beat, Desk) ? OpeningEnergy : MusicEnergy(Beat);
	}

	FTrackPose PoseAt(const FTrackCharacter& Track, const double ShowSeconds, const FCrowdState& Desk)
	{
		const double Beats = HeardBeats(Track, ShowSeconds);
		const int32 Beat = FMath::Clamp(FMath::FloorToInt32(Beats), 0, ShowBeats - 1);
		const FDecision Now = Decide(Track, Beat, Desk);
		const FDecision Before = Decide(Track, (Beat + ShowBeats - 1) % ShowBeats, Desk);
		const double Eased = Ease((Beats - Beat) / ChangeBeats);
		const double Moves = Beats + Track.PhaseBeats;
		const bool bIsBodyChanging = Now.Body != Before.Body && Eased < 1.0;

		FTrackPose Pose;
		Pose.Layers[static_cast<int32>(CrowdAssets::ELayer::Body)] = {.Motion = Now.Body, .Beat = BodyBeat(Track, Now.Body, Moves), .Weight = 1.0};
		Pose.Layers[static_cast<int32>(CrowdAssets::ELayer::PreviousBody)] = {.Motion = Before.Body, .Beat = BodyBeat(Track, Before.Body, Moves), .Weight = bIsBodyChanging ? 1.0 - Eased : 0.0};
		ChangeArms(Track, Before, Now, FMath::Min((Beats - Beat) / ArmsChangeBeats, 1.0), Moves, Pose);

		if (Track.bHoldsPhone)
		{
			const FLayerPose& Fading = Pose.Layer(CrowdAssets::ELayer::FadingArms);
			const FLayerPose& Arms = Pose.Layer(CrowdAssets::ELayer::Arms);
			Pose.ScreenLevel = Desk.Filmed * FMath::Max(IsFilming(Arms.Motion) ? Arms.Weight : 0.0, IsFilming(Fading.Motion) ? Fading.Weight : 0.0);
		}

		return Pose;
	}
}

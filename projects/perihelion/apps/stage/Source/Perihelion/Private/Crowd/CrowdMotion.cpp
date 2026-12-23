#include "Crowd/CrowdMotion.h"

#include "Containers/StaticArray.h"
#include "Math/RandomStream.h"

#include "Score.h"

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
		 * The share of tracks that clap in a drop rather than throw their hands up.
		 */
		constexpr double ClapShare = 0.3;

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
					Character.bClaps = Stream.GetFraction() < ClapShare;
					Character.PhaseBeats = Stream.RandRange(0, 7) + Stream.FRandRange(-TimingSpread, TimingSpread);
					Character.Eagerness = Eagerness[Index];
				}
			}

			return Characters;
		}

		/**
		 * What a track decides on a beat of the show, 0 to `ShowBeats - 1`.
		 */
		FDecision Decide(const FTrackCharacter& Track, const int32 Beat, const FCrowdState& Desk)
		{
			const double Energy = FMath::Clamp((Desk.bIsEnergyHeld ? Desk.Energy : MusicEnergy(Beat)) + EagernessReach * (2.0 * Track.Eagerness - 1.0), 0.0, 1.0);
			const int32 Act = Beat / Score::BeatsPerAct;
			const int32 PhraseBeat = Beat % Score::BeatsPerPhrase;
			const bool bIsDrop = PhraseBeat >= Score::BeatsPerPhrase / 2;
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

			if (Track.bHoldsPhone && Energy < PhoneEnergy)
			{
				Decision.Arms = EPerihelionCrowdMotion::PhoneUp;
				Decision.ArmsWeight = 1.0;
			}
			else if (bIsDrop && Energy >= ArmsEnergy)
			{
				Decision.Arms = Track.bClaps ? EPerihelionCrowdMotion::Clap : EPerihelionCrowdMotion::HandsUp;
				Decision.ArmsWeight = 1.0;
			}
			else if (!Desk.bIsEnergyHeld && bActOpensWithFlames[Act] && PhraseBeat < CheerBeats && Energy >= CheerEnergy)
			{
				Decision.Arms = EPerihelionCrowdMotion::Cheer;
				Decision.ArmsWeight = 1.0;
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
	}

	double Excitement(const FTrackPose& Pose)
	{
		const EPerihelionCrowdMotion Body = Pose.Layer(CrowdAssets::ELayer::Body).Motion;
		const FLayerPose& Arms = Pose.Layer(CrowdAssets::ELayer::Arms);
		const double Moved = Body == EPerihelionCrowdMotion::Jump ? 0.75 : Body == EPerihelionCrowdMotion::Bounce ? 0.45 : 0.15;

		return FMath::Min(1.0, Moved + (Arms.Motion == EPerihelionCrowdMotion::PhoneUp ? 0.0 : 0.3 * Arms.Weight));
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
				const TArray<int32>* const Neighbours = Cells.Find(Cell + FIntPoint(Beside % 3 - 1, Beside / 3 - 1));

				for (const int32 Other : Neighbours ? MakeArrayView(*Neighbours) : TConstArrayView<int32>())
				{
					if (const int32 Among = Tracks[Other] - First; Among >= 0 && Among < Count)
					{
						Nearest[Among] = FMath::Min(Nearest[Among], FVector::Dist2D(FVector(Person.Position.X, Person.Position.Z, 0.0), FVector(People[Other].Position.X, People[Other].Position.Z, 0.0)));
					}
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

	FTrackPose PoseAt(const FTrackCharacter& Track, const double ShowSeconds, const FCrowdState& Desk)
	{
		const double Beats = HeardBeats(Track, ShowSeconds);
		const int32 Beat = FMath::Clamp(FMath::FloorToInt32(Beats), 0, ShowBeats - 1);
		const FDecision Now = Decide(Track, Beat, Desk);
		const FDecision Before = Decide(Track, (Beat + ShowBeats - 1) % ShowBeats, Desk);
		const double Eased = FMath::InterpEaseInOut(0.0, 1.0, FMath::Clamp((Beats - Beat) / ChangeBeats, 0.0, 1.0), 2.0);
		const double Moves = Beats + Track.PhaseBeats;
		const bool bIsBodyChanging = Now.Body != Before.Body && Eased < 1.0;
		const bool bAreArmsSwapping = Now.Arms != Before.Arms && Now.ArmsWeight > 0.0 && Before.ArmsWeight > 0.0 && Eased < 1.0;
		const EPerihelionCrowdMotion Arms = Now.ArmsWeight > 0.0 ? Now.Arms : Before.Arms;

		FTrackPose Pose;
		Pose.Layers[static_cast<int32>(CrowdAssets::ELayer::Body)] = {.Motion = Now.Body, .Beat = BodyBeat(Track, Now.Body, Moves), .Weight = 1.0};
		Pose.Layers[static_cast<int32>(CrowdAssets::ELayer::PreviousBody)] = {.Motion = Before.Body, .Beat = BodyBeat(Track, Before.Body, Moves), .Weight = bIsBodyChanging ? 1.0 - Eased : 0.0};
		// Arms swapping one raised motion for another cross over: the new one rises over the old, which keeps its
		// weight until the new one covers it.
		Pose.Layers[static_cast<int32>(CrowdAssets::ELayer::FadingArms)] = {.Motion = Before.Arms, .Beat = Moves, .Weight = bAreArmsSwapping ? Before.ArmsWeight : 0.0};
		Pose.Layers[static_cast<int32>(CrowdAssets::ELayer::Arms)] = {.Motion = Arms, .Beat = Moves, .Weight = bAreArmsSwapping ? Eased * Now.ArmsWeight : FMath::Lerp(Before.ArmsWeight, Now.ArmsWeight, Eased)};
		Pose.ScreenLevel = Track.bHoldsPhone && Arms == EPerihelionCrowdMotion::PhoneUp ? Pose.Layer(CrowdAssets::ELayer::Arms).Weight : 0.0;

		return Pose;
	}
}

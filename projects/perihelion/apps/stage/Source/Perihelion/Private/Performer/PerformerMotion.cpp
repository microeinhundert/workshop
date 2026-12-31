#include "Performer/PerformerMotion.h"

#include "Crowd/CrowdMotion.h"
#include "Score/Music.h"

namespace Perihelion::PerformerMotion
{
	namespace
	{
		/**
		 * The energy the crowd must feel for the performer to throw a hand up in
		 * the cheer: below it, held low from the desk, they keep working the decks.
		 */
		constexpr double CheerEnergy = 0.5;

		/**
		 * How many beats before a drop the performer starts riding a fader, building into it.
		 */
		constexpr double RideBeats = 4.0;

		/**
		 * How many beats the performer looks up to the crowd for as the drop lands.
		 */
		constexpr double LookUpBeats = 2.0;

		/**
		 * The share of a change in which the hand comes into the
		 * way up over the head, and as much in which it leaves it.
		 */
		constexpr double RaiseJoin = 0.2;

		/**
		 * How long the groove takes to run down once the show is over, beats.
		 */
		constexpr double RunDownBeats = 4.0;

		/**
		 * How far the moves have got at a beat, beats: as far as the music, and
		 * slower and slower from the one on where the performer comes to rest.
		 */
		double MovedTo(const double Beat, const TOptional<double>& RestsFrom)
		{
			if (!RestsFrom || Beat <= *RestsFrom)
			{
				return Beat;
			}

			const double Since = FMath::Min(Beat - *RestsFrom, RunDownBeats);

			return *RestsFrom + Since - Since * Since / (2.0 * RunDownBeats);
		}

		/**
		 * The beat a decision last changed at or before a beat of the music:
		 * a whole beat, or the cheer's start or end within the act.
		 */
		double ChangedAt(const FMusic& Music, const double ShowBeat)
		{
			const double ActStart = ShowBeat - Music.MomentAt(ShowBeat).ActBeat;
			double Changed = FMath::FloorToDouble(ShowBeat);

			for (const double Edge : {ActStart + CheerStart, ActStart + CheerEnd})
			{
				Changed = ShowBeat >= Edge ? FMath::Max(Changed, Edge) : Changed;
			}

			return Changed;
		}

		/**
		 * A layer of a move at a beat.
		 */
		FPoseLayer Layer(const EPerihelionPerformerMove Move, const double Beat, const double Weight, const bool bIsMasked)
		{
			return {.Clip = static_cast<int32>(Move), .Beat = Beat, .Weight = Weight, .bIsMasked = bIsMasked};
		}
	}

	FDecision Decide(const FMusic& Music, const double ShowBeat, const FCrowdState& Desk)
	{
		if (const TOptional<double> RestsFrom = CrowdMotion::RestBeat(Music, Desk); RestsFrom && ShowBeat >= *RestsFrom)
		{
			return {};
		}

		const FMusicMoment Moment = Music.MomentAt(ShowBeat);
		const double Energy = CrowdMotion::EnergyAt(Music, Music.WholeBeatAt(ShowBeat), Desk);
		const bool bIsCheer = Music.Act(Moment.Act).bIsCheered && Moment.ActBeat >= CheerStart && Moment.ActBeat < CheerEnd && Energy >= CheerEnergy;

		FDecision Decision;
		Decision.Hands = EPerihelionPerformerMove::NudgeJog;

		if (bIsCheer)
		{
			Decision.Hands = EPerihelionPerformerMove::HandUp;
		}
		else if (Moment.SinceDrop >= -RideBeats && Moment.SinceDrop < 0.0)
		{
			Decision.Hands = EPerihelionPerformerMove::RideFader;
		}

		Decision.bLooksUp = bIsCheer || (Moment.SinceDrop >= 0.0 && Moment.SinceDrop < LookUpBeats);

		return Decision;
	}

	TStaticArray<FPoseLayer, LayerCount> PoseAt(const FMusic& Music, const double ShowSeconds, const FCrowdState& Desk)
	{
		const double Beats = CrowdMotion::BeatAt(Music, ShowSeconds, Desk);
		const TOptional<double> RestsFrom = CrowdMotion::RestBeat(Music, Desk);
		const double Moves = MovedTo(Beats, RestsFrom);
		const double Changed = RestsFrom && Beats >= *RestsFrom ? *RestsFrom : ChangedAt(Music, Beats);
		const FDecision Now = Decide(Music, Beats, Desk);
		const FDecision Before = Changed > 0.0 ? Decide(Music, Changed - UE_KINDA_SMALL_NUMBER, Desk) : Now;
		const double Eased = FMath::InterpEaseInOut(0.0, 1.0, FMath::Clamp((Beats - Changed) / ChangeBeats, 0.0, 1.0), 2.0);
		const bool bAreHandsChanging = Now.Hands != Before.Hands && Eased < 1.0;

		TStaticArray<FPoseLayer, LayerCount> Layers;
		Layers[static_cast<int32>(ELayer::Groove)] = Layer(EPerihelionPerformerMove::Groove, Moves, 1.0, false);
		Layers[static_cast<int32>(ELayer::LookUp)] = Layer(EPerihelionPerformerMove::LookUp, Moves, FMath::Lerp(Before.bLooksUp ? 1.0 : 0.0, Now.bLooksUp ? 1.0 : 0.0, Eased), false);
		Layers[static_cast<int32>(ELayer::FadingHands)] = Layer(Before.Hands, Moves, bAreHandsChanging ? 1.0 : 0.0, true);
		Layers[static_cast<int32>(ELayer::Hands)] = Layer(Now.Hands, Moves, bAreHandsChanging ? Eased : 1.0, true);

		if (bAreHandsChanging && (Now.Hands == EPerihelionPerformerMove::HandUp || Before.Hands == EPerihelionPerformerMove::HandUp))
		{
			// The hand goes up by the way recorded for it, and down the same
			// way: into it out of the first pose, along it, and into the second.
			const double Share = (Beats - Changed) / ChangeBeats;
			const double Way = FMath::SmoothStep(0.0, 1.0, Share);
			const FPoseLayer Raise = Layer(EPerihelionPerformerMove::RaiseHand, Now.Hands == EPerihelionPerformerMove::HandUp ? Way : 1.0 - Way, 1.0, true);
			FPoseLayer& Fading = Layers[static_cast<int32>(ELayer::FadingHands)];
			FPoseLayer& Hands = Layers[static_cast<int32>(ELayer::Hands)];

			if (Share < 0.5)
			{
				Hands = Raise;
				Hands.Weight = FMath::SmoothStep(0.0, RaiseJoin, Share);
			}
			else
			{
				Fading = Raise;
				Hands.Weight = FMath::SmoothStep(1.0 - RaiseJoin, 1.0, Share);
			}
		}

		return Layers;
	}
}

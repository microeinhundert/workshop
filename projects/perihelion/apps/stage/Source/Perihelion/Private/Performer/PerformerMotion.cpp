#include "Performer/PerformerMotion.h"

#include "Crowd/CrowdMotion.h"
#include "Score.h"

namespace Perihelion::PerformerMotion
{
	namespace
	{
		/**
		 * The energy the crowd must feel for the performer to throw a hand up in the cheer: below it, held low from the
		 * desk, they keep working the decks.
		 */
		constexpr double CheerEnergy = 0.5;

		/**
		 * The phrase beat the performer starts riding a fader on, building into the drop.
		 */
		constexpr int32 RideStart = 4;

		/**
		 * The phrase beat the drop lands on, its ninth.
		 */
		constexpr int32 DropBeat = Score::BeatsPerPhrase / 2;

		/**
		 * How many beats the performer looks up to the crowd for as the drop lands.
		 */
		constexpr int32 LookUpBeats = 2;

		/**
		 * The share of a change in which the hand comes into the way up over the head, and as much in which it leaves
		 * it.
		 */
		constexpr double RaiseJoin = 0.2;

		/**
		 * The beat a decision last changed at or before a show beat: a whole beat, or the cheer's start or end within
		 * the act.
		 */
		double ChangedAt(const double ShowBeat)
		{
			const double ActStart = FMath::FloorToDouble(ShowBeat / Score::BeatsPerAct) * Score::BeatsPerAct;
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

	FDecision Decide(const double ShowBeat, const FCrowdState& Desk)
	{
		const int32 Beat = FMath::FloorToInt32(ShowBeat);
		const int32 Act = Beat / Score::BeatsPerAct;
		const double ActBeat = ShowBeat - Act * Score::BeatsPerAct;
		const int32 PhraseBeat = Beat % Score::BeatsPerPhrase;
		const double Energy = Desk.bIsEnergyHeld ? Desk.Energy : CrowdMotion::MusicEnergy(Beat);
		const bool bIsCheer = Act != 1 && ActBeat >= CheerStart && ActBeat < CheerEnd && Energy >= CheerEnergy;

		FDecision Decision;
		Decision.Hands = EPerihelionPerformerMove::NudgeJog;

		if (bIsCheer)
		{
			Decision.Hands = EPerihelionPerformerMove::HandUp;
		}
		else if (PhraseBeat >= RideStart && PhraseBeat < DropBeat)
		{
			Decision.Hands = EPerihelionPerformerMove::RideFader;
		}

		Decision.bLooksUp = bIsCheer || (PhraseBeat >= DropBeat && PhraseBeat < DropBeat + LookUpBeats);

		return Decision;
	}

	TStaticArray<FPoseLayer, LayerCount> PoseAt(const double ShowSeconds, const FCrowdState& Desk)
	{
		const double Beats = FMath::Fmod(ShowSeconds + Score::LoopSeconds, Score::LoopSeconds) * Score::Tempo / 60.0;
		const double Changed = ChangedAt(Beats);
		const FDecision Now = Decide(Beats, Desk);
		const FDecision Before = Changed > 0.0 ? Decide(Changed - UE_KINDA_SMALL_NUMBER, Desk) : Now;
		const double Eased = FMath::InterpEaseInOut(0.0, 1.0, FMath::Clamp((Beats - Changed) / ChangeBeats, 0.0, 1.0), 2.0);
		const bool bAreHandsChanging = Now.Hands != Before.Hands && Eased < 1.0;

		TStaticArray<FPoseLayer, LayerCount> Layers;
		Layers[static_cast<int32>(ELayer::Groove)] = Layer(EPerihelionPerformerMove::Groove, Beats, 1.0, false);
		Layers[static_cast<int32>(ELayer::LookUp)] = Layer(EPerihelionPerformerMove::LookUp, Beats, FMath::Lerp(Before.bLooksUp ? 1.0 : 0.0, Now.bLooksUp ? 1.0 : 0.0, Eased), false);
		Layers[static_cast<int32>(ELayer::FadingHands)] = Layer(Before.Hands, Beats, bAreHandsChanging ? 1.0 : 0.0, true);
		Layers[static_cast<int32>(ELayer::Hands)] = Layer(Now.Hands, Beats, bAreHandsChanging ? Eased : 1.0, true);

		if (bAreHandsChanging && (Now.Hands == EPerihelionPerformerMove::HandUp || Before.Hands == EPerihelionPerformerMove::HandUp))
		{
			// The hand goes up by the way recorded for it, and down the same way: into it out of the first pose, along
			// it, and into the second.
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

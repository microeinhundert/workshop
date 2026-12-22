#include "Score/Phrasing.h"

#include "Score.h"
#include "Score/Envelope.h"
#include "Score/ScoreSteps.h"

namespace Perihelion::Score
{
	namespace
	{
		/**
		 * The beats the cue takes to fade up, the beat it starts fading out on and the beat it ends.
		 */
		constexpr double CueFadeUpBeats = 1.35;
		constexpr double CueFadeOutBeat = 6.85;
		constexpr double CueBeats = BeatsPerPhrase / 2.0;

		/**
		 * The beats the heads a cue takes have to reach their marks, in the dark before it.
		 */
		constexpr double MarkBeats = 6.0;

		/**
		 * The beats from before a cue until just into it that the rows it does not take leave the stage over.
		 */
		constexpr double ClearStart = -2.5;
		constexpr double ClearEnd = 0.5;

		/**
		 * The beats a cue's heads ease back out of its position over, into the next phrase.
		 */
		constexpr double LeaveBeats = 2.0 * BeatsPerBar;

		/**
		 * The beats the light crosses over before an act's end, and the beats the heads take after it.
		 */
		constexpr double ActCrossBeats = BeatsPerBar;
		constexpr double ActAimBeats = 2.0 * BeatsPerBar;

		/**
		 * The act of the hits, the drop, and the beat it falls on.
		 */
		constexpr int32 DropAct = 3;
		constexpr double DropBeat = DropAct * BeatsPerAct;

		/**
		 * The beats between two hits, the beats a hit holds and the beat it has rung out by.
		 */
		constexpr double HitSpacing = BeatsPerPhrase / 2.0;
		constexpr double HitHoldBeats = 0.32;
		constexpr double HitEndBeat = 1.6;

		/**
		 * The breath before the drop: the light it leaves, the beats before the drop it sinks between, and the beats
		 * after it that the rig takes to come back.
		 */
		constexpr double BreathLevel = 0.35;
		constexpr double BreathStart = 3.0;
		constexpr double BreathLowest = 0.5;
		constexpr double BreathBack = 1.0;
	}

	double CueLevelAt(const double CueBeat)
	{
		return Envelope::SoftFade(CueBeat, 0.0, CueFadeUpBeats) * (1.0 - Envelope::SoftFade(CueBeat, CueFadeOutBeat, CueBeats));
	}

	FCueTiming CueTimingOf(const FShowState& State)
	{
		const FCueState& Cue = State.Cue;

		if (!Cue.bIsMarked)
		{
			return FCueTiming{.Clear = Cue.Level, .Aim = Cue.Level};
		}

		const TConstArrayView<FAnswerCue> Answers = AnswerCues();
		const int32 Phrase = State.Clock.Phrase;
		// Under the cue's full light, the heads it took come back onto their look's level and the next one's go off
		// theirs.
		const double Handover = Envelope::SoftFade(Cue.Beat, BeatsPerBar, CueFadeOutBeat);

		return FCueTiming{
			.Standby = 1.0 - Handover,
			.Next = Answers[(Phrase + 1) % Answers.Num()].Focus,
			.NextStandby = Handover,
			.Clear = Cue.Beat < CueFadeUpBeats ? Envelope::SoftFade(Cue.Beat, ClearStart, ClearEnd) : 0.0,
			.Aim = Envelope::SoftFade(Cue.Beat, -MarkBeats, 0.0),
			.Last = Answers[(Phrase + Answers.Num() - 1) % Answers.Num()].Focus,
			.LastAim = 1.0 - Envelope::SoftFade(State.Clock.PhraseBeat, 0.0, LeaveBeats),
		};
	}

	FActChange ActChangeAt(const FShowClock& Clock)
	{
		const double ActBeat = FMath::Fmod(Clock.Beat, static_cast<double>(BeatsPerAct));

		if (ActBeat > BeatsPerAct - ActCrossBeats)
		{
			return FActChange{.Leaving = Clock.Act, .Entering = (Clock.Act + 1) % ActCount, .Light = Envelope::SoftFade(ActBeat, BeatsPerAct - ActCrossBeats, BeatsPerAct), .Aim = 0.0};
		}

		if (ActBeat < ActAimBeats)
		{
			return FActChange{.Leaving = (Clock.Act + ActCount - 1) % ActCount, .Entering = Clock.Act, .Light = 1.0, .Aim = Envelope::SoftFade(ActBeat, 0.0, ActAimBeats)};
		}

		return FActChange{.Leaving = Clock.Act, .Entering = Clock.Act};
	}

	FActChange ActChangeOf(const FShowState& State)
	{
		return State.bIsActHeld ? FActChange{.Leaving = State.Clock.Act, .Entering = State.Clock.Act} : ActChangeAt(State.Clock);
	}

	double HitAt(const double Beat)
	{
		const double SinceDrop = Beat - DropBeat;

		if (SinceDrop < 0.0 || SinceDrop >= BeatsPerAct)
		{
			return 0.0;
		}

		return 1.0 - Envelope::SoftFade(FMath::Fmod(SinceDrop, HitSpacing), HitHoldBeats, HitEndBeat);
	}

	double BreathBeforeDrop(const double Beat)
	{
		const double Sunk = Beat < DropBeat ? Envelope::SoftFade(Beat, DropBeat - BreathStart, DropBeat - BreathLowest) : 1.0 - Envelope::SoftFade(Beat, DropBeat, DropBeat + BreathBack);

		return FMath::Lerp(1.0, BreathLevel, Sunk);
	}
}

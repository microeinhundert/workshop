#include "Score.h"

#include "Score/Envelope.h"
#include "Score/ScoreSteps.h"

namespace Perihelion::Score
{
	namespace
	{
		/**
		 * A formation of a flown bank: the heights, metres, at the bay boundaries 0, 10, 20 and 30 m out from the
		 * centre line.
		 */
		using FFormation = double[4];

		/**
		 * The crown: a bank that falls evenly from the centre line out.
		 */
		constexpr FFormation Crown = {1.98, 0.66, -0.66, -1.98};

		/**
		 * The fold: a bank that rises and falls bay by bay, a zigzag.
		 */
		constexpr FFormation Fold = {-1.32, 1.32, -1.32, 1.32};

		/**
		 * Each bank starts its change of formation this many beats after the bank in front of it.
		 */
		constexpr double BankDelayBeats = 1.25;

		/**
		 * The beats the hoists take to reach their speed and to stop: 2.3 s, so a truss with its load starts and
		 * settles without a swing.
		 */
		constexpr double HoistRampBeats = 5.0;

		/**
		 * The beats the baffles' lighter hoist takes for the same: 1.4 s, so a phrase is enough to lower them at a
		 * hoist's speed.
		 */
		constexpr double BafflesRampBeats = 3.0;

		/**
		 * The width of a bay, metres.
		 */
		constexpr double BayWidth = 10.0;

		/**
		 * Where the hall's floor starts to rise toward the back wall (`VenueLayout::RakeStart`).
		 */
		constexpr double RakeStartZ = 49.0;

		/**
		 * How far the floor rises from there, metres a metre (`VenueLayout::RakeSlope`).
		 */
		constexpr double RakeSlope = 0.076;

		/**
		 * How far over the floor a batten hangs at its low trim, metres.
		 */
		constexpr double LowTrimClearance = 5.298;

		/**
		 * How far down the way to its low trim the score flies a batten: halfway, as far as a chain hoist gets in the
		 * half act each way takes.
		 */
		constexpr double DeepestTravel = 0.5;

		/**
		 * How much of a formation's relief a batten keeps at its low trim: 70 %.
		 */
		constexpr double LowRelief = 0.7;

		/**
		 * The height the rails rise and fall about, metres.
		 */
		constexpr double RailRestHeight = 17.6;

		/**
		 * How far the rails travel from that height either way, metres.
		 */
		constexpr double RailTravel = 1.45;

		/**
		 * How far the rails rock either way, degrees.
		 */
		constexpr double RailTilt = 5.4431;

		/**
		 * The beats one rise and fall takes: two acts, which a chain hoist follows.
		 */
		constexpr double RailPeriodBeats = 2.0 * BeatsPerAct;

		/**
		 * How far a move down between two beats and back up between two later ones stands, 0 to 1.
		 */
		double DownAndBack(const double Beat, const double Down, const double DownEnd, const double Back, const double BackEnd)
		{
			return Envelope::EvenMove(Beat, Down, DownEnd, HoistRampBeats) * (1.0 - Envelope::EvenMove(Beat, Back, BackEnd, HoistRampBeats));
		}

		/**
		 * How far a bank's battens have travelled down toward the audience at a beat, 0 to 1.
		 */
		double TravelAt(const double Beat, const int32 Bank)
		{
			// Two moves down, each over an act and back up over the next: a cascade from the rear bank forward through
			// the breakdown, and a gather from the front back into the finale.
			const double FromRear = FlownBankCount - 1 - Bank;
			const double Cascade = DownAndBack(Beat, 30.0 + FromRear, 60.0 + FromRear, 63.0 + FromRear, 93.0 + FromRear);
			const double Gather = DownAndBack(Beat, 124.0 + Bank, 154.0 + Bank, 158.0 + FromRear, 188.0 + FromRear);

			return DeepestTravel * FMath::Max(Cascade, Gather);
		}

		/**
		 * How far a bank stands in the fold, 0 (the crown) to 1: into it over the drop and back out over the opening,
		 * while the battens hold their trim.
		 */
		double FoldAt(const double Beat, const int32 Bank)
		{
			const double Delay = Bank * BankDelayBeats;

			return Beat < 2.0 * BeatsPerAct ? 1.0 - Envelope::EvenMove(Beat, Delay, Delay + 26.0, HoistRampBeats) : Envelope::EvenMove(Beat, 97.0 + Delay, 119.25 + Delay, HoistRampBeats);
		}
	}

	FTrussState FlownAt(const double Beat, const FFlownBatten& Batten)
	{
		const double Folded = FoldAt(Beat, Batten.Bank);
		const int32 Bay = FMath::FloorToInt32(Batten.Offset / BayWidth);
		const double Inner = FMath::Lerp(Crown[Bay], Fold[Bay], Folded);
		const double Outer = FMath::Lerp(Crown[Bay + 1], Fold[Bay + 1], Folded);

		const double Travel = TravelAt(Beat, Batten.Bank);
		const double HighTrim = 14.85 + Batten.Bank * 0.35;
		const double LowTrim = FMath::Max(0.0, Batten.Position.Z + 0.56 - RakeStartZ) * RakeSlope + LowTrimClearance;
		const double Relief = FMath::Lerp(1.0, LowRelief, Travel);

		FTrussState State;
		State.Height = FMath::Lerp(HighTrim, LowTrim, Travel) + Relief * (Inner + Outer) * 0.5;
		State.Tilt = Batten.Side * FMath::RadiansToDegrees(FMath::Atan(Relief * (Outer - Inner) / BayWidth));
		State.Travel = Travel;

		return State;
	}

	double BafflesDownAt(const double Beat)
	{
		// Down over the drop's last phrase, in on the finale's first beat, and up again over the opening's first
		// phrase.
		constexpr double FinaleBeat = 4.0 * BeatsPerAct;
		const double Down = Envelope::EvenMove(Beat, FinaleBeat - BeatsPerPhrase, FinaleBeat, BafflesRampBeats);
		const double Up = Envelope::EvenMove(Beat, 0.0, BeatsPerPhrase, BafflesRampBeats);

		return Beat < BeatsPerPhrase ? 1.0 - Up : Down;
	}

	FTrussState RailAt(const double Beat, const FRail& Rail)
	{
		// The rails rise and fall in a wave from the centre out, and rock in a wave from the audience's left.
		const double Angle = Envelope::TurnAt(Beat, RailPeriodBeats);

		FTrussState State;
		State.Height = RailRestHeight + RailTravel * FMath::Sin(Angle + FMath::Abs(Rail.Index - 3) * 0.95);
		State.Tilt = RailTilt * FMath::Sin(Angle + Rail.Index);

		return State;
	}
}

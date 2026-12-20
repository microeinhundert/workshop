#include "Score.h"

#include "Score/Envelope.h"

namespace Perihelion::Score
{
	namespace
	{
		/** A formation of a flown bank: the heights, metres, at the bay boundaries 0, 10, 20 and 30 m out from the centre line. */
		using FFormation = double[4];

		constexpr FFormation Crown = {3.6, 1.2, -1.2, -3.6};
		constexpr FFormation Fold = {-2.4, 2.4, -2.4, 2.4};
		constexpr FFormation Arch = {2.6, 2.6, 0.6, -3.4};

		/** The formation each phrase flies, and whether it is flown upside down (-1). */
		constexpr const FFormation* PhraseFormations[] = {&Crown, &Fold, &Arch, &Fold, &Crown, &Arch, &Fold, &Crown, &Fold, &Arch, &Fold, &Crown};
		constexpr double PhraseSigns[] = {1, 1, -1, -1, -1, 1, 1, 1, -1, -1, 1, -1};
		constexpr int32 FormationCount = UE_ARRAY_COUNT(PhraseFormations);

		/** Each bank starts its move this many beats after the bank in front of it. */
		constexpr double BankDelayBeats = 1.25;

		/** A formation holds for the first third of its phrase and blends into the next one over the rest. */
		constexpr double FormationHold = 0.32;

		/** The width of a bay, metres. */
		constexpr double BayWidth = 10.0;

		/** The hall floor rises .076 m per metre beyond 49 m from the wall; a batten's low trim keeps 5.3 m over it. */
		constexpr double RakeStartZ = 49.0;
		constexpr double RakeSlope = 0.076;
		constexpr double LowTrimClearance = 4.29 + 0.28 * 3.6;

		/** How much of a formation's relief a batten keeps at its low trim. */
		constexpr double LowRelief = 1.0 - 0.72;

		/** The rails' rest height and travel, metres, and the tilt they rock by, degrees (5.44°). */
		constexpr double RailRestHeight = 17.6;
		constexpr double RailTravel = 1.45;
		constexpr double RailTilt = 0.095 * 180.0 / UE_DOUBLE_PI;

		/** The height a formation gives a boundary of the bays, flown as the phrase's sign says. */
		double FormationHeight(const int32 Phrase, const int32 Boundary)
		{
			return PhraseSigns[Phrase] * (*PhraseFormations[Phrase])[Boundary];
		}

		/** How far a bank's battens have travelled down toward the audience at a beat, 0 to 1. */
		double TravelAt(const double Beat, const int32 Bank)
		{
			// Three moves down: a cascade from the rear bank forward (beats 32 to 64), a shallow ripple from the front back (87 to 112) and a gather from the front back (144 to 190).
			const double CascadeDelay = 3 - Bank;
			const double Cascade = Envelope::SoftFade(Beat, 32 + CascadeDelay, 44 + CascadeDelay) * (1 - Envelope::SoftFade(Beat, 50 + CascadeDelay, 61 + CascadeDelay));
			const double Gather = Envelope::SoftFade(Beat, 144 + Bank * 1.6, 160 + Bank * 1.6) * (1 - Envelope::SoftFade(Beat, 170 + (3 - Bank) * 1.35, 186 + (3 - Bank) * 1.35));
			const double RippleBeat = Beat - 87 - Bank * 2;
			const double Ripple = 0.38 * Envelope::SoftFade(RippleBeat, 0, 9) * (1 - Envelope::SoftFade(RippleBeat, 10, 19));

			return FMath::Max3(Cascade, Gather, Ripple);
		}
	}

	FTrussState FlownAt(const double Beat, const FFlownBatten& Batten)
	{
		const double LoopBeats = LoopSeconds * Tempo / 60.0;
		const double Cycle = FMath::Fmod(Beat - Batten.Bank * BankDelayBeats + LoopBeats, LoopBeats) / BeatsPerPhrase;
		const int32 Phrase = FMath::Clamp(FMath::FloorToInt32(Cycle), 0, FormationCount - 1);
		const int32 NextPhrase = (Phrase + 1) % FormationCount;
		const double Blend = Envelope::SoftFade(Cycle - Phrase, FormationHold, 1.0);
		const int32 Bay = FMath::FloorToInt32(Batten.Offset / BayWidth);
		const double Inner = FMath::Lerp(FormationHeight(Phrase, Bay), FormationHeight(NextPhrase, Bay), Blend);
		const double Outer = FMath::Lerp(FormationHeight(Phrase, Bay + 1), FormationHeight(NextPhrase, Bay + 1), Blend);

		const double Travel = TravelAt(Beat, Batten.Bank);
		const double HighTrim = 14.85 + Batten.Bank * 0.35 + 0.48 * FMath::Sin(Beat * UE_DOUBLE_TWO_PI / BeatsPerAct - Batten.Bank * UE_DOUBLE_HALF_PI);
		const double LowTrim = FMath::Max(0.0, Batten.Position.Z + 0.56 - RakeStartZ) * RakeSlope + LowTrimClearance;
		const double Relief = FMath::Lerp(1.0, LowRelief, Travel);

		FTrussState State;
		State.Height = FMath::Lerp(HighTrim, LowTrim, Travel) + Relief * (Inner + Outer) * 0.5;
		State.Tilt = Batten.Side * FMath::RadiansToDegrees(FMath::Atan(Relief * (Outer - Inner) / BayWidth));
		State.Travel = Travel;

		return State;
	}

	FTrussState RailAt(const double Beat, const FRail& Rail)
	{
		// The rails rise and fall in a wave from the centre out, and rock in a wave from the audience's left.
		const double Angle = Beat * 0.196;

		FTrussState State;
		State.Height = RailRestHeight + RailTravel * FMath::Sin(Angle + FMath::Abs(Rail.Index - 3) * 0.95);
		State.Tilt = RailTilt * FMath::Sin(Angle + Rail.Index);

		return State;
	}
}

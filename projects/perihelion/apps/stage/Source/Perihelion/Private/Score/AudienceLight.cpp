#include "Score/AudienceLight.h"

#include "Score.h"
#include "Score/Envelope.h"

namespace Perihelion::Score
{
	namespace
	{
		/**
		 * The level the audience is washed at, 0 to 1 of a head's full output: some 70 lx on the faces of the first
		 * forty metres.
		 */
		constexpr double WashLevel = 0.08;

		/**
		 * The flown banks that light it, counted from the stage: the two that throw toward the back of the hall, onto
		 * faces rather than backs.
		 */
		constexpr int32 WashBanks = 2;

		/**
		 * The phrases whose cues they light it under: the opening's first and the build's. The drop keeps its flown
		 * fans.
		 */
		constexpr int32 WashPhrases[] = {0, 4};

		/**
		 * The beats of the phrase the front bank's light leaves its look over.
		 */
		constexpr double LeaveStart = 3.0;

		/**
		 * The beat its light is gone by, and its heads start for the audience.
		 */
		constexpr double LeaveEnd = 4.5;

		/**
		 * The beat they have turned by.
		 */
		constexpr double AimEnd = 9.5;

		/**
		 * The beats the wash takes to come up.
		 */
		constexpr double RiseBeats = 1.5;

		/**
		 * The beat of the phrase it starts sinking on.
		 */
		constexpr double SinkStart = 14.0;

		/**
		 * The beats the second bank follows the first by.
		 */
		constexpr double BankDelay = 0.5;

		/**
		 * The beat of the next phrase the heads are back on their look by, having gone there in black.
		 */
		constexpr double ReturnEnd = 5.0;

		/**
		 * The beats their look's light then takes to come back.
		 */
		constexpr double BackBeats = 1.5;

		/**
		 * How far down over the audience a head points for every metre toward the back of the hall.
		 */
		constexpr double Downward = 1.25;

		/**
		 * The beats from the start of a phrase whose cue the audience is lit under to a moment of the show, up to the
		 * end of the phrase after it; none at any other moment.
		 */
		TOptional<double> SinceWashPhrase(const double Beat)
		{
			for (const int32 Phrase : WashPhrases)
			{
				if (const double Since = Beat - Phrase * BeatsPerPhrase; Since >= 0.0 && Since < 2.0 * BeatsPerPhrase)
				{
					return Since;
				}
			}

			return {};
		}
	}

	FVector AudienceFocus(const FRigFixture& Fixture)
	{
		// Neighbours lean apart, so their pools run into one another and leave no lane dark.
		return FVector(0.12 * Fixture.Cell, -Downward, 1.0);
	}

	FAudienceLight AudienceLightAt(const FShowState& State, const FRigFixture& Fixture)
	{
		const TOptional<int32> Bank = RigLayout::FlownBank(Fixture.Group);
		const TOptional<double> Since = SinceWashPhrase(State.Clock.Beat);

		if (!Bank.IsSet() || *Bank >= WashBanks || !Since.IsSet())
		{
			return FAudienceLight();
		}

		const double Beat = *Since - *Bank * BankDelay;
		// Every second head, counted along the batten from its outer end.
		const bool bIsWashing = FMath::RoundToInt32(3.5 + Fixture.Cell) % 2 == 0;

		return FAudienceLight{
			.Away = Envelope::SoftFade(Beat, LeaveStart, LeaveEnd) * (1.0 - Envelope::SoftFade(Beat, BeatsPerPhrase + ReturnEnd, BeatsPerPhrase + ReturnEnd + BackBeats)),
			.Aim = Envelope::SoftFade(Beat, LeaveEnd, AimEnd) * (1.0 - Envelope::SoftFade(Beat, BeatsPerPhrase, BeatsPerPhrase + ReturnEnd)),
			.Level = bIsWashing ? WashLevel * Envelope::SoftFade(Beat, AimEnd, AimEnd + RiseBeats) * (1.0 - Envelope::SoftFade(Beat, SinkStart, BeatsPerPhrase - BankDelay)) : 0.0,
		};
	}
}

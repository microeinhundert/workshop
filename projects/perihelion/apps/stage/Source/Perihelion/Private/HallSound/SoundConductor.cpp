#include "HallSound/SoundConductor.h"

#include "Logging/StructuredLog.h"

#include "HallSound/HallSoundComponent.h"
#include "Stage/Desk.h"
#include "Stage/ShowMoment.h"
#include "Stage/StageLog.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The most of a frame that counts as waiting, seconds: a frame that took long, as the first does, held up the
		 * game and not the sound.
		 */
		constexpr double LongestWait = 0.1;
	}

	FSoundConductor::FSoundConductor(UPerihelionHallSoundComponent& Sound, const TConstArrayView<FSoundCue> Cues) : Sound(&Sound)
	{
		Sound.Lay(Cues);
	}

	double FSoundConductor::Follow(const FDesk& Desk, const double WorldSeconds)
	{
		if (!Sound.IsValid())
		{
			return WorldSeconds;
		}

		const FShowMoment Moment = Desk.Now();
		const bool bIsMoving = Desk.IsShowMoving();
		const bool bHasJumped = Desk.Jumps() != Jumps;
		Jumps = Desk.Jumps();

		// The run is left to ring out where the show moves on past the opening's last beats.
		if (bIsPlaying && (bHasJumped || !bIsMoving))
		{
			Sound->Silence();
			bIsPlaying = false;
		}

		if (!bIsPlaying && bIsMoving && Moment.OpeningSeconds)
		{
			Sound->Play(Moment.Position());
			bIsPlaying = true;
			bIsGivenUp = false;
			LastHeard.Reset();
			Waited = 0.0;
		}

		return bIsPlaying && !bIsGivenUp && Moment.IsOpening() ? StepWithSound(Moment.Position(), WorldSeconds) : WorldSeconds;
	}

	double FSoundConductor::StepWithSound(const double Light, const double WorldSeconds)
	{
		const TOptional<double> Heard = Sound->Heard();
		const bool bIsFirst = Heard && !LastHeard;
		const bool bIsNew = bIsFirst || (Heard && *Heard > *LastHeard);
		Waited = bIsNew ? 0.0 : Waited + FMath::Min(WorldSeconds, LongestWait);
		LastHeard = Heard;

		if (Waited > PatienceSeconds)
		{
			UE_LOGFMT(LogPerihelionStage, Warning, "The opening's sound is not heard, so it plays on without.");
			Sound->Silence();
			bIsGivenUp = true;

			return WorldSeconds;
		}

		if (!Heard)
		{
			return 0.0;
		}

		// The light stood still until now, so there is no movement of its own to keep smooth.
		return bIsFirst ? FMath::Max(*Heard - Light, 0.0) : StepToward(*Heard, Light, WorldSeconds);
	}

	double FSoundConductor::StepToward(const double Heard, const double Light, const double WorldSeconds)
	{
		const double Off = Heard - (Light + WorldSeconds);

		return FMath::Max(WorldSeconds + (FMath::Abs(Off) > JumpsFrom ? Off : CorrectsBy * Off), 0.0);
	}
}

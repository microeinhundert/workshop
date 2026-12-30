#include "HallSound/SoundConductor.h"

#include "Logging/StructuredLog.h"

#include "HallSound/HallSoundComponent.h"
#include "OpeningSound.h"
#include "Stage/Desk.h"
#include "Stage/ShowMoment.h"
#include "Stage/StageLog.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The most of a frame that counts as waiting, seconds: a frame that
		 * took long, as the first does, held up the game and not the sound.
		 */
		constexpr double LongestWait = 0.1;
	}

	FSoundConductor::FSoundConductor(UPerihelionHallSoundComponent& Sound, const TConstArrayView<FSoundCue> Cues, const TOptional<int32> Port, TSharedPtr<const FSoundClip> Answer) : Sound(&Sound), Voice(Port), Answer(MoveTemp(Answer))
	{
		Sound.Lay(Cues);

		if (const TOptional<int32> Rate = Sound.Rate(); Rate && this->Answer)
		{
			this->Answer = SoundClips::AtRate(this->Answer.ToSharedRef(), *Rate);
		}
	}

	void FSoundConductor::Announce(const FStringView Id)
	{
		if (const TOptional<int32> Rate = Sound.IsValid() ? Sound->Rate() : TOptional<int32>())
		{
			Voice.Announce(Id, *Rate);
			bIsAnnounced = true;
		}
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
		if (!State.IsType<FSilent>() && (bHasJumped || !bIsMoving))
		{
			Sound->Silence();
			State.Emplace<FSilent>();
		}

		if (bHasJumped)
		{
			// What was spoken in the show before is not heard in this one, and no skip or jump is survived by a voice.
			Sound->Lift();
			bIsAnswerLaid = false;

			if (!bIsAnnounced)
			{
				Voice.Drop();
			}
		}

		bIsAnnounced = false;

		// Before a run that no announcement goes with starts, so a moment sounds the same played to and jumped to.
		LayAnswer();

		if (State.IsType<FSilent>() && bIsMoving && Moment.OpeningSeconds)
		{
			Sound->Play(Moment.Position());
			State.Emplace<FWaiting>();
		}

		if (const TOptional<int32> Rate = Sound->Rate(); Rate && Moment.OpeningSeconds)
		{
			// Asked every frame, while the sound is heard too: a part is ready whenever its fetch and its task end.
			if (const TArray<FSoundCue> Spoken = Voice.Due(Sound->Reachable().Get(Moment.Position()), *Rate); !Spoken.IsEmpty())
			{
				Sound->LayOver(Spoken);
			}

			LayAnswer();
		}

		const bool bIsFollowed = State.IsType<FWaiting>() || State.IsType<FHeard>();

		return bIsFollowed && Moment.IsOpening() ? StepWithSound(Moment.Position(), WorldSeconds) : WorldSeconds;
	}

	void FSoundConductor::LayAnswer()
	{
		if (Answer && !bIsAnswerLaid && !Voice.AwaitsWelcome())
		{
			Sound->LayOver({FSoundCue{.Clip = Answer.ToSharedRef(), .Seconds = OpeningSound::AnswerAt(Voice.SpokenUntil()), .Gain = static_cast<float>(OpeningSound::Level)}});
			bIsAnswerLaid = true;
		}
	}

	double FSoundConductor::StepWithSound(const double Light, const double WorldSeconds)
	{
		const TOptional<double> Heard = Sound->Heard();
		const FHeard* const Last = State.TryGet<FHeard>();
		const bool bIsFirst = Heard.IsSet() && Last == nullptr;
		const bool bIsNew = bIsFirst || (Heard && *Heard > Last->Moment);
		const double WaitedBefore = Last != nullptr ? Last->Waited : State.Get<FWaiting>().Seconds;
		const double Waited = bIsNew ? 0.0 : WaitedBefore + FMath::Min(WorldSeconds, LongestWait);

		if (Waited > PatienceSeconds)
		{
			UE_LOGFMT(LogPerihelionStage, Warning, "The opening's sound is not heard, so it plays on without.");
			Sound->Silence();
			State.Emplace<FGivenUp>();

			return WorldSeconds;
		}

		if (!Heard)
		{
			State.Emplace<FWaiting>(FWaiting{.Seconds = Waited});

			return 0.0;
		}

		State.Emplace<FHeard>(FHeard{.Moment = *Heard, .Waited = Waited});

		// The light stood still until now, so there is no movement of its own to keep smooth.
		return bIsFirst ? FMath::Max(*Heard - Light, 0.0) : StepToward(*Heard, Light, WorldSeconds);
	}

	double FSoundConductor::StepToward(const double Heard, const double Light, const double WorldSeconds)
	{
		const double Off = Heard - (Light + WorldSeconds);

		return FMath::Max(WorldSeconds + (FMath::Abs(Off) > JumpsFrom ? Off : CorrectsBy * Off), 0.0);
	}
}

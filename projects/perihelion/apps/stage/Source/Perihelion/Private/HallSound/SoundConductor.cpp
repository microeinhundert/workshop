#include "HallSound/SoundConductor.h"

#include "Logging/StructuredLog.h"

#include "HallSound/HallSoundComponent.h"
#include "OpeningSound.h"
#include "Score/Opening.h"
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

		/**
		 * A moment on the sound's clock, seconds: the opening's, on which the show starts where the opening ends.
		 */
		double OnSoundClock(const FShowMoment& Moment)
		{
			return Moment.IsOpening() ? *Moment.OpeningSeconds : Opening::LengthSeconds + Moment.Seconds;
		}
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

	void FSoundConductor::PlayTrack(TSharedPtr<const FSoundClip> Clip)
	{
		Track = MoveTemp(Clip);
	}

	double FSoundConductor::Follow(const FDesk& Desk, const double WorldSeconds)
	{
		if (!Sound.IsValid())
		{
			return WorldSeconds;
		}

		const FShowMoment Moment = Desk.Now();
		const double Stands = OnSoundClock(Moment);
		const bool bHasJumped = Desk.Jumps() != Jumps;
		// A show that goes round begins again without a jump.
		const bool bIsAnew = bHasJumped || Stands < Stood;
		Jumps = Desk.Jumps();
		Stood = Stands;

		// The run is left to ring out where the show moves on past the opening's last beats.
		if (bIsAnew || !Desk.IsShowMoving())
		{
			EndRun();
		}

		if (bHasJumped)
		{
			// What was spoken in the show before is not heard in this one, and no skip or jump is survived by a voice.
			Sound->Lift();
			Said.Reset();
			bIsAnswerLaid = false;

			if (!bIsAnnounced)
			{
				Voice.Drop();
			}
		}

		bIsAnnounced = false;

		if (const TSharedPtr<const FSoundClip> Wanted = Desk.Rate() == 1.0 ? Track : nullptr; Wanted != Sounding)
		{
			Sounding = Wanted;
			ChangeTrack(Moment);
		}

		if (Moment.OpeningSeconds)
		{
			// Before a run that no announcement goes with starts, so a moment sounds the same played to and jumped to.
			LayAnswer();
		}

		if (State.IsType<FSilent>() && Desk.IsShowMoving())
		{
			StartRun(Moment);
		}

		if (Moment.OpeningSeconds)
		{
			LayVoice(Moment);
		}

		const bool bIsFollowed = State.IsType<FWaiting>() || State.IsType<FHeard>();

		return bIsFollowed && (Moment.IsOpening() || Sounding) ? StepWithSound(Stands, WorldSeconds) : WorldSeconds;
	}

	void FSoundConductor::EndRun()
	{
		if (!State.IsType<FSilent>())
		{
			Sound->Silence();
			State.Emplace<FSilent>();
		}
	}

	void FSoundConductor::StartRun(const FShowMoment& Moment)
	{
		if (Moment.OpeningSeconds)
		{
			LayAllOver();
			Sound->Play(OnSoundClock(Moment));
		}
		else if (Sounding)
		{
			Sound->PlayAlone(TrackCue(), OnSoundClock(Moment));
		}
		else
		{
			return;
		}

		State.Emplace<FWaiting>();
	}

	void FSoundConductor::ChangeTrack(const FShowMoment& Moment)
	{
		const TOptional<double> Reachable = Sound->Reachable();

		if (Moment.IsOpening() && Reachable && *Reachable <= Opening::LengthSeconds)
		{
			LayAllOver();
		}
		else
		{
			EndRun();
		}
	}

	TArray<FSoundCue> FSoundConductor::TrackCue() const
	{
		return Sounding ? TArray<FSoundCue>{{.Clip = Sounding.ToSharedRef(), .Seconds = Opening::LengthSeconds, .Gain = TrackGain}} : TArray<FSoundCue>();
	}

	void FSoundConductor::LayOver(const TConstArrayView<FSoundCue> Cues)
	{
		Said.Append(Cues);
		Sound->LayOver(Cues);
	}

	void FSoundConductor::LayAllOver()
	{
		TArray<FSoundCue> All = Said;
		All.Append(TrackCue());
		Sound->Lift();
		Sound->LayOver(All);
	}

	void FSoundConductor::LayVoice(const FShowMoment& Moment)
	{
		const TOptional<int32> Rate = Sound->Rate();

		if (!Rate)
		{
			return;
		}

		// Asked every frame, while the sound is heard too: a part is ready whenever its fetch and its task end.
		if (const TArray<FSoundCue> Spoken = Voice.Due(Sound->Reachable().Get(OnSoundClock(Moment)), *Rate); !Spoken.IsEmpty())
		{
			LayOver(Spoken);
		}

		LayAnswer();
	}

	void FSoundConductor::LayAnswer()
	{
		if (Answer && !bIsAnswerLaid && !Voice.AwaitsWelcome())
		{
			LayOver({FSoundCue{.Clip = Answer.ToSharedRef(), .Seconds = OpeningSound::AnswerAt(Voice.SpokenUntil()), .Gain = static_cast<float>(OpeningSound::Level)}});
			bIsAnswerLaid = true;
		}
	}

	double FSoundConductor::StepWithSound(const double Light, const double WorldSeconds)
	{
		const TOptional<double> Moment = Sound->Heard();
		const FHeard* const Last = State.TryGet<FHeard>();
		const bool bIsFirst = Moment.IsSet() && Last == nullptr;
		const bool bIsNew = bIsFirst || (Moment && *Moment > Last->Moment);
		const double WaitedBefore = Last != nullptr ? Last->Waited : State.Get<FWaiting>().Seconds;
		const double Waited = bIsNew ? 0.0 : WaitedBefore + FMath::Min(WorldSeconds, LongestWait);

		if (Waited > PatienceSeconds)
		{
			UE_LOGFMT(LogPerihelionStage, Warning, "The sound is not heard, so the light plays on without it.");
			Sound->Silence();
			State.Emplace<FGivenUp>();

			return WorldSeconds;
		}

		if (!Moment)
		{
			State.Emplace<FWaiting>(FWaiting{.Seconds = Waited});

			return 0.0;
		}

		State.Emplace<FHeard>(FHeard{.Moment = *Moment, .Waited = Waited});

		// The light stood still until now, so there is no movement of its own to keep smooth.
		return bIsFirst ? FMath::Max(*Moment - Light, 0.0) : StepToward(*Moment, Light, WorldSeconds);
	}

	double FSoundConductor::StepToward(const double Heard, const double Light, const double WorldSeconds)
	{
		const double Off = Heard - (Light + WorldSeconds);

		return FMath::Max(WorldSeconds + (FMath::Abs(Off) > JumpsFrom ? Off : CorrectsBy * Off), 0.0);
	}
}

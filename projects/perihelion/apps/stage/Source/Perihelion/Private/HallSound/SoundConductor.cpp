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
		 * A moment on a frame of a clip's sound, seconds: what is added to it in whole frames then stays on one.
		 */
		double OnFrame(const double Seconds, const FSoundClip& Clip)
		{
			return FMath::RoundToDouble(Seconds * Clip.SampleRate) / Clip.SampleRate;
		}
	}

	FSoundConductor::FSoundConductor(UPerihelionHallSoundComponent& Sound, const TConstArrayView<FSoundCue> Cues, const TOptional<int32> Port, TSharedPtr<const FSoundClip> Answer)
		: Sound(&Sound), Origin(Opening::LengthSeconds), Voice(Port), Answer(MoveTemp(Answer))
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

	void FSoundConductor::PlayTrack(FTrackSound InTrack)
	{
		Track = MoveTemp(InTrack);
	}

	void FSoundConductor::PlayNext(TOptional<FNextSound> InNext)
	{
		if (InNext == Next)
		{
			return;
		}

		Next = MoveTemp(InNext);

		// The next frame lays the other one in, if there is one.
		if (bIsNextLaid && Sound.IsValid())
		{
			bIsNextLaid = false;
			LayAnew();
		}
	}

	void FSoundConductor::Turn()
	{
		const bool bDoesSoundGoOn = bIsNextLaid && Sound.IsValid();
		const double Start = bDoesSoundGoOn ? NextStart() : 0.0;
		const TOptional<double> End = State.IsType<FHeard>() && Sounding.Clip && Track.Clip ? TrackStart() + Track.Clip->Seconds() : TOptional<double>();
		TArray<FSoundCue> Laid = TrackCues();
		Track = Next ? Next->Sound : FTrackSound();
		Next.Reset();
		bIsNextLaid = false;

		if (!bDoesSoundGoOn && (Track.Clip || !End))
		{
			EndRun();
			return;
		}

		if (!bDoesSoundGoOn)
		{
			// The light is over the track before its last is heard, and nothing comes that would be heard in its place.
			Sounding = Track;
			RingsUntil = End;
			return;
		}

		Sounding = Track;
		Origin = Start - Track.StartsAt;
		// What is laid stays as it is until the track before is rendered to its end.
		Laid.SetNum(1);
		Ending = MoveTemp(Laid);
	}

	void FSoundConductor::GoAhead(const double Seconds)
	{
		Ahead = Seconds;
	}

	double FSoundConductor::Follow(const FDesk& Desk, const double WorldSeconds)
	{
		if (!Sound.IsValid())
		{
			return WorldSeconds;
		}

		Sound->LetGoOfOldOrders();
		const FShowMoment Moment = Desk.Now();
		const bool bHasJumped = Desk.Jumps() != Jumps;
		Jumps = Desk.Jumps();

		// The run is left to ring out where the show moves on past the opening's last beats, and where it is over.
		if (bHasJumped || (!Desk.IsShowMoving() && !Moment.IsOver()))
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

		// In a show that is over too: a track that was taken away is not to be held until the next is played.
		if (const FTrackSound Wanted = Desk.Rate() == 1.0 ? Track : FTrackSound(); Wanted != Sounding)
		{
			Sounding = Wanted;
			ChangeTrack(Moment);
		}

		if (Moment.IsOver())
		{
			return WorldSeconds;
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

		const TOptional<double> Rendered = Sound->Rendered();

		if (!Ending.IsEmpty() && Rendered && *Rendered >= TrackStart())
		{
			// What it takes is the next one's to have.
			Ending.Empty();
			LayAnew();
		}

		if (RingsUntil && Rendered && *Rendered >= *RingsUntil)
		{
			EndRun();
		}

		const bool bIsFollowed = State.IsType<FWaiting>() || State.IsType<FHeard>();

		if (bIsFollowed)
		{
			LayNext();
		}

		return bIsFollowed && (Moment.IsOpening() || Sounding.Clip) ? StepWithSound(OnSoundClock(Moment), WorldSeconds) : WorldSeconds;
	}

	void FSoundConductor::EndRun()
	{
		if (!State.IsType<FSilent>())
		{
			Sound->Silence();
			State.Emplace<FSilent>();
		}

		Ending.Empty();
		RingsUntil.Reset();
		bIsNextLaid = false;
		bIsWithOpening = false;
		Origin = Opening::LengthSeconds;
	}

	void FSoundConductor::StartRun(const FShowMoment& Moment)
	{
		const double Start = OnSoundClock(Moment);
		// The light stands ahead of what is heard, so the sound runs up to it: nothing of either is skipped.
		const double From = Start - Ahead;
		// What the rest of a pause is too short for, or is not there yet, starts with the next track itself.
		const bool bIsAnyToHear = Moment.IsPause() ? Sounding.Clip && Next && Next->Sound.Clip && NextStart() > Start : Sounding.Clip.IsValid();

		if (Moment.OpeningSeconds)
		{
			bIsWithOpening = true;
			LayAnew();
			Sound->Play(From);
		}
		else if (bIsAnyToHear)
		{
			bIsNextLaid = Moment.IsPause();
			Sound->PlayAlone(TrackCues(), From);
		}
		else
		{
			return;
		}

		State.Emplace<FWaiting>();
	}

	double FSoundConductor::OnSoundClock(const FShowMoment& Moment) const
	{
		if (Moment.IsOpening())
		{
			return *Moment.OpeningSeconds;
		}

		// The dark is counted from the end of the sound, which the step of the desk that the part ends on is not.
		return Moment.IsPause() && Track.Clip ? TrackStart() + Track.Clip->Seconds() + Moment.OverSeconds : Origin + Moment.Seconds;
	}

	double FSoundConductor::TrackStart() const
	{
		return OnFrame(Origin + Track.StartsAt, *Track.Clip);
	}

	double FSoundConductor::NextStart() const
	{
		return OnFrame(TrackStart() + Track.Clip->Seconds() + Next->PauseSeconds, *Track.Clip);
	}

	void FSoundConductor::LayNext()
	{
		if (!Sounding.Clip || !Next || !Next->Sound.Clip || bIsNextLaid)
		{
			return;
		}

		if (const TOptional<double> Reachable = Sound->Reachable(); Reachable && NextStart() >= *Reachable)
		{
			bIsNextLaid = true;
			LayAnew();
		}
	}

	void FSoundConductor::ChangeTrack(const FShowMoment& Moment)
	{
		const TOptional<double> Reachable = Sound->Reachable();

		if (Moment.IsOpening() && Reachable && *Reachable <= Opening::LengthSeconds)
		{
			bIsNextLaid = false;
			LayAnew();
		}
		else
		{
			EndRun();
		}
	}

	TArray<FSoundCue> FSoundConductor::TrackCues() const
	{
		if (!Sounding.Clip)
		{
			return {};
		}

		const bool bIsJoined = bIsNextLaid && Next->PauseSeconds == 0.0;
		TArray<FSoundCue> Cues = {{.Clip = Sounding.Clip.ToSharedRef(), .Seconds = TrackStart(), .Gain = TrackGain, .bDoesFadeOut = !bIsJoined}};

		if (bIsNextLaid)
		{
			Cues.Add({.Clip = Next->Sound.Clip.ToSharedRef(), .Seconds = NextStart(), .Gain = TrackGain, .bDoesFadeOut = true});
		}

		return Cues;
	}

	void FSoundConductor::LayOver(const TConstArrayView<FSoundCue> Cues)
	{
		Said.Append(Cues);
		Sound->LayOver(Cues);
	}

	void FSoundConductor::LayAnew()
	{
		TArray<FSoundCue> All = bIsWithOpening ? Said : TArray<FSoundCue>();
		All.Append(Ending);
		All.Append(TrackCues());
		Sound->LayAnew(All);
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
			// The next track is in no run any more, and starts one of its own.
			bIsNextLaid = false;
			Ending.Empty();

			return WorldSeconds;
		}

		if (!Moment)
		{
			State.Emplace<FWaiting>(FWaiting{.Seconds = Waited});

			return 0.0;
		}

		State.Emplace<FHeard>(FHeard{.Moment = *Moment, .Waited = Waited});

		const double Shown = *Moment + Ahead;

		if (bIsFirst)
		{
			const double Millis = Ahead * 1000.0;
			UE_LOGFMT(LogPerihelionStage, Display, "The light goes {Ahead} ms ahead of the sound, which a picture takes until it is seen.", Millis);
		}

		// The light stood still until now, so there is no movement of its own to keep smooth.
		return bIsFirst ? FMath::Max(Shown - Light, 0.0) : StepToward(Shown, Light, WorldSeconds);
	}

	double FSoundConductor::StepToward(const double Heard, const double Light, const double WorldSeconds)
	{
		const double Off = Heard - (Light + WorldSeconds);

		return FMath::Max(WorldSeconds + (FMath::Abs(Off) > JumpsFrom ? Off : CorrectsBy * Off), 0.0);
	}
}

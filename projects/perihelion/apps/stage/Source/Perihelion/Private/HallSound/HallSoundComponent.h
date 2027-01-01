#pragma once

#include "Components/SynthComponent.h"

#include "HallSound/SoundLine.h"

#include "HallSoundComponent.generated.h"

class FAudioDevice;
class UReverbEffect;

/**
 * The sound of the hall: the PA, which plays cues of the opening from any of its moments, heard from
 * where the View's camera stands and with what the hall adds to it (`Perihelion::HallAcoustics`). It is
 * one sound that runs for as long as the stage plays and is silent between two runs, so a run starts
 * within a block of the audio device's and the moment it stands at can be read from that device's clock.
 */
UCLASS()
class UPerihelionHallSoundComponent : public USynthComponent
{
	GENERATED_BODY()

public:
	/**
	 * Hangs the sound at the PA and sets how it falls off and what the hall adds.
	 */
	explicit UPerihelionHallSoundComponent(const FObjectInitializer& Initializer);

	/**
	 * Opens the PA, silent, on the audio device of the world it is registered in, and has the hall answer it.
	 */
	void Open();

	/**
	 * Closes the PA and the hall.
	 */
	void Close();

	/**
	 * Lays out what the PA plays, in place of what it held: each clip is brought
	 * to the audio device's rate here, once, and not again as a run starts.
	 */
	void Lay(TConstArrayView<Perihelion::FSoundCue> Cues);

	/**
	 * The rate of the audio device, frames a second; none without a device.
	 */
	TOptional<int32> Rate() const;

	/**
	 * Lays more cues over what was laid out, until they are lifted or something else is laid out: a sound that came
	 * while the stage runs, such as a voice. A run that plays goes on with them, and one of them is heard whole where
	 * it starts later than `Reachable`. Their clips have the device's rate (`Rate`), so nothing is converted here, on
	 * the game thread; a cue whose clip has another is not taken.
	 */
	void LayOver(TConstArrayView<Perihelion::FSoundCue> Cues);

	/**
	 * Takes away what was laid over. A run that plays keeps it until the next starts.
	 */
	void Lift();

	/**
	 * Lays cues over what was laid out in place of those that lay there, or has a run of cues of its own (`PlayAlone`)
	 * go on with these in place of its own. What a run plays before and after alike is heard on without a seam.
	 */
	void LayAnew(TConstArrayView<Perihelion::FSoundCue> Cues);

	/**
	 * Lets go of the sounds that only orders before the latest still hold, once the thread that renders has taken that
	 * one: a track's is up to 173 MB, which would else be held until as many orders more were given. Asked every frame.
	 */
	void LetGoOfOldOrders();

	/**
	 * The earliest moment of the opening, seconds, from which a cue that is laid over now is sure to be heard whole
	 * in the run that plays: the thread that renders is ahead of what it last said, and of what is heard, and may
	 * have begun a run it has said nothing of yet. None while nothing plays.
	 */
	TOptional<double> Reachable() const;

	/**
	 * The moment of the opening up to which the run that plays is
	 * rendered for certain, seconds. None while nothing plays.
	 */
	TOptional<double> Rendered() const;

	/**
	 * Plays what was laid out from a moment of the opening on, seconds, in place of what plays.
	 */
	void Play(double Seconds);

	/**
	 * Plays cues of their own from a moment of the same clock on, seconds, in place of what plays and without what was
	 * laid out, which stays for the next `Play`. Nothing that is laid over meanwhile is heard in this run, but it may
	 * be given other cues (`LayAnew`). Their clips have the device's rate, as those that are laid over have.
	 */
	void PlayAlone(TConstArrayView<Perihelion::FSoundCue> Cues, double Seconds);

	/**
	 * Has the PA ask another for how long a sound a device has rendered takes to be heard, seconds, in place of the
	 * engine and the machine (`Perihelion::OutputLatency::Of`): a check does, whose device has no output to wait for.
	 */
	void AskLatency(TFunction<double(const FAudioDevice&)> Asked);

	/**
	 * Ends what plays; the hall rings out.
	 */
	void Silence();

	/**
	 * The moment of the opening that is heard now, seconds: what the listener hears, not what is being rendered ahead.
	 * None while nothing plays, and none until the first of a run is heard.
	 */
	TOptional<double> Heard() const;

protected:
	/**
	 * What renders the sound.
	 */
	ISoundGeneratorPtr CreateSoundGenerator(const FSoundGeneratorInitParams& Parameters) override;

private:
	/**
	 * What was laid out, and laid over it, at a sample rate: made
	 * anew only where the device has another rate than the sheet.
	 */
	TSharedRef<const Perihelion::FSoundCueSheet> SheetAt(int32 SampleRate);

	/**
	 * Starts a run of a sheet at a moment, seconds, on the audio device there is.
	 */
	void Begin(const FAudioDevice& Device, const TSharedRef<const Perihelion::FSoundCueSheet>& Played, double Seconds);

	/**
	 * Gives the thread that renders the sound an order, in place of the one before.
	 */
	void Order(Perihelion::FSoundOrder&& Asked);

	/**
	 * Those of some cues whose clips have the device's rate: nothing is converted on the game thread.
	 */
	static TArray<Perihelion::FSoundCue> OfRate(TConstArrayView<Perihelion::FSoundCue> Cues, int32 SampleRate);

	/**
	 * How far ahead of the moment the rendering thread last said, or of a run's start it
	 * has not spoken of yet, a cue has to start to be laid over a run that plays, seconds:
	 * that thread may have rendered some blocks more since, of up to 1,024 frames each.
	 */
	static constexpr double LaysAheadSeconds = 0.25;

	/**
	 * How the hall answers.
	 */
	UPROPERTY(Transient)
	TObjectPtr<UReverbEffect> Reverb;

	/**
	 * The way to and from the thread that renders the sound.
	 */
	TSharedRef<Perihelion::FSoundLine> Line = MakeShared<Perihelion::FSoundLine>();

	/**
	 * The latest order.
	 */
	Perihelion::FSoundOrder Latest;

	/**
	 * How many places of the line may still hold an order before it.
	 */
	int32 OrdersToRepeat = 0;

	/**
	 * What was laid out, as it came.
	 */
	TArray<Perihelion::FSoundCue> Laid;

	/**
	 * The same at the audio device's rate; none until a device is there to tell its rate.
	 */
	TSharedPtr<const Perihelion::FSoundCueSheet> Sheet;

	/**
	 * What was laid over it, as it came.
	 */
	TArray<Perihelion::FSoundCue> Over;

	/**
	 * Both at the audio device's rate; none while nothing is laid over, or until it is asked for.
	 */
	TSharedPtr<const Perihelion::FSoundCueSheet> Whole;

	/**
	 * The number of the last run that was started.
	 */
	uint32 Run = 0;

	/**
	 * The moment that run started at, seconds; none while nothing plays.
	 */
	TOptional<double> StartedAt;

	/**
	 * Whether that run plays cues of its own (`PlayAlone`).
	 */
	bool bIsAlone = false;

	/**
	 * Who is asked how long a rendered sound takes to be heard.
	 */
	TFunction<double(const FAudioDevice&)> LatencyOf;

	/**
	 * How long a rendered sound takes to be heard, seconds, asked as a run starts.
	 */
	double Latency = 0.0;
};

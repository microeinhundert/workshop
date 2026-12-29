#pragma once

#include "Components/SynthComponent.h"

#include "HallSound/SoundLine.h"

#include "HallSoundComponent.generated.h"

class FAudioDevice;
class UReverbEffect;

/**
 * The sound of the hall: the PA, which plays cues of the opening from any of its moments, heard from where the View's
 * camera stands and with what the hall adds to it (`Perihelion::HallAcoustics`). It is one sound that runs for as long
 * as the stage plays and is silent between two runs, so a run starts within a block of the audio device's and the
 * moment it stands at can be read from that device's clock.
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
	 * Lays out what the PA plays, in place of what it held: each clip is brought to the audio device's rate here,
	 * once, and not again as a run starts.
	 */
	void Lay(TConstArrayView<Perihelion::FSoundCue> Cues);

	/**
	 * Plays what was laid out from a moment of the opening on, seconds, in place of what plays.
	 */
	void Play(double Seconds);

	/**
	 * Has the PA ask another for how long a sound a device has rendered takes to be heard, seconds, in place of the
	 * engine and the Mac (`Perihelion::OutputLatency::Of`): a check does, whose device has no output to wait for.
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
	 * What was laid out, at a sample rate: made anew only where the device has another rate than the sheet.
	 */
	TSharedRef<const Perihelion::FSoundCueSheet> SheetAt(int32 SampleRate);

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
	 * What was laid out, as it came.
	 */
	TArray<Perihelion::FSoundCue> Laid;

	/**
	 * The same at the audio device's rate; none until a device is there to tell its rate.
	 */
	TSharedPtr<const Perihelion::FSoundCueSheet> Sheet;

	/**
	 * The number of the last run that was started.
	 */
	uint32 Run = 0;

	/**
	 * The moment that run started at, seconds; none while nothing plays.
	 */
	TOptional<double> StartedAt;

	/**
	 * Who is asked how long a rendered sound takes to be heard.
	 */
	TFunction<double(const FAudioDevice&)> LatencyOf;

	/**
	 * How long a rendered sound takes to be heard, seconds, asked as a run starts.
	 */
	double Latency = 0.0;
};

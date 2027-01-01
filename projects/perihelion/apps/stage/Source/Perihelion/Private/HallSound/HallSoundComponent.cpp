#include "HallSound/HallSoundComponent.h"

#include "AudioDevice.h"
#include "HAL/PlatformTime.h"
#include "Logging/StructuredLog.h"
#include "Sound/ReverbEffect.h"
#include "Sound/SoundAttenuation.h"

#include "HallSound/HallAcoustics.h"
#include "HallSound/HallSoundGenerator.h"
#include "HallSound/OutputLatency.h"
#include "Stage/StageLog.h"
#include "StageSpace.h"

namespace
{
	/**
	 * The name the engine knows the hall's reverberation by.
	 */
	const FName HallTag(TEXT("PerihelionHall"));

	/**
	 * The decay time that has the engine's reverberation ring for `Perihelion::HallAcoustics::DecaySeconds`, seconds:
	 * its plate rings longer than the time it is given, by what the samples show.
	 */
	constexpr float PlateDecay = 1.5f;

	/**
	 * How the PA's sound falls off, and how much of it is sent to the hall's reverberation.
	 */
	FSoundAttenuationSettings PaAttenuation()
	{
		using namespace Perihelion;

		FSoundAttenuationSettings Settings;
		Settings.bAttenuate = true;
		Settings.bSpatialize = true;
		Settings.DistanceAlgorithm = EAttenuationDistanceModel::NaturalSound;
		Settings.FalloffMode = ENaturalSoundFalloffMode::Hold;
		Settings.dBAttenuationAtMax = static_cast<float>(HallAcoustics::FarDecibels);
		Settings.AttenuationShape = EAttenuationShape::Sphere;
		Settings.AttenuationShapeExtents = FVector(HallAcoustics::FullWithin * StageSpace::CentimetresPerMetre, 0.0, 0.0);
		Settings.FalloffDistance = static_cast<float>(HallAcoustics::FallsOver * StageSpace::CentimetresPerMetre);
		Settings.StereoSpread = static_cast<float>(HallAcoustics::PaWidth() * StageSpace::CentimetresPerMetre);
		Settings.bEnableReverbSend = true;
		Settings.ReverbSendMethod = EReverbSendMethod::Manual;
		Settings.ManualReverbSendLevel = static_cast<float>(HallAcoustics::HallShare);

		return Settings;
	}
}

UPerihelionHallSoundComponent::UPerihelionHallSoundComponent(const FObjectInitializer& Initializer) : Super(Initializer)
{
	using namespace Perihelion;

	NumChannels = FSoundTimeline::Channels;
	bAlwaysPlay = true;
	bAllowSpatialization = true;
	bOverrideAttenuation = true;
	AttenuationOverrides = PaAttenuation();
	SetRelativeLocation(StageSpace::Position(HallAcoustics::PaCentre()));
	LatencyOf = &OutputLatency::Of;
}

void UPerihelionHallSoundComponent::Open()
{
	using namespace Perihelion;

	FAudioDevice* const Device = GetAudioDevice();

	if (!Device)
	{
		return;
	}

	Reverb = NewObject<UReverbEffect>(this);
	Reverb->bBypassEarlyReflections = true;
	Reverb->DecayTime = PlateDecay;
	Reverb->DecayHFRatio = static_cast<float>(HallAcoustics::HeightsDecay);
	Reverb->LateDelay = static_cast<float>(HallAcoustics::AnswerSeconds);
	Reverb->Gain = 1.0f;
	Reverb->LateGain = 1.0f;
	Device->ActivateReverbEffect(Reverb, HallTag, 1.0f, 1.0f, 0.0f);
	Start();
}

void UPerihelionHallSoundComponent::Close()
{
	Stop();
	StartedAt.Reset();

	if (FAudioDevice* const Device = GetAudioDevice(); Device && Reverb)
	{
		Device->DeactivateReverbEffect(HallTag);
	}

	Reverb = nullptr;
}

void UPerihelionHallSoundComponent::Lay(const TConstArrayView<Perihelion::FSoundCue> Cues)
{
	Laid = TArray<Perihelion::FSoundCue>(Cues);
	Sheet.Reset();
	Lift();

	if (const FAudioDevice* const Device = GetAudioDevice())
	{
		SheetAt(FMath::RoundToInt32(Device->GetSampleRate()));
	}
}

TOptional<int32> UPerihelionHallSoundComponent::Rate() const
{
	const FAudioDevice* const Device = GetAudioDevice();

	return Device ? FMath::RoundToInt32(Device->GetSampleRate()) : TOptional<int32>();
}

void UPerihelionHallSoundComponent::LayOver(const TConstArrayView<Perihelion::FSoundCue> Cues)
{
	using namespace Perihelion;

	const TOptional<int32> DeviceRate = Rate();

	if (!DeviceRate)
	{
		return;
	}

	const TArray<FSoundCue> Taken = OfRate(Cues, *DeviceRate);
	Over.Append(Taken);

	// What stood there before keeps its clips, so a run that goes on with the sheet hears no seam.
	if (Whole)
	{
		Whole = Whole->With(Taken);
	}

	if (StartedAt && !bIsAlone)
	{
		Order(FSoundOrder(TInPlaceType<FSoundRun>(), FSoundRun{.Run = Run, .Sheet = SheetAt(*DeviceRate), .Seconds = *StartedAt}));
	}
}

void UPerihelionHallSoundComponent::LayAnew(const TConstArrayView<Perihelion::FSoundCue> Cues)
{
	using namespace Perihelion;

	const TOptional<int32> DeviceRate = Rate();

	if (StartedAt && bIsAlone && DeviceRate)
	{
		Order(FSoundOrder(TInPlaceType<FSoundRun>(), FSoundRun{.Run = Run, .Sheet = MakeShared<const FSoundCueSheet>(OfRate(Cues, *DeviceRate), *DeviceRate), .Seconds = *StartedAt}));

		return;
	}

	Lift();
	LayOver(Cues);
	// NOLINTNEXTLINE(clang-analyzer-cplusplus.NewDeleteLeaks): the check loses the count of the engine's shared pointers, which let go of what they hold here.
}

void UPerihelionHallSoundComponent::Order(Perihelion::FSoundOrder&& Asked)
{
	Latest = MoveTemp(Asked);
	Line->Orders.WriteAndSwap(Latest);
	OrdersToRepeat = Perihelion::FSoundLine::OrderPlaces - 1;
}

void UPerihelionHallSoundComponent::LetGoOfOldOrders()
{
	// Written over one that was not taken yet, an order would leave the one the rendering thread holds where it is.
	if (OrdersToRepeat > 0 && !Line->Orders.IsDirty())
	{
		--OrdersToRepeat;
		Line->Orders.WriteAndSwap(Latest);
	}
}

TArray<Perihelion::FSoundCue> UPerihelionHallSoundComponent::OfRate(const TConstArrayView<Perihelion::FSoundCue> Cues, const int32 SampleRate)
{
	return Cues.FilterByPredicate([SampleRate](const Perihelion::FSoundCue& Cue) {
		return Cue.Clip->SampleRate == SampleRate;
	});
}

void UPerihelionHallSoundComponent::Lift()
{
	Over.Reset();
	Whole.Reset();
}

TOptional<double> UPerihelionHallSoundComponent::Reachable() const
{
	// A run that was asked for and has said nothing yet may have begun all the same, so it gets the margin too.
	const TOptional<double> Moment = Rendered();

	return Moment ? *Moment + LaysAheadSeconds : Moment;
}

TOptional<double> UPerihelionHallSoundComponent::Rendered() const
{
	if (!GetAudioDevice() || !StartedAt)
	{
		return {};
	}

	Line->Readings.SwapReadBuffers();
	const Perihelion::FSoundReading Reading = Line->Readings.Read();

	return Reading.Run == Run ? Reading.Moment : *StartedAt;
}

void UPerihelionHallSoundComponent::Play(const double Seconds)
{
	if (const FAudioDevice* const Device = GetAudioDevice())
	{
		bIsAlone = false;
		Begin(*Device, SheetAt(FMath::RoundToInt32(Device->GetSampleRate())), Seconds);
	}
}

void UPerihelionHallSoundComponent::PlayAlone(const TConstArrayView<Perihelion::FSoundCue> Cues, const double Seconds)
{
	if (const FAudioDevice* const Device = GetAudioDevice())
	{
		const int32 SampleRate = FMath::RoundToInt32(Device->GetSampleRate());
		bIsAlone = true;
		Begin(*Device, MakeShared<const Perihelion::FSoundCueSheet>(OfRate(Cues, SampleRate), SampleRate), Seconds);
	}
}

void UPerihelionHallSoundComponent::Begin(const FAudioDevice& Device, const TSharedRef<const Perihelion::FSoundCueSheet>& Played, const double Seconds)
{
	using namespace Perihelion;

	Order(FSoundOrder(TInPlaceType<FSoundRun>(), FSoundRun{.Run = ++Run, .Sheet = Played, .Seconds = Seconds}));
	StartedAt = Seconds;

	// Asked on the game thread, of the audio server: the log keeps what it said and how long it took to say it.
	const double AskedAt = FPlatformTime::Seconds();
	Latency = LatencyOf(Device);
	const double Millis = Latency * 1000.0;
	const double Asking = (FPlatformTime::Seconds() - AskedAt) * 1000.0;
	UE_LOGFMT(LogPerihelionStage, Display, "The hall's sound starts at {Seconds} s. The output says it takes {Latency} ms, and took {Asking} ms to say so.", Seconds, Millis, Asking);
}

void UPerihelionHallSoundComponent::AskLatency(TFunction<double(const FAudioDevice&)> Asked)
{
	LatencyOf = MoveTemp(Asked);
}

void UPerihelionHallSoundComponent::Silence()
{
	if (StartedAt)
	{
		Order(Perihelion::FSoundOrder());
		StartedAt.Reset();
	}
}

TOptional<double> UPerihelionHallSoundComponent::Heard() const
{
	const FAudioDevice* const Device = GetAudioDevice();

	if (!Device || !StartedAt)
	{
		return {};
	}

	Line->Readings.SwapReadBuffers();
	const Perihelion::FSoundReading Reading = Line->Readings.Read();
	const double Clock = Device->IsNonRealtime() ? Device->GetAudioClock() : Device->GetInterpolatedAudioClock();
	const double Moment = Reading.Moment + (Clock - Latency - Reading.Clock);

	return Reading.Run == Run && Moment > *StartedAt ? Moment : TOptional<double>();
}

TSharedRef<const Perihelion::FSoundCueSheet> UPerihelionHallSoundComponent::SheetAt(const int32 SampleRate)
{
	// Made once for what is laid out: a device keeps its rate for as long as it lives, and a world its device.
	if (!Sheet)
	{
		Sheet = MakeShared<const Perihelion::FSoundCueSheet>(Laid, SampleRate);
	}

	if (Over.IsEmpty())
	{
		return Sheet.ToSharedRef();
	}

	if (!Whole)
	{
		Whole = Sheet->With(Over);
	}

	return Whole.ToSharedRef();
}

ISoundGeneratorPtr UPerihelionHallSoundComponent::CreateSoundGenerator(const FSoundGeneratorInitParams& Parameters)
{
	const FAudioDevice* const Device = GetAudioDevice();

	return Device ? MakeShared<Perihelion::FHallSoundGenerator, ESPMode::ThreadSafe>(Parameters, *Device, Line) : ISoundGeneratorPtr();
}

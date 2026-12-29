#include "HallSound/OutputLatency.h"

#include "AudioDevice.h"

#if PLATFORM_MAC
#include <CoreAudio/AudioHardware.h>
#endif

namespace Perihelion::OutputLatency
{
#if PLATFORM_MAC
	namespace
	{
		/**
		 * A number an audio object of the Mac's output holds; none where it does not answer.
		 */
		template <typename NumberType> TOptional<NumberType> Asked(const AudioObjectID Object, const AudioObjectPropertySelector Property, const AudioObjectPropertyScope Scope)
		{
			const AudioObjectPropertyAddress Address{Property, Scope, kAudioObjectPropertyElementMain};
			NumberType Number{};
			UInt32 Bytes = sizeof(NumberType);

			if (AudioObjectGetPropertyData(Object, &Address, 0, nullptr, &Bytes, &Number) != noErr || Bytes != sizeof(NumberType))
			{
				return {};
			}

			return Number;
		}

		/**
		 * The first of an output's streams; none where it has none.
		 */
		TOptional<AudioStreamID> FirstStreamOf(const AudioObjectID Output)
		{
			constexpr AudioObjectPropertyAddress Address{kAudioDevicePropertyStreams, kAudioObjectPropertyScopeOutput, kAudioObjectPropertyElementMain};
			UInt32 Bytes = 0;

			if (AudioObjectGetPropertyDataSize(Output, &Address, 0, nullptr, &Bytes) != noErr || Bytes < sizeof(AudioStreamID))
			{
				return {};
			}

			TArray<AudioStreamID> Streams;
			Streams.SetNumZeroed(static_cast<int32>(Bytes / sizeof(AudioStreamID)));

			if (AudioObjectGetPropertyData(Output, &Address, 0, nullptr, &Bytes, Streams.GetData()) != noErr)
			{
				return {};
			}

			return Streams[0];
		}
	}
#endif

	double OfBuffers(const int32 Queued, const int32 Frames, const double SampleRate)
	{
		return (Queued + 1) * static_cast<double>(Frames) / SampleRate;
	}

	double OfEngine(const FAudioDevice& Device)
	{
		return Device.IsNonRealtime() ? 0.0 : OfBuffers(Device.GetNumBuffers(), Device.GetBufferLength(), Device.GetSampleRate());
	}

	double OfHardware()
	{
#if PLATFORM_MAC
		const AudioObjectID Output = Asked<AudioObjectID>(kAudioObjectSystemObject, kAudioHardwarePropertyDefaultOutputDevice, kAudioObjectPropertyScopeGlobal).Get(kAudioObjectUnknown);
		const double Rate = Asked<Float64>(Output, kAudioDevicePropertyNominalSampleRate, kAudioObjectPropertyScopeGlobal).Get(0.0);

		if (Output == kAudioObjectUnknown || Rate <= 0.0)
		{
			return 0.0;
		}

		const TOptional<AudioStreamID> Stream = FirstStreamOf(Output);
		const uint32 OfDevice = Asked<UInt32>(Output, kAudioDevicePropertyLatency, kAudioObjectPropertyScopeOutput).Get(0);
		const uint32 OfSafety = Asked<UInt32>(Output, kAudioDevicePropertySafetyOffset, kAudioObjectPropertyScopeOutput).Get(0);
		const uint32 OfStream = Stream ? Asked<UInt32>(*Stream, kAudioStreamPropertyLatency, kAudioObjectPropertyScopeGlobal).Get(0) : 0;

		return FMath::Min((static_cast<double>(OfDevice) + OfSafety + OfStream) / Rate, LongestSeconds);
#else
		return 0.0;
#endif
	}

	double Of(const FAudioDevice& Device)
	{
		return OfEngine(Device) + (Device.IsNonRealtime() ? 0.0 : OfHardware());
	}
}

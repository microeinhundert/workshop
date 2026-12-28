#include "HallSound/HallSoundGenerator.h"

#include "AudioDevice.h"

namespace Perihelion
{
	FHallSoundGenerator::FHallSoundGenerator(const FSoundGeneratorInitParams& Parameters, const FAudioDevice& Device, const TSharedRef<FSoundLine>& Line)
		: Device(Device), Line(Line), Timeline(FMath::RoundToInt32(Parameters.SampleRate)), BlockFrames(Parameters.AudioMixerNumOutputFrames)
	{
	}

	int32 FHallSoundGenerator::OnGenerateAudio(float* const OutAudio, const int32 NumSamples)
	{
		FSoundOrder Order;

		while (Line->Orders.Dequeue(Order))
		{
			if (Order.bPlays)
			{
				Run = Order.Run;
				Timeline.Play(MoveTemp(Order.Cues), Order.Seconds);
			}
			else
			{
				Timeline.Stop();
			}
		}

		if (const TOptional<double> Moment = Timeline.Moment())
		{
			Line->Readings.WriteAndSwap({.Run = Run, .Clock = Device.GetAudioClock(), .Moment = *Moment});
		}

		Timeline.Render(MakeArrayView(OutAudio, NumSamples));

		return NumSamples;
	}

	int32 FHallSoundGenerator::GetDesiredNumSamplesToRenderPerCallback() const
	{
		return BlockFrames * FSoundTimeline::Channels;
	}

	int32 FHallSoundGenerator::GetNumChannels() const
	{
		return FSoundTimeline::Channels;
	}
}

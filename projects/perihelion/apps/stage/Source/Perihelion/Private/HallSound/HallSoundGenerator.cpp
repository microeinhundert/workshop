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
		if (Line->Orders.IsDirty())
		{
			// The run is ended while the line still holds its sheet for this thread: once the next order is taken, the
			// game thread may let the sheet go, and it is not for this thread to give its memory back.
			Timeline.Stop();
			Line->Orders.SwapReadBuffers();

			if (const FSoundRun* const Asked = Line->Orders.Read().TryGet<FSoundRun>())
			{
				if (Asked->Run == Run)
				{
					// The same run with more laid over it goes on where it stands.
					Timeline.GoOn(Asked->Sheet);
				}
				else
				{
					Run = Asked->Run;
					Timeline.Play(Asked->Sheet, Asked->Seconds);
				}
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

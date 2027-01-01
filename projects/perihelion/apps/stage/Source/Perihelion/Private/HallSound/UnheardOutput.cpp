#include "HallSound/UnheardOutput.h"

#include "AudioDevice.h"
#include "AudioMixerDevice.h"
#include "AudioThread.h"

#if WITH_EDITOR
#include "AudioMixerPlatformNonRealtime.h"
#endif

namespace Perihelion
{
#if WITH_EDITOR
	namespace
	{
		/**
		 * What renders a device without hardware. It comes with the editor alone.
		 */
		Audio::FMixerPlatformNonRealtime& RendererOf(FAudioDevice& Device)
		{
			return *static_cast<Audio::FMixerPlatformNonRealtime*>(static_cast<Audio::FMixerDevice&>(Device).GetAudioMixerPlatform());
		}
	}
#endif

	FUnheardOutput::FUnheardOutput(FAudioDevice& Device) : Device(&Device)
	{
		check(Device.IsNonRealtime());
#if WITH_EDITOR
		RendererOf(Device).SetRenderOnRequestOnly(true);
#endif
	}

	TSharedPtr<FUnheardOutput> FUnheardOutput::Of(FAudioDevice& Device)
	{
#if WITH_EDITOR
		if (Device.GetRenderMode() == Audio::EDeviceRenderMode::NonRealtime)
		{
			return MakeShared<FUnheardOutput>(Device);
		}
#endif

		return nullptr;
	}

	void FUnheardOutput::RenderUntil(const double Now)
	{
		const double Passed = Now - RenderedAt.Get(Now);
		RenderedAt = Now;
#if WITH_EDITOR
		// The engine updates the device on this thread, and what it renders must not change under that.
		FAudioThread::RunCommandOnAudioThread([Renderer = &RendererOf(*Device), Passed]() {
			Renderer->RenderAudio(Passed);
		});
		FAudioCommandFence Rendered;
		Rendered.BeginFence();
		Rendered.Wait();
#endif
	}
}

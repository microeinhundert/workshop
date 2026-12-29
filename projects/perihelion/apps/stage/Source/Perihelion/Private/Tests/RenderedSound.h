#pragma once

#include "AudioDeviceHandle.h"
#include "AudioThread.h"
#include "CoreMinimal.h"
#include "Templates/UnrealTemplate.h"

#if WITH_DEV_AUTOMATION_TESTS && WITH_EDITOR

class APlayerController;

namespace Audio
{
	class FMixerDevice;
	class FMixerPlatformNonRealtime;
}

namespace Perihelion
{
	/**
	 * What a check asks of samples that were rendered, the left and the right of each frame side by side.
	 */
	namespace SoundSamples
	{
		/**
		 * The loudest sample between two frames.
		 */
		float Peak(TConstArrayView<float> Samples, int32 From, int32 To);

		/**
		 * The mean power between two frames, dB of full scale.
		 */
		double Decibels(TConstArrayView<float> Samples, int32 From, int32 To);

		/**
		 * The first frame from one on that is louder than a level; none where none is.
		 */
		TOptional<int32> FirstLouder(TConstArrayView<float> Samples, float Level, int32 From = 0);

		/**
		 * The largest step from one sample to the next of the same channel between two frames: what a click is heard
		 * by.
		 */
		float LargestStep(TConstArrayView<float> Samples, int32 From, int32 To);

		/**
		 * The pitch of a tone between two frames, Hz, by how often its left samples change their sign.
		 */
		double Pitch(TConstArrayView<float> Samples, int32 From, int32 To);

		/**
		 * What of the samples lies between two tones, Hz: each side falls off by 24 dB an octave beyond them.
		 */
		TArray<float> Band(TConstArrayView<float> Samples, double Lowest, double Highest);

		/**
		 * Writes the samples to a WAV file, for an ear.
		 */
		bool Save(TConstArrayView<float> Samples, const FString& File);
	}

	/**
	 * A world whose sound is rendered block by block on a check's word and kept, so the check reads the samples an
	 * output would get. The device is the engine's own, whole, with no hardware behind it, and the same check gives the
	 * same samples every time. The device comes with the editor alone (`NonRealtimeAudioRenderer`), and so do the
	 * checks that use it.
	 */
	class FRenderedSound : public FNoncopyable
	{
	public:
		/**
		 * How many frames a block has: short, so a run starts soon after it is asked for.
		 */
		static constexpr int32 BlockFrames = 256;

		/**
		 * How many frames a second holds.
		 */
		static constexpr int32 SampleRate = 48000;

		/**
		 * How long a frame of the picture lasts, seconds: a 60p picture's.
		 */
		static constexpr double FrameSeconds = 1.0 / 60.0;

		/**
		 * Makes a world that plays, with a device of its own, and starts to keep what it renders.
		 */
		FRenderedSound();

		/**
		 * Ends the world, and the device with it.
		 */
		~FRenderedSound();

		/**
		 * The world.
		 */
		UWorld& World() const;

		/**
		 * The device.
		 */
		FAudioDevice& Device() const;

		/**
		 * Puts the listener at a place of the stage plan, metres, looking upstage or, turned, at the audience.
		 */
		void Listen(const FVector& Place, bool bIsTurned = false) const;

		/**
		 * Gives the world a player at this machine, whose camera the listener then stands at.
		 */
		APlayerController& AddPlayer() const;

		/**
		 * Where the listener stands, in the engine's own frame.
		 */
		FVector Listener() const;

		/**
		 * Plays some seconds, frame by frame: what the game does in a frame, given its length in seconds, then what
		 * the engine does of its own for the ear of a player, if the world has one, and then the sound of as long.
		 */
		void Run(double Length, const TFunctionRef<void(double)>& Frame);

		/**
		 * How many frames of sound were rendered.
		 */
		int32 Rendered() const;

		/**
		 * What was rendered, the left and the right sample of each frame side by side.
		 */
		TConstArrayView<float> Samples() const;

		/**
		 * The loudest sample between two frames of it.
		 */
		float Peak(int32 From, int32 To) const;

		/**
		 * The mean power between two frames of it, dB of full scale.
		 */
		double Decibels(int32 From, int32 To) const;

		/**
		 * The first frame from one on that is louder than a level; none where none is.
		 */
		TOptional<int32> FirstLouder(float Level, int32 From = 0) const;

		/**
		 * The largest step from one sample to the next of the same channel between two frames: what a click is heard
		 * by.
		 */
		float LargestStep(int32 From, int32 To) const;

		/**
		 * Writes what was rendered to a WAV file, for an ear.
		 */
		bool Save(const FString& File) const;

	private:
		/**
		 * Has every player's camera take the place of what it looks through and puts the listener there, as the
		 * engine's viewport does where a frame is drawn (`UGameViewportClient::Draw`), which none is here.
		 */
		void ListenAsPlayers() const;

		/**
		 * Renders whole blocks until the sound has caught up with the picture.
		 */
		void Render();

		/**
		 * What keeps the audio thread away, whose work the check does itself.
		 */
		FAudioThreadSuspendContext Suspended;

		/**
		 * What holds the device.
		 */
		FAudioDeviceHandle Handle;

		/**
		 * The same device as the mixer's.
		 */
		Audio::FMixerDevice* Mixer = nullptr;

		/**
		 * What renders it.
		 */
		Audio::FMixerPlatformNonRealtime* Platform = nullptr;

		/**
		 * The world.
		 */
		UWorld* Played = nullptr;

		/**
		 * How long the picture has played, seconds.
		 */
		double Seconds = 0.0;

		/**
		 * What was rendered.
		 */
		TArray<float> Kept;
	};
}

#endif

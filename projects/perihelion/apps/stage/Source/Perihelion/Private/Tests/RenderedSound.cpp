#include "Tests/RenderedSound.h"

#if WITH_DEV_AUTOMATION_TESTS && WITH_EDITOR

#include "Audio.h"
#include "AudioDevice.h"
#include "AudioDeviceManager.h"
#include "AudioMixerDevice.h"
#include "AudioMixerPlatformNonRealtime.h"
#include "AudioMixerSubmix.h"
#include "Camera/PlayerCameraManager.h"
#include "Engine/Engine.h"
#include "Engine/LocalPlayer.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "Misc/FileHelper.h"

#include "StageSpace.h"

namespace Perihelion
{
	FRenderedSound::FRenderedSound()
	{
		Played = UWorld::CreateWorld(EWorldType::Game, false, TEXT("RenderedSound"));
		GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(Played);

		FAudioDeviceParams Parameters;
		Parameters.AssociatedWorld = Played;
		Parameters.Scope = EAudioDeviceScope::Unique;
		Parameters.RenderMode = Audio::EDeviceRenderMode::Deterministic;
		Parameters.BufferSizeOverride = BlockFrames;
		Handle = FAudioDeviceManager::Get()->RequestAudioDevice(Parameters);
		checkf(Handle.IsValid() && Handle->IsNonRealtime(), TEXT("The engine makes a device without hardware wherever it has audio."));
		Mixer = static_cast<Audio::FMixerDevice*>(Handle.GetAudioDevice());
		Platform = static_cast<Audio::FMixerPlatformNonRealtime*>(Mixer->GetAudioMixerPlatform());
		Platform->SetRenderOnRequestOnly(true);
		check(Mixer->GetNumOutputFrames() == BlockFrames && FMath::RoundToInt32(Mixer->GetSampleRate()) == SampleRate);

		Played->SetAudioDevice(Handle);
		Played->InitializeActorsForPlay(FURL());

		// The first block a device renders sets up its submixes over whatever they were told before it; the game's
		// device has rendered for long by the time a stage plays.
		Mixer->Update(true);
		Platform->RenderAudio(static_cast<double>(BlockFrames) / SampleRate);
	}

	FRenderedSound::~FRenderedSound()
	{
		GEngine->DestroyWorldContext(Played);
		Played->DestroyWorld(false);
		// The world waits for the next garbage collection, and would keep the device until then. The engine waits a
		// second for each device that renders on request alone whenever it lets go of a sound.
		Played->SetAudioDevice(FAudioDeviceHandle());
	}

	UWorld& FRenderedSound::World() const
	{
		return *Played;
	}

	FAudioDevice& FRenderedSound::Device() const
	{
		return *Mixer;
	}

	void FRenderedSound::Listen(const FVector& Place, const bool bIsTurned) const
	{
		const FVector Forward = StageSpace::Direction(bIsTurned ? FVector::ZAxisVector : -FVector::ZAxisVector);
		Mixer->SetListener(Played, 0, FTransform(Forward.ToOrientationQuat(), StageSpace::Position(Place)), 0.0f);
	}

	APlayerController& FRenderedSound::AddPlayer() const
	{
		APlayerController* const Controller = Played->SpawnActor<APlayerController>();
		ULocalPlayer* const Player = NewObject<ULocalPlayer>(GEngine);
		// As much of a player at this machine as tells the engine that the controller looks through its own camera;
		// one that belongs to another machine is asked for where it last said it stood.
		Controller->Player = Player;
		Player->PlayerController = Controller;

		return *Controller;
	}

	FVector FRenderedSound::Listener() const
	{
		FTransform Transform;
		const bool bIsThere = Mixer->GetListenerTransform(0, Transform);
		checkf(bIsThere, TEXT("A device has a first listener."));

		return Transform.GetLocation();
	}

	void FRenderedSound::ListenAsPlayers() const
	{
		for (FConstPlayerControllerIterator Player = Played->GetPlayerControllerIterator(); Player; ++Player)
		{
			const APlayerController* const Controller = Player->Get();

			if (!Controller || !Controller->PlayerCameraManager)
			{
				continue;
			}

			Controller->PlayerCameraManager->UpdateCamera(static_cast<float>(FrameSeconds));
			FVector Location;
			FVector Front;
			FVector Right;
			Controller->GetAudioListenerPosition(Location, Front, Right);
			FTransform Transform(FRotationMatrix::MakeFromXY(Front, Right));
			Transform.SetTranslation(Location);
			Transform.NormalizeRotation();
			Mixer->SetListener(Played, 0, Transform, static_cast<float>(FrameSeconds));
		}
	}

	void FRenderedSound::Run(const double Length, const TFunctionRef<void(double)>& Frame)
	{
		const int32 Frames = FMath::RoundToInt32(Length / FrameSeconds);

		for (int32 Index = 0; Index < Frames; ++Index)
		{
			Frame(FrameSeconds);
			ListenAsPlayers();
			Seconds += FrameSeconds;
			Render();
		}
	}

	void FRenderedSound::Render()
	{
		constexpr double BlockSeconds = static_cast<double>(BlockFrames) / SampleRate;

		while (Rendered() + BlockFrames <= FMath::RoundToInt32(Seconds * SampleRate))
		{
			const Audio::FMixerSubmixPtr Main = Mixer->GetMainSubmix().Pin();
			Main->OnStartRecordingOutput(static_cast<float>(BlockSeconds));
			Mixer->Update(true);
			Platform->RenderAudio(BlockSeconds);
			float Channels = 0.0f;
			float Rate = 0.0f;
			const Audio::FAlignedFloatBuffer& Block = Main->OnStopRecordingOutput(Channels, Rate);
			checkf(Block.Num() == BlockFrames * 2, TEXT("A block of %d samples."), Block.Num());
			Kept.Append(Block.GetData(), Block.Num());
		}
	}

	int32 FRenderedSound::Rendered() const
	{
		return Kept.Num() / 2;
	}

	TConstArrayView<float> FRenderedSound::Samples() const
	{
		return Kept;
	}

	float FRenderedSound::Peak(const int32 From, const int32 To) const
	{
		return SoundSamples::Peak(Kept, From, To);
	}

	double FRenderedSound::Decibels(const int32 From, const int32 To) const
	{
		return SoundSamples::Decibels(Kept, From, To);
	}

	TOptional<int32> FRenderedSound::FirstLouder(const float Level, const int32 From) const
	{
		return SoundSamples::FirstLouder(Kept, Level, From);
	}

	float FRenderedSound::LargestStep(const int32 From, const int32 To) const
	{
		return SoundSamples::LargestStep(Kept, From, To);
	}

	float SoundSamples::Peak(const TConstArrayView<float> Samples, const int32 From, const int32 To)
	{
		float Loudest = 0.0f;

		for (int32 Sample = FMath::Max(From, 0) * 2; Sample < FMath::Min(To * 2, Samples.Num()); ++Sample)
		{
			Loudest = FMath::Max(Loudest, FMath::Abs(Samples[Sample]));
		}

		return Loudest;
	}

	double SoundSamples::Decibels(const TConstArrayView<float> Samples, const int32 From, const int32 To)
	{
		double Power = 0.0;

		for (int32 Sample = FMath::Max(From, 0) * 2; Sample < FMath::Min(To * 2, Samples.Num()); ++Sample)
		{
			Power += FMath::Square(static_cast<double>(Samples[Sample]));
		}

		return 10.0 * FMath::LogX(10.0, FMath::Max(Power / ((To - From) * 2.0), 1e-20));
	}

	TOptional<int32> SoundSamples::FirstLouder(const TConstArrayView<float> Samples, const float Level, const int32 From)
	{
		for (int32 Sample = FMath::Max(From, 0) * 2; Sample < Samples.Num(); ++Sample)
		{
			if (FMath::Abs(Samples[Sample]) > Level)
			{
				return Sample / 2;
			}
		}

		return {};
	}

	float SoundSamples::LargestStep(const TConstArrayView<float> Samples, const int32 From, const int32 To)
	{
		float Largest = 0.0f;

		for (int32 Sample = FMath::Max(From * 2, 2); Sample < FMath::Min(To * 2, Samples.Num()); ++Sample)
		{
			Largest = FMath::Max(Largest, FMath::Abs(Samples[Sample] - Samples[Sample - 2]));
		}

		return Largest;
	}

	double SoundSamples::Pitch(const TConstArrayView<float> Samples, const int32 From, const int32 To)
	{
		int32 Changes = 0;

		for (int32 Frame = FMath::Max(From, 0) + 1; Frame < FMath::Min(To, Samples.Num() / 2); ++Frame)
		{
			Changes += (Samples[Frame * 2] < 0.0f) != (Samples[(Frame - 1) * 2] < 0.0f) ? 1 : 0;
		}

		// A swing changes its sign twice.
		return Changes / 2.0 * FRenderedSound::SampleRate / (To - From);
	}

	TArray<float> SoundSamples::Band(const TConstArrayView<float> Samples, const double Lowest, const double Highest)
	{
		TArray<float> Passed(Samples);

		/**
		 * Takes away what is on one side of a tone, twice over, in the textbook's second-order filter.
		 */
		const auto Cut = [&Passed](const double Edge, const bool bKeepsAbove) {
			const double Turn = UE_DOUBLE_TWO_PI * Edge / FRenderedSound::SampleRate;
			const double Cosine = FMath::Cos(Turn);
			const double Damping = FMath::Sin(Turn) / UE_DOUBLE_SQRT_2;
			const double Outer = (bKeepsAbove ? 1.0 + Cosine : 1.0 - Cosine) / 2.0;
			const double Middle = bKeepsAbove ? -(1.0 + Cosine) : 1.0 - Cosine;

			for (int32 Pass = 0; Pass < 2; ++Pass)
			{
				for (int32 Channel = 0; Channel < 2; ++Channel)
				{
					double In[2] = {0.0, 0.0};
					double Out[2] = {0.0, 0.0};

					for (int32 Sample = Channel; Sample < Passed.Num(); Sample += 2)
					{
						const double Now = Passed[Sample];
						const double Then = (Outer * Now + Middle * In[0] + Outer * In[1] + 2.0 * Cosine * Out[0] - (1.0 - Damping) * Out[1]) / (1.0 + Damping);
						In[1] = In[0];
						In[0] = Now;
						Out[1] = Out[0];
						Out[0] = Then;
						Passed[Sample] = static_cast<float>(Then);
					}
				}
			}
		};

		Cut(Lowest, true);
		Cut(Highest, false);

		return Passed;
	}

	bool SoundSamples::Save(const TConstArrayView<float> Samples, const FString& File)
	{
		TArray<int16> Written;
		Written.Reserve(Samples.Num());

		for (const float Sample : Samples)
		{
			Written.Add(static_cast<int16>(FMath::RoundToInt32(FMath::Clamp(Sample, -1.0f, 1.0f) * MAX_int16)));
		}

		TArray<uint8> Bytes;
		SerializeWaveFile(Bytes, reinterpret_cast<const uint8*>(Written.GetData()), static_cast<int32>(Written.NumBytes()), 2, FRenderedSound::SampleRate);

		return FFileHelper::SaveArrayToFile(Bytes, *File);
	}

	bool FRenderedSound::Save(const FString& File) const
	{
		return SoundSamples::Save(Kept, File);
	}
}

#endif

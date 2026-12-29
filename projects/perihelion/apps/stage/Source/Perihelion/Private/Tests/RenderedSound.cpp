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
		float Loudest = 0.0f;

		for (int32 Sample = From * 2; Sample < FMath::Min(To * 2, Kept.Num()); ++Sample)
		{
			Loudest = FMath::Max(Loudest, FMath::Abs(Kept[Sample]));
		}

		return Loudest;
	}

	double FRenderedSound::Decibels(const int32 From, const int32 To) const
	{
		double Power = 0.0;

		for (int32 Sample = From * 2; Sample < FMath::Min(To * 2, Kept.Num()); ++Sample)
		{
			Power += FMath::Square(static_cast<double>(Kept[Sample]));
		}

		return 10.0 * FMath::LogX(10.0, FMath::Max(Power / ((To - From) * 2.0), 1e-20));
	}

	TOptional<int32> FRenderedSound::FirstLouder(const float Level, const int32 From) const
	{
		for (int32 Sample = From * 2; Sample < Kept.Num(); ++Sample)
		{
			if (FMath::Abs(Kept[Sample]) > Level)
			{
				return Sample / 2;
			}
		}

		return {};
	}

	float FRenderedSound::LargestStep(const int32 From, const int32 To) const
	{
		float Largest = 0.0f;

		for (int32 Sample = FMath::Max(From * 2, 2); Sample < FMath::Min(To * 2, Kept.Num()); ++Sample)
		{
			Largest = FMath::Max(Largest, FMath::Abs(Kept[Sample] - Kept[Sample - 2]));
		}

		return Largest;
	}

	bool FRenderedSound::Save(const FString& File) const
	{
		TArray<int16> Written;
		Written.Reserve(Kept.Num());

		for (const float Sample : Kept)
		{
			Written.Add(static_cast<int16>(FMath::RoundToInt32(FMath::Clamp(Sample, -1.0f, 1.0f) * MAX_int16)));
		}

		TArray<uint8> Bytes;
		SerializeWaveFile(Bytes, reinterpret_cast<const uint8*>(Written.GetData()), static_cast<int32>(Written.NumBytes()), 2, SampleRate);

		return FFileHelper::SaveArrayToFile(Bytes, *File);
	}
}

#endif

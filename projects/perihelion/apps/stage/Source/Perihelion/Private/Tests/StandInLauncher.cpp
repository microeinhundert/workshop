#include "StandInLauncher.h"

#include "Audio.h"
#include "HAL/PlatformProcess.h"
#include "HttpManager.h"
#include "HttpModule.h"
#include "HttpPath.h"
#include "HttpServerModule.h"
#include "HttpServerRequest.h"
#include "IHttpRouter.h"

#include "Score.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace Perihelion
{
	namespace
	{
		/**
		 * A file that says it is longer than it is, and fails where it ends: the engine's server then hangs up.
		 */
		class FCutFile final : public FArchive
		{
		public:
			/**
			 * A file of some bytes that promises another length.
			 */
			FCutFile(TArray<uint8> InBytes, const int64 InPromised) : Bytes(MoveTemp(InBytes)), Promised(InPromised)
			{
				SetIsLoading(true);
			}

			/**
			 * Reads on, or fails where there is not as much left.
			 */
			void Serialize(void* const Into, const int64 Length) override
			{
				if (At + Length > Bytes.Num())
				{
					SetError();
					return;
				}

				FMemory::Memcpy(Into, Bytes.GetData() + At, Length);
				At += Length;
			}

		private:
			/**
			 * The length it promises.
			 */
			int64 TotalSize() override
			{
				return Promised;
			}

			/**
			 * How far it was read.
			 */
			int64 Tell() override
			{
				return At;
			}

			/**
			 * What there is of it.
			 */
			TArray<uint8> Bytes;

			/**
			 * How long it says it is.
			 */
			int64 Promised = 0;

			/**
			 * How far it was read.
			 */
			int64 At = 0;
		};
	}

	FStandInLauncher::FStandInLauncher(const int32 Port) : Port(Port), Router(FHttpServerModule::Get().StartListener(Port))
	{
		Counting = FHttpModule::Get().GetHttpManager().OnRequestCompleted().AddLambda([Done = Done](const FHttpRequestRef&) {
			++*Done;
		});
	}

	FStandInLauncher::~FStandInLauncher()
	{
		FHttpModule::Get().GetHttpManager().OnRequestCompleted().Remove(Counting);

		if (Router)
		{
			for (const FHttpRouteHandle& Route : Routes)
			{
				Router->UnbindRoute(Route);
			}
		}

		Waiting->Reset();
		Router.Reset();
		FHttpServerModule::Get().StopListener(Port);
	}

	bool FStandInLauncher::Listens() const
	{
		return Router.IsValid();
	}

	void FStandInLauncher::Serve(const FString& Path, const TArray<uint8>& Bytes, const EHttpServerResponseCodes Code, const FString& Location)
	{
		Routes.Add(Router->BindRoute(FHttpPath(Path), EHttpServerRequestVerbs::VERB_GET, FHttpRequestHandler::CreateLambda([Bytes, Code, Location](const FHttpServerRequest&, const FHttpResultCallback& OnComplete) {
			TUniquePtr<FHttpServerResponse> Response = FHttpServerResponse::Create(TArray<uint8>(Bytes), TEXT("audio/wav"));
			Response->Code = Code;

			if (!Location.IsEmpty())
			{
				Response->Headers.Add(TEXT("Location"), {Location});
			}

			OnComplete(MoveTemp(Response));

			return true;
		})));
	}

	void FStandInLauncher::ServeCut(const FString& Path, const TArray<uint8>& Bytes, const int64 Promised)
	{
		Routes.Add(Router->BindRoute(FHttpPath(Path), EHttpServerRequestVerbs::VERB_GET, FHttpRequestHandler::CreateLambda([Bytes, Promised](const FHttpServerRequest&, const FHttpResultCallback& OnComplete) {
			OnComplete(FHttpServerResponse::Create(MakeShared<FCutFile>(Bytes, Promised), TEXT("audio/wav")));

			return true;
		})));
	}

	void FStandInLauncher::Hold(const FString& Path)
	{
		Routes.Add(Router->BindRoute(FHttpPath(Path), EHttpServerRequestVerbs::VERB_GET, FHttpRequestHandler::CreateLambda([Waiting = Waiting](const FHttpServerRequest&, const FHttpResultCallback& OnComplete) {
			Waiting->Add(OnComplete);

			return true;
		})));
	}

	int32 FStandInLauncher::Held() const
	{
		return Waiting->Num();
	}

	void FStandInLauncher::Answer(const TArray<uint8>& Bytes)
	{
		for (const FHttpResultCallback& OnComplete : *Waiting)
		{
			OnComplete(FHttpServerResponse::Create(TArray<uint8>(Bytes), TEXT("audio/wav")));
		}

		Waiting->Reset();
	}

	int32 FStandInLauncher::Ended() const
	{
		return *Done;
	}

	void FStandInLauncher::Turn()
	{
		FHttpServerModule::Get().Tick(0.01f);
		FHttpModule::Get().GetHttpManager().Tick(0.01f);
	}

	void FStandInLauncher::Work(const TFunctionRef<bool()>& IsDone)
	{
		for (int32 Tick = 0; Tick < 1000 && !IsDone(); ++Tick)
		{
			Turn();
			FPlatformProcess::Sleep(0.005f);
		}
	}

	TArray<uint8> FStandInLauncher::Tone(const double Pitch, const double Seconds)
	{
		constexpr int32 Rate = 24000;
		TArray<int16> Voice;

		for (int32 Frame = 0; Frame < FMath::RoundToInt32(Seconds * Rate); ++Frame)
		{
			// A cosine is at its loudest in its first sample, so where it starts is heard to the frame.
			Voice.Add(static_cast<int16>(12000.0 * FMath::Cos(UE_DOUBLE_TWO_PI * Pitch * Frame / Rate)));
		}

		TArray<uint8> File;
		SerializeWaveFile(File, reinterpret_cast<const uint8*>(Voice.GetData()), static_cast<int32>(Voice.NumBytes()), 1, Rate);

		return File;
	}

	TArray<uint8> FStandInLauncher::Silence(const double Seconds)
	{
		constexpr int32 Rate = 24000;
		TArray<int16> Voice;
		Voice.SetNumZeroed(FMath::RoundToInt32(Seconds * Rate));

		TArray<uint8> File;
		SerializeWaveFile(File, reinterpret_cast<const uint8*>(Voice.GetData()), static_cast<int32>(Voice.NumBytes()), 1, Rate);

		return File;
	}

	TArray<uint8> FStandInLauncher::Noise(const double Seconds)
	{
		constexpr int32 Rate = 24000;
		const FRandomStream Random(11);
		TArray<int16> Voice;

		for (int32 Frame = 0; Frame < FMath::RoundToInt32(Seconds * Rate); ++Frame)
		{
			Voice.Add(static_cast<int16>(Random.RandRange(-12000, 12000)));
		}

		TArray<uint8> File;
		SerializeWaveFile(File, reinterpret_cast<const uint8*>(Voice.GetData()), static_cast<int32>(Voice.NumBytes()), 1, Rate);

		return File;
	}

	TArray<uint8> FStandInLauncher::Music(const double Seconds)
	{
		constexpr int32 Rate = 48000;
		constexpr double BeatSeconds = 60.0 / Score::Tempo;
		TArray<int16> Track;

		for (int32 Frame = 0; Frame < FMath::RoundToInt32(Seconds * Rate); ++Frame)
		{
			const double At = static_cast<double>(Frame) / Rate;
			const double InBeat = FMath::Fmod(At, BeatSeconds);
			// The kick's pitch falls from 150 Hz to 50 Hz within a few hundredths of a second.
			const double Kick = FMath::Exp(-InBeat / 0.12) * FMath::Sin(UE_DOUBLE_TWO_PI * (50.0 * InBeat + 100.0 * 0.03 * (1.0 - FMath::Exp(-InBeat / 0.03))));
			const double Bass = FMath::Sin(UE_DOUBLE_TWO_PI * 55.0 * At) + 0.5 * FMath::Sin(UE_DOUBLE_TWO_PI * 110.0 * At);

			for (const double Aside : {1.0, 1.004})
			{
				double Chord = 0.0;

				for (const double Pitch : {220.0, 261.6, 329.6, 440.0, 880.0, 1760.0, 3520.0})
				{
					Chord += FMath::Sin(UE_DOUBLE_TWO_PI * Pitch * Aside * At) * 220.0 / Pitch;
				}

				Track.Add(static_cast<int16>(32767.0 * FMath::Tanh(3.0 * Kick + 1.2 * Bass + 0.8 * Chord)));
			}
		}

		TArray<uint8> File;
		SerializeWaveFile(File, reinterpret_cast<const uint8*>(Track.GetData()), static_cast<int32>(Track.NumBytes()), 2, Rate);

		return File;
	}

	TArray<uint8> FStandInLauncher::Speech(const double Seconds)
	{
		constexpr int32 Rate = 24000;
		constexpr int32 Overtones = 30;
		TArray<double> Spoken;
		double Loudest = 0.0;
		double Turns = 0.0;

		for (int32 Frame = 0; Frame < FMath::RoundToInt32(Seconds * Rate); ++Frame)
		{
			const double At = static_cast<double>(Frame) / Rate;
			// A voice's tone wavers a little, and it speaks four or five syllables a second.
			Turns += 110.0 * (1.0 + 0.03 * FMath::Sin(UE_DOUBLE_TWO_PI * 5.0 * At)) / Rate;
			const double Syllable = FMath::Pow(FMath::Abs(FMath::Sin(UE_DOUBLE_PI * At / 0.22)), 0.7);
			double Sample = 0.0;

			for (int32 Overtone = 1; Overtone <= Overtones; ++Overtone)
			{
				const double Pitch = 110.0 * Overtone;
				// The two tones a mouth makes loudest for an open vowel.
				const double Mouth = 0.15 + FMath::Exp(-FMath::Square((Pitch - 700.0) / 250.0)) + 0.6 * FMath::Exp(-FMath::Square((Pitch - 1800.0) / 400.0));
				Sample += Mouth / Overtone * FMath::Sin(UE_DOUBLE_TWO_PI * Turns * Overtone);
			}

			Spoken.Add(Syllable * Sample);
			Loudest = FMath::Max(Loudest, FMath::Abs(Syllable * Sample));
		}

		TArray<int16> Voice;

		for (const double Sample : Spoken)
		{
			Voice.Add(static_cast<int16>(FMath::RoundToInt32(Sample / Loudest * FMath::Pow(10.0, -1.0 / 20.0) * MAX_int16)));
		}

		TArray<uint8> File;
		SerializeWaveFile(File, reinterpret_cast<const uint8*>(Voice.GetData()), static_cast<int32>(Voice.NumBytes()), 1, Rate);

		return File;
	}
}

#endif

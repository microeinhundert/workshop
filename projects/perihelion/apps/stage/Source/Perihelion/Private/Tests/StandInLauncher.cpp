#include "StandInLauncher.h"

#include "Audio.h"
#include "HAL/PlatformProcess.h"
#include "HttpManager.h"
#include "HttpModule.h"
#include "HttpPath.h"
#include "HttpServerModule.h"
#include "HttpServerRequest.h"
#include "IHttpRouter.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace Perihelion
{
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
}

#endif

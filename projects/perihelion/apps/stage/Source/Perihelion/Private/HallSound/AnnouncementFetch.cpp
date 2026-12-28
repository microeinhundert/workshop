#include "HallSound/AnnouncementFetch.h"

#include "Algo/AllOf.h"
#include "HAL/PlatformMisc.h"
#include "HttpModule.h"
#include "Interfaces/IHttpRequest.h"
#include "Interfaces/IHttpResponse.h"

#include "Stage/CommandRanges.h"

namespace Perihelion::AnnouncementFetch
{
	namespace
	{
		/**
		 * The ports a program may listen on without being the system's.
		 */
		const FInt32Interval Ports(1024, 65535);

		/**
		 * The name of a sound's file, as the Launcher serves it.
		 */
		const TCHAR* FileOf(const EPart Part)
		{
			switch (Part)
			{
				case EPart::Greeting:
					return TEXT("greeting.wav");
				case EPart::Welcome:
					return TEXT("welcome.wav");
			}

			checkNoEntry();
			return TEXT("");
		}
	}

	TOptional<int32> PortOf(const FString& Text)
	{
		// The engine's own reading of a number stops at the first other character and takes what stood before it.
		const bool bIsNumber = !Text.IsEmpty() && Text.Len() <= 5 && Algo::AllOf(Text, &FChar::IsDigit);
		const int32 Number = bIsNumber ? FCString::Atoi(*Text) : 0;

		return Ports.Contains(Number) ? Number : TOptional<int32>();
	}

	TOptional<int32> Port()
	{
		return PortOf(FPlatformMisc::GetEnvironmentVariable(PortVariable));
	}

	TOptional<FString> AddressOf(const int32 Port, const FStringView Id, const EPart Part)
	{
		if (!Ports.Contains(Port) || !CommandRanges::FDigest::IsOne(Id))
		{
			return {};
		}

		return FString::Printf(TEXT("http://127.0.0.1:%d/%.*s/%s"), Port, Id.Len(), Id.GetData(), FileOf(Part));
	}

	void Fetch(const int32 Port, const FStringView Id, const EPart Part, TFunction<void(FOutcome&&)> OnDone)
	{
		const TOptional<FString> Address = AddressOf(Port, Id, Part);

		if (!Address)
		{
			OnDone(MakeError(FString(TEXT("An announcement is asked for by an ID of 64 hexadecimal digits alone."))));
			return;
		}

		const TSharedRef<IHttpRequest> Request = FHttpModule::Get().CreateRequest();
		Request->SetVerb(TEXT("GET"));
		Request->SetURL(*Address);
		Request->SetTimeout(TimeoutSeconds);
		Request->OnProcessRequestComplete().BindLambda([Address = *Address, OnDone = MoveTemp(OnDone)](const FHttpRequestPtr&, const FHttpResponsePtr& Response, const bool bIsConnected) mutable {
			if (!bIsConnected || !Response)
			{
				OnDone(MakeError(FString::Printf(TEXT("Nothing answers at %s."), *Address)));
			}
			// The engine follows a redirection by itself, and what lies elsewhere is not the Launcher's.
			else if (Response->GetResponseCode() != EHttpResponseCodes::Ok || Response->GetEffectiveURL() != Address)
			{
				OnDone(MakeError(FString::Printf(TEXT("%s answers with %d."), *Address, Response->GetResponseCode())));
			}
			else
			{
				OnDone(SoundClips::OfWav(Response->GetContent()));
			}
		});
		Request->ProcessRequest();
	}
}

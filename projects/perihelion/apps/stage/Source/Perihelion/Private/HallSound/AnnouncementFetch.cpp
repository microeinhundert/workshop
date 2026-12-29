#include "HallSound/AnnouncementFetch.h"

#include <atomic>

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
		 * What has come of an answer, which the thread that receives it writes and the game thread reads once the
		 * request has ended.
		 */
		struct FBody
		{
			/**
			 * The bytes that came.
			 */
			TArray<uint8> Bytes;

			/**
			 * Whether more came than the longest sound's file holds, and the request was ended for it.
			 */
			std::atomic<bool> bIsTooLong = false;
		};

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

	/**
	 * A request that is under way, for as long as who asked holds it.
	 */
	struct FFetch::FAsked
	{
		/**
		 * What asks the Launcher.
		 */
		TSharedRef<IHttpRequest> Request;

		/**
		 * Ends the request where it is still under way.
		 */
		~FAsked()
		{
			if (Request->GetStatus() == EHttpRequestStatus::Processing)
			{
				Request->CancelRequest();
			}
		}
	};

	FFetch::FFetch() = default;

	FFetch::FFetch(FFetch&& Other) = default;

	FFetch& FFetch::operator=(FFetch&& Other) = default;

	FFetch::~FFetch() = default;

	FFetch::FFetch(TSharedRef<FAsked> Asked) : Asked(MoveTemp(Asked))
	{
	}

	FFetch Fetch(const int32 Port, const FStringView Id, const EPart Part, TFunction<void(FOutcome&&)> OnDone)
	{
		const TOptional<FString> Address = AddressOf(Port, Id, Part);

		if (!Address)
		{
			OnDone(MakeError(FString(TEXT("An announcement is asked for by an ID of 64 hexadecimal digits alone."))));
			return FFetch();
		}

		const TSharedRef<IHttpRequest> Request = FHttpModule::Get().CreateRequest();
		const TSharedRef<FFetch::FAsked> Asked = MakeShared<FFetch::FAsked>(Request);
		const TSharedRef<FBody, ESPMode::ThreadSafe> Body = MakeShared<FBody, ESPMode::ThreadSafe>();
		Request->SetVerb(TEXT("GET"));
		Request->SetURL(*Address);
		Request->SetTimeout(TimeoutSeconds);
		// The engine keeps a whole body, however long, unless it is told where the body goes.
		Request->SetResponseBodyReceiveStreamDelegateV2(FHttpRequestStreamDelegateV2::CreateLambda([Body](void* const Bytes, int64& Length) {
			if (Body->Bytes.Num() + Length > SoundClips::LongestWavBytes)
			{
				Body->bIsTooLong = true;
				// Taking fewer bytes than came is what ends the request.
				Length = 0;
				return;
			}

			Body->Bytes.Append(static_cast<const uint8*>(Bytes), static_cast<int32>(Length));
		}));
		Request->OnProcessRequestComplete().BindLambda([Address = *Address, Body, Wanted = Asked.ToWeakPtr(), OnDone = MoveTemp(OnDone)](const FHttpRequestPtr&, const FHttpResponsePtr& Response, const bool bIsConnected) {
			if (!Wanted.IsValid())
			{
				return;
			}

			if (Body->bIsTooLong)
			{
				OnDone(MakeError(FString::Printf(TEXT("%s sends more than the %d bytes of the longest sound, and was stopped there."), *Address, SoundClips::LongestWavBytes)));
			}
			else if (!bIsConnected || !Response)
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
				OnDone(SoundClips::OfWav(Body->Bytes));
			}
		});
		Request->ProcessRequest();

		return FFetch(Asked);
	}
}

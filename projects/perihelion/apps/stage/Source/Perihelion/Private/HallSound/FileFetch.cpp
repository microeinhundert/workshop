#include "HallSound/FileFetch.h"

#include <atomic>

#include "Algo/AllOf.h"
#include "HAL/PlatformMisc.h"
#include "HttpModule.h"
#include "Interfaces/IHttpRequest.h"
#include "Interfaces/IHttpResponse.h"

#include "Stage/CommandRanges.h"

namespace Perihelion::FileFetch
{
	namespace
	{
		/**
		 * The ports a program may listen on without being the system's.
		 */
		const FInt32Interval Ports(1024, 65535);

		/**
		 * What has come of an answer, which the thread that receives it
		 * writes and the game thread reads once the request has ended.
		 */
		struct FBody
		{
			/**
			 * The bytes that came.
			 */
			TArray<uint8> Bytes;

			/**
			 * Whether more came than the file may have, and the request was ended for it.
			 */
			std::atomic<bool> bIsTooLong = false;

			/**
			 * Whether enough of the file came, and the request was ended for it.
			 */
			std::atomic<bool> bIsEnough = false;
		};

		/**
		 * Whether an answer names a length that is not the one that came: its connection was
		 * cut on the way. The engine takes such a body for the whole one on some systems.
		 */
		bool IsCut(const IHttpResponse& Response, const int32 Came)
		{
			const FString Named = Response.GetHeader(TEXT("Content-Length"));

			return !Named.IsEmpty() && FCString::Atoi64(*Named) != Came;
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

	TOptional<FString> AddressOf(const int32 Port, const FStringView Before, const FStringView Id, const FStringView After)
	{
		if (!Ports.Contains(Port) || !CommandRanges::FDigest::IsOne(Id))
		{
			return {};
		}

		return FString::Printf(TEXT("http://127.0.0.1:%d%.*s%.*s%.*s"), Port, Before.Len(), Before.GetData(), Id.Len(), Id.GetData(), After.Len(), After.GetData());
	}

	/**
	 * A request that is under way, for as long as who asked holds it.
	 */
	struct FFetch::FAsked
	{
		/**
		 * What asks.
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

	FFetch Fetch(const TOptional<FString>& Address, const FBounds& Bounds, TFunction<void(FOutcome&&)> OnDone)
	{
		if (!Address)
		{
			OnDone(MakeError(FString(TEXT("A file is asked for by an ID of 64 hexadecimal digits alone."))));
			return FFetch();
		}

		const TSharedRef<IHttpRequest> Request = FHttpModule::Get().CreateRequest();
		const TSharedRef<FFetch::FAsked> Asked = MakeShared<FFetch::FAsked>(Request);
		const TSharedRef<FBody, ESPMode::ThreadSafe> Body = MakeShared<FBody, ESPMode::ThreadSafe>();
		Request->SetVerb(TEXT("GET"));
		Request->SetURL(*Address);
		Request->SetTimeout(Bounds.TimeoutSeconds);
		// The engine keeps a whole body, however long, unless it is told where the body goes.
		Request->SetResponseBodyReceiveStreamDelegateV2(FHttpRequestStreamDelegateV2::CreateLambda([Body, Most = Bounds.MostBytes, IsEnough = Bounds.IsEnough](void* const Bytes, int64& Length) {
			if (Body->Bytes.Num() + Length > Most)
			{
				Body->bIsTooLong = true;
				// Taking fewer bytes than came is what ends the request.
				Length = 0;
				return;
			}

			Body->Bytes.Append(static_cast<const uint8*>(Bytes), static_cast<int32>(Length));

			if (IsEnough && IsEnough(Body->Bytes))
			{
				Body->bIsEnough = true;
				Length = 0;
			}
		}));
		Request->OnProcessRequestComplete().BindLambda([Address = *Address, Most = Bounds.MostBytes, Body, Wanted = Asked.ToWeakPtr(), OnDone = MoveTemp(OnDone)](const FHttpRequestPtr&, const FHttpResponsePtr& Response, const bool bIsConnected) {
			if (!Wanted.IsValid())
			{
				return;
			}

			if (Body->bIsTooLong)
			{
				OnDone(MakeError(FString::Printf(TEXT("%s sends more than the %d bytes of the longest file, and was stopped there."), *Address, Most)));
			}
			else if (!Response || (!bIsConnected && !Body->bIsEnough))
			{
				OnDone(MakeError(FString::Printf(TEXT("%s does not answer, or not to the end."), *Address)));
			}
			// The engine follows a redirection by itself, and what lies elsewhere is not from who started the stage.
			else if (Response->GetResponseCode() != EHttpResponseCodes::Ok || Response->GetEffectiveURL() != Address)
			{
				OnDone(MakeError(FString::Printf(TEXT("%s answers with %d."), *Address, Response->GetResponseCode())));
			}
			else if (!Body->bIsEnough && IsCut(*Response, Body->Bytes.Num()))
			{
				OnDone(MakeError(FString::Printf(TEXT("%s was cut off after %d bytes."), *Address, Body->Bytes.Num())));
			}
			else
			{
				OnDone(MakeValue(MoveTemp(Body->Bytes)));
			}
		});
		Request->ProcessRequest();

		return FFetch(Asked);
	}
}

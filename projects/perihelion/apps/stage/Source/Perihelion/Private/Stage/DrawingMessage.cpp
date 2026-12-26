#include "Stage/DrawingMessage.h"

#include "Dom/JsonObject.h"
#include "HttpServerResponse.h"
#include "IWebRemoteControlModule.h"
#include "Logging/StructuredLog.h"
#include "Modules/ModuleManager.h"
#include "RemoteControlWebsocketRoute.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

#include "Stage/RemoteControlGuard.h"
#include "Stage/StageLog.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The request a message gives no number, as the engine numbers one.
		 */
		constexpr int32 Unnumbered = -1;

		/**
		 * The `RequestId` of `Parameters` that are too long to be read, where it stands before the `Body`.
		 */
		int32 LeadingRequestId(const FStringView Parameters)
		{
			const TSharedRef<TJsonReader<TCHAR>> Reader = TJsonReaderFactory<TCHAR>::CreateFromView(Parameters.Left(256));
			EJsonNotation Notation = EJsonNotation::Null;

			if (!Reader->ReadNext(Notation) || Notation != EJsonNotation::ObjectStart)
			{
				return Unnumbered;
			}

			while (Reader->ReadNext(Notation) && (Notation == EJsonNotation::Number || Notation == EJsonNotation::String))
			{
				if (Notation == EJsonNotation::Number && Reader->GetIdentifier() == TEXT("RequestId"))
				{
					return static_cast<int32>(Reader->GetValueAsNumber());
				}
			}

			return Unnumbered;
		}

		/**
		 * The verb of a request by its name; only the one a call takes is told from the others.
		 */
		EHttpServerRequestVerbs VerbOf(const FString& Name)
		{
			return Name.Equals(TEXT("PUT"), ESearchCase::IgnoreCase) ? EHttpServerRequestVerbs::VERB_PUT : EHttpServerRequestVerbs::VERB_NONE;
		}

		/**
		 * Sends an answer in the form the engine gives those of an `http` message.
		 */
		void Answer(const FDrawingMessage::FSend& Send, const FGuid& Client, const int32 RequestId, const EHttpServerResponseCodes Code, const FString& Body)
		{
			const FTCHARToUTF8 Text(*FString::Printf(TEXT("{\"RequestId\":%d,\"ResponseCode\":%d,\"ResponseBody\":%s}"), RequestId, static_cast<int32>(Code), *Body));
			Send(Client, TArray<uint8>(reinterpret_cast<const uint8*>(Text.Get()), Text.Length()));
		}

		/**
		 * What becomes of the request a message wraps, of which only one that stores drawings is taken.
		 */
		RemoteControlGuard::FJudgement JudgementOf(const FJsonObject& Parameters)
		{
			FString Route;
			FString Verb;
			const TSharedPtr<FJsonObject>* Body = nullptr;
			Parameters.TryGetStringField(TEXT("URL"), Route);
			Parameters.TryGetStringField(TEXT("Verb"), Verb);
			Parameters.TryGetObjectField(TEXT("Body"), Body);
			RemoteControlGuard::FJudgement Judgement = RemoteControlGuard::JudgementOf(Route, VerbOf(Verb), Body ? *Body : TSharedPtr<FJsonObject>());

			if (Judgement.HasValue() && !Judgement.GetValue())
			{
				return MakeError(RemoteControlGuard::FRefusal{FString::Printf(TEXT("%s takes calls of SetScreenDrawings alone: send every other request as an http message."), FDrawingMessage::Name), {}});
			}

			return Judgement;
		}
	}

	void FDrawingMessage::Start()
	{
		Module = FModuleManager::GetModulePtr<IWebRemoteControlModule>(TEXT("WebRemoteControl"));

		if (!Module)
		{
			return;
		}

		IWebRemoteControlModule* const Server = Module;

		// Bound to the message's shared owner, so one that arrives after the stage let it go calls nothing.
		Module->RegisterWebsocketRoute({TEXT("Stores drawings for the LED panels and answers once they are built."), Name, FWebSocketMessageDelegate::CreateSPLambda(this, [Server](const FRemoteControlWebSocketMessage& Message) {
			const FStringView Parameters(reinterpret_cast<const TCHAR*>(Message.RequestPayload.GetData()), Message.RequestPayload.Num() / static_cast<int32>(sizeof(TCHAR)));

			// The server sends nothing to a client that has gone (RemoteControlWebSocketServer.cpp, Send).
			Receive(Message.ClientId, Parameters, [Server](const FGuid& Client, const TArray<uint8>& Answer) {
				if (FModuleManager::Get().IsModuleLoaded(TEXT("WebRemoteControl")))
				{
					Server->SendWebsocketMessage(Client, Answer);
				}
			});
		})});
	}

	void FDrawingMessage::Stop()
	{
		if (Module && FModuleManager::Get().IsModuleLoaded(TEXT("WebRemoteControl")))
		{
			Module->UnregisterWebsocketRoute({FString(), Name, FWebSocketMessageDelegate()});
		}

		Module = nullptr;
	}

	void FDrawingMessage::Receive(const FGuid& Client, const FStringView Parameters, const FSend& Send)
	{
		int32 RequestId = Unnumbered;
		TOptional<RemoteControlGuard::FRefusal> Refusal = RemoteControlGuard::RefusalOfLength(Parameters.Len());

		if (Refusal)
		{
			RequestId = LeadingRequestId(Parameters);
		}
		else
		{
			TSharedPtr<FJsonObject> Fields;
			FJsonSerializer::Deserialize(TJsonReaderFactory<TCHAR>::CreateFromView(Parameters), Fields);
			RemoteControlGuard::FJudgement Judgement = Fields ? JudgementOf(*Fields) : RemoteControlGuard::FJudgement(MakeError(RemoteControlGuard::FRefusal{TEXT("The Parameters are not a JSON object."), {}}));

			if (Fields)
			{
				Fields->TryGetNumberField(TEXT("RequestId"), RequestId);
			}

			if (Judgement.HasError())
			{
				Refusal = Judgement.StealError();
			}
			else
			{
				Refusal = RemoteControlGuard::Take(MoveTemp(*Judgement.GetValue()), [Client, Send, RequestId](const FDrawingQueue::FOutcome& Outcome) {
					if (Outcome.HasError())
					{
						Answer(Send, Client, RequestId, EHttpServerResponseCodes::Forbidden, RemoteControlGuard::BodyOf(Outcome.GetError()));
					}
					else
					{
						Answer(Send, Client, RequestId, EHttpServerResponseCodes::Ok, RemoteControlGuard::BodyOf(Outcome.GetValue()));
					}
				});
			}
		}

		if (Refusal)
		{
			UE_LOGFMT(LogPerihelionStage, Warning, "The stage refused {Message}: {Refusal}", Name, Refusal->Message);
			Answer(Send, Client, RequestId, EHttpServerResponseCodes::Forbidden, RemoteControlGuard::BodyOf(*Refusal));
		}
	}
}

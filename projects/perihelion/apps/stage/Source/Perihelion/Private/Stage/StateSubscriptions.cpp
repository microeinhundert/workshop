#include "Stage/StateSubscriptions.h"

#include "Dom/JsonObject.h"
#include "IWebRemoteControlModule.h"
#include "JsonObjectConverter.h"
#include "Logging/StructuredLog.h"
#include "Modules/ModuleManager.h"
#include "RemoteControlWebsocketRoute.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"

#include "Stage/StageLog.h"

namespace Perihelion
{
	TArray<uint8> FStateSubscriptions::PushOf(const FPerihelionStageState& State)
	{
		const TSharedRef<FJsonObject> Fields = MakeShared<FJsonObject>();
		FJsonObjectConverter::UStructToJsonObject(FPerihelionStageState::StaticStruct(), &State, Fields, 0, 0, nullptr, EJsonObjectConversionFlags::SkipStandardizeCase);

		const TSharedRef<FJsonObject> Push = MakeShared<FJsonObject>();
		Push->SetStringField(TEXT("Type"), TEXT("StageStateChanged"));
		Push->SetObjectField(TEXT("State"), Fields);

		FString Json;
		FJsonSerializer::Serialize(Push, TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&Json));
		const FTCHARToUTF8 Utf8(*Json);

		return TArray<uint8>(reinterpret_cast<const uint8*>(Utf8.Get()), Utf8.Length());
	}

	bool FStateSubscriptions::IsPushDue(const bool bHasSubscribers, const double SecondsSincePush, const TOptional<FPerihelionStageState>& LastPushed, const FPerihelionStageState& State)
	{
		return bHasSubscribers && SecondsSincePush >= 1.0 / PushesPerSecond && (!LastPushed.IsSet() || !(*LastPushed == State));
	}

	void FStateSubscriptions::Start(TFunction<FPerihelionStageState()> InCurrentState)
	{
		CurrentState = MoveTemp(InCurrentState);
		Module = FModuleManager::GetModulePtr<IWebRemoteControlModule>(TEXT("WebRemoteControl"));

		if (!Module)
		{
			UE_LOGFMT(LogPerihelionStage, Log, "Remote Control's web module is not loaded, so the stage pushes no state; clients read it with GetState.");
			return;
		}

		// Bound to the subscriptions' shared owner, so a message that arrives after the stage let them go calls nothing.
		Module->RegisterWebsocketRoute({TEXT("Pushes the stage's state to this client whenever it changes."), SubscribeMessage, FWebSocketMessageDelegate::CreateSP(this, &FStateSubscriptions::Subscribe)});
		Module->RegisterWebsocketRoute({TEXT("Stops pushing the stage's state to this client."), UnsubscribeMessage, FWebSocketMessageDelegate::CreateSP(this, &FStateSubscriptions::Unsubscribe)});
		ClosedHandle = Module->OnWebSocketConnectionClosed().AddSPLambda(this, [this](const FGuid Client) {
			Subscribers.Remove(Client);
		});
	}

	void FStateSubscriptions::Stop()
	{
		Subscribers.Empty();
		LastPushed.Reset();

		if (!Module || !FModuleManager::Get().IsModuleLoaded(TEXT("WebRemoteControl")))
		{
			Module = nullptr;
			return;
		}

		Module->UnregisterWebsocketRoute({FString(), SubscribeMessage, FWebSocketMessageDelegate()});
		Module->UnregisterWebsocketRoute({FString(), UnsubscribeMessage, FWebSocketMessageDelegate()});
		Module->OnWebSocketConnectionClosed().Remove(ClosedHandle);
		Module = nullptr;
	}

	bool FStateSubscriptions::HasSubscribers() const
	{
		return !Subscribers.IsEmpty();
	}

	void FStateSubscriptions::Publish(const FPerihelionStageState& State, const double RealSeconds)
	{
		SecondsSincePush += RealSeconds;

		if (!Module || !IsPushDue(HasSubscribers(), SecondsSincePush, LastPushed, State))
		{
			return;
		}

		const TArray<uint8> Push = PushOf(State);

		for (const FGuid& Subscriber : Subscribers)
		{
			Module->SendWebsocketMessage(Subscriber, Push);
		}

		LastPushed = State;
		SecondsSincePush = 0.0;
	}

	void FStateSubscriptions::Subscribe(const FRemoteControlWebSocketMessage& Message)
	{
		Subscribers.Add(Message.ClientId);

		if (Module && CurrentState)
		{
			Module->SendWebsocketMessage(Message.ClientId, PushOf(CurrentState()));
		}
	}

	void FStateSubscriptions::Unsubscribe(const FRemoteControlWebSocketMessage& Message)
	{
		Subscribers.Remove(Message.ClientId);
	}
}

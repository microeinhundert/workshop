#include "Stage/StateSubscriptions.h"

#include "Backends/JsonStructSerializerBackend.h"
#include "Dom/JsonObject.h"
#include "IWebRemoteControlModule.h"
#include "Logging/StructuredLog.h"
#include "Modules/ModuleManager.h"
#include "Policies/CondensedJsonPrintPolicy.h"
#include "RemoteControlWebsocketRoute.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"
#include "Serialization/MemoryWriter.h"
#include "StructSerializer.h"

#include "Stage/StageLog.h"

namespace Perihelion
{
	TArray<uint8> FStateSubscriptions::PushOf(const FPerihelionStageState& State)
	{
		// The serializer Remote Control answers a call with, so an optional value has one form in both. It writes wide
		// text on many lines, so it is read again to go out short.
		TArray<uint8> Written;
		FMemoryWriter Writer(Written);
		FJsonStructSerializerBackend Backend(Writer, EStructSerializerBackendFlags::Default);
		FStructSerializer::Serialize(State, Backend);
		TSharedPtr<FJsonObject> Fields;
		verify(FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(FString::ConstructFromPtrSize(reinterpret_cast<const UCS2CHAR*>(Written.GetData()), Written.Num() / sizeof(UCS2CHAR))), Fields));

		const TSharedRef<FJsonObject> Push = MakeShared<FJsonObject>();
		Push->SetStringField(TEXT("Type"), TEXT("StageStateChanged"));
		Push->SetObjectField(TEXT("State"), Fields);

		FString Json;
		FJsonSerializer::Serialize(Push, TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&Json));
		const FTCHARToUTF8 Utf8(*Json);

		return TArray<uint8>(reinterpret_cast<const uint8*>(Utf8.Get()), Utf8.Length());
	}

	void FStateSubscriptions::Start(TFunction<FPerihelionStageState()> InCurrentState)
	{
		Module = FModuleManager::GetModulePtr<IWebRemoteControlModule>(TEXT("WebRemoteControl"));

		if (!Module)
		{
			UE_LOGFMT(LogPerihelionStage, Log, "Remote Control's web module is not loaded, so the stage pushes no state; clients read it with GetState.");
			return;
		}

		// Bound to the subscriptions' shared owner, so a message that arrives after the stage let them go calls
		// nothing.
		Module->RegisterWebsocketRoute({TEXT("Pushes the stage's state to this client whenever it changes."), SubscribeMessage, FWebSocketMessageDelegate::CreateSPLambda(this, [this](const FRemoteControlWebSocketMessage& Message) {
			Subscribe(Message.ClientId);
		})});
		Module->RegisterWebsocketRoute({TEXT("Stops pushing the stage's state to this client."), UnsubscribeMessage, FWebSocketMessageDelegate::CreateSPLambda(this, [this](const FRemoteControlWebSocketMessage& Message) {
			Unsubscribe(Message.ClientId);
		})});
		ClosedHandle = Module->OnWebSocketConnectionClosed().AddSPLambda(this, [this](const FGuid Client) {
			Unsubscribe(Client);
		});

		IWebRemoteControlModule* const Server = Module;
		Serve(MoveTemp(InCurrentState), [Server](const FGuid& Client, const TArray<uint8>& Push) {
			Server->SendWebsocketMessage(Client, Push);
		});
	}

	void FStateSubscriptions::Serve(TFunction<FPerihelionStageState()> InCurrentState, FSend InSend)
	{
		CurrentState = MoveTemp(InCurrentState);
		Send = MoveTemp(InSend);
	}

	void FStateSubscriptions::Stop()
	{
		Subscribers.Empty();
		Send = nullptr;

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

		if (!Send || SecondsSincePush < 1.0 / PushesPerSecond)
		{
			return;
		}

		TOptional<TArray<uint8>> Push;

		for (TPair<FGuid, FPerihelionStageState>& Subscriber : Subscribers)
		{
			if (Subscriber.Value == State)
			{
				continue;
			}

			if (!Push)
			{
				Push = PushOf(State);
			}

			Send(Subscriber.Key, *Push);
			Subscriber.Value = State;
		}

		if (Push)
		{
			SecondsSincePush = 0.0;
		}
	}

	void FStateSubscriptions::Subscribe(const FGuid& Client)
	{
		if (!Send || !CurrentState)
		{
			return;
		}

		const FPerihelionStageState State = CurrentState();
		Send(Client, PushOf(State));
		Subscribers.Add(Client, State);
	}

	void FStateSubscriptions::Unsubscribe(const FGuid& Client)
	{
		Subscribers.Remove(Client);
	}
}

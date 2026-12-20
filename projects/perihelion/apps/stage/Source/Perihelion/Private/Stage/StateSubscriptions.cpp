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

	void FStateSubscriptions::Start()
	{
		Module = FModuleManager::GetModulePtr<IWebRemoteControlModule>(TEXT("WebRemoteControl"));

		if (!Module)
		{
			UE_LOGFMT(LogPerihelionStage, Log, "Remote Control's web module is not loaded, so the stage pushes no state; clients read it with GetState.");
			return;
		}

		Module->RegisterWebsocketRoute({TEXT("Pushes the stage's state to this client whenever it changes."), SubscribeMessage, FWebSocketMessageDelegate::CreateRaw(this, &FStateSubscriptions::Subscribe)});
		Module->RegisterWebsocketRoute({TEXT("Stops pushing the stage's state to this client."), UnsubscribeMessage, FWebSocketMessageDelegate::CreateRaw(this, &FStateSubscriptions::Unsubscribe)});
		ClosedHandle = Module->OnWebSocketConnectionClosed().AddLambda([this](const FGuid Client) {
			Subscribers.Remove(Client);
		});
	}

	void FStateSubscriptions::Stop()
	{
		if (!Module || !FModuleManager::Get().IsModuleLoaded(TEXT("WebRemoteControl")))
		{
			Module = nullptr;
			return;
		}

		Module->UnregisterWebsocketRoute({FString(), SubscribeMessage, FWebSocketMessageDelegate()});
		Module->UnregisterWebsocketRoute({FString(), UnsubscribeMessage, FWebSocketMessageDelegate()});
		Module->OnWebSocketConnectionClosed().Remove(ClosedHandle);
		Module = nullptr;
		Subscribers.Empty();
	}

	void FStateSubscriptions::Publish(const FPerihelionStageState& State, const double RealSeconds)
	{
		SecondsSincePush += RealSeconds;

		if (!Module)
		{
			return;
		}

		Latest = PushOf(State);

		if (Latest == LastSent || SecondsSincePush < 1.0 / PushesPerSecond)
		{
			return;
		}

		for (const FGuid& Subscriber : Subscribers)
		{
			Send(Subscriber);
		}

		LastSent = Latest;
		SecondsSincePush = 0.0;
	}

	void FStateSubscriptions::Subscribe(const FRemoteControlWebSocketMessage& Message)
	{
		Subscribers.Add(Message.ClientId);
		Send(Message.ClientId);
	}

	void FStateSubscriptions::Unsubscribe(const FRemoteControlWebSocketMessage& Message)
	{
		Subscribers.Remove(Message.ClientId);
	}

	void FStateSubscriptions::Send(const FGuid& Client) const
	{
		if (Module && !Latest.IsEmpty())
		{
			Module->SendWebsocketMessage(Client, Latest);
		}
	}
}

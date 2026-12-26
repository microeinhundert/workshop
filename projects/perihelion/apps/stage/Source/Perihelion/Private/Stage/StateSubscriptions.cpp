#include "Stage/StateSubscriptions.h"

#include "IWebRemoteControlModule.h"
#include "Logging/StructuredLog.h"
#include "Modules/ModuleManager.h"
#include "RemoteControlWebsocketRoute.h"

#include "Stage/StageLog.h"
#include "Stage/StatePush.h"

namespace Perihelion
{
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

	void FStateSubscriptions::Publish(const TFunctionRef<FPerihelionStageState()>& StateNow, const double RealSeconds)
	{
		SecondsSincePush += RealSeconds;

		if (!Send || SecondsSincePush < 1.0 / PushesPerSecond)
		{
			return;
		}

		const FPerihelionStageState State = StateNow();
		// By what changed for them: clients that were pushed the same state last get one text.
		TArray<TPair<StatePush::FFields, TArray<uint8>>> Pushes;

		for (TPair<FGuid, FPerihelionStageState>& Subscriber : Subscribers)
		{
			const StatePush::FFields Changed = StatePush::ChangedBetween(Subscriber.Value, State);

			if (Changed.IsEmpty())
			{
				continue;
			}

			const TPair<StatePush::FFields, TArray<uint8>>* Push = Pushes.FindByPredicate([&Changed](const TPair<StatePush::FFields, TArray<uint8>>& Written) {
				return Written.Key == Changed;
			});

			if (!Push)
			{
				Push = &Pushes.Emplace_GetRef(Changed, StatePush::ChangesOf(State, Changed));
			}

			Send(Subscriber.Key, Push->Value);
			StatePush::Copy(Changed, State, Subscriber.Value);
		}

		if (!Pushes.IsEmpty())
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
		Send(Client, StatePush::WholeOf(State));
		Subscribers.Add(Client, State);
	}

	void FStateSubscriptions::Unsubscribe(const FGuid& Client)
	{
		Subscribers.Remove(Client);
	}
}

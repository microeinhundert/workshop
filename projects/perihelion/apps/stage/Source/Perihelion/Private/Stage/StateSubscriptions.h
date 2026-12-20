#pragma once

#include "Containers/Set.h"
#include "Misc/Guid.h"
#include "Misc/Optional.h"
#include "Templates/Function.h"
#include "Templates/SharedPointer.h"

#include "PerihelionStageState.h"

class IWebRemoteControlModule;
struct FRemoteControlWebSocketMessage;

namespace Perihelion
{
	/**
	 * The WebSocket clients of Remote Control's own server that asked for the stage's state, and the pushes to them. A client sends `{"MessageName": "stage.subscribe", "Parameters": {}}` to
	 * start and `stage.unsubscribe` to stop; it then gets `{"Type": "StageStateChanged", "State": <GetState's answer>}` at once and again whenever the state changed, at most `PushesPerSecond`
	 * times a second. The routes take nothing else, change nothing on the stage and answer no other client.
	 */
	class FStateSubscriptions : public TSharedFromThis<FStateSubscriptions>
	{
	public:
		/** The most pushes a second. */
		static constexpr double PushesPerSecond = 10.0;

		/** The message that subscribes a client. */
		static constexpr const TCHAR* SubscribeMessage = TEXT("stage.subscribe");

		/** The message that ends a client's subscription. */
		static constexpr const TCHAR* UnsubscribeMessage = TEXT("stage.unsubscribe");

		/** The push of a state: `{"Type": "StageStateChanged", "State": {...}}`, the state's fields named and written as `GetState` answers them, as UTF-8 JSON. */
		static TArray<uint8> PushOf(const FPerihelionStageState& State);

		/**
		 * Whether a push is due: some client subscribes, the last push is at least a `PushesPerSecond` interval of real time ago, and the state differs from the last pushed, all decided before
		 * anything is serialised.
		 */
		static bool IsPushDue(bool bHasSubscribers, double SecondsSincePush, const TOptional<FPerihelionStageState>& LastPushed, const FPerihelionStageState& State);

		/**
		 * Registers the routes on Remote Control's WebSocket server, with where the stage's current state comes from for a client that subscribes; without the server's module loaded, nothing is
		 * served and `GetState` is the only way to read the state.
		 */
		void Start(TFunction<FPerihelionStageState()> CurrentState);

		/** Unregisters the routes and forgets every subscriber. */
		void Stop();

		/** Whether any client subscribes, so the stage makes no state for a push nobody receives. */
		bool HasSubscribers() const;

		/** Counts a span of real time, seconds, which a slowed or frozen world does not stretch, and pushes a state to every subscriber where a push is due. */
		void Publish(const FPerihelionStageState& State, double RealSeconds);

	private:
		/** Adds the client of a message and pushes it the current state. */
		void Subscribe(const FRemoteControlWebSocketMessage& Message);

		/** Removes the client of a message. */
		void Unsubscribe(const FRemoteControlWebSocketMessage& Message);

		/** Remote Control's web module, while the routes are registered. */
		IWebRemoteControlModule* Module = nullptr;

		/** Where the stage's current state comes from. */
		TFunction<FPerihelionStageState()> CurrentState;

		/** The subscribed clients. */
		TSet<FGuid> Subscribers;

		/** The state pushed last; none before the first push. */
		TOptional<FPerihelionStageState> LastPushed;

		/** How long ago the last push went out, seconds. */
		double SecondsSincePush = 0.0;

		/** The handle of the connection-closed subscription. */
		FDelegateHandle ClosedHandle;
	};
}

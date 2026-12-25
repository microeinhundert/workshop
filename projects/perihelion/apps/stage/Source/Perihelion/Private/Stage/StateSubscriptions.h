#pragma once

#include "Containers/Map.h"
#include "Misc/Guid.h"
#include "Templates/Function.h"
#include "Templates/SharedPointer.h"

#include "PerihelionStageState.h"

// NOLINTNEXTLINE(readability-identifier-naming): the interface is the engine's, declared here by its own name.
class IWebRemoteControlModule;
struct FRemoteControlWebSocketMessage;

namespace Perihelion
{
	/**
	 * The WebSocket clients of Remote Control's own server that asked for the stage's state, and the pushes to them. A
	 * client sends `{"MessageName": "stage.subscribe", "Parameters": {}}` to start and `stage.unsubscribe` to stop; it
	 * then gets `{"Type": "StageStateChanged", "State": <GetState's answer>}` at once and again whenever the state
	 * changed from the one it was pushed last, up to a bound a second, so no client gets the same state twice. The
	 * routes take nothing else, change nothing on the stage and answer no other client.
	 */
	class FStateSubscriptions : public TSharedFromThis<FStateSubscriptions>
	{
	public:
		/**
		 * The most pushes a client gets in a second of real time.
		 */
		static constexpr double PushesPerSecond = 10.0;

		/**
		 * The message that subscribes a client.
		 */
		static constexpr const TCHAR* SubscribeMessage = TEXT("stage.subscribe");

		/**
		 * The message that ends a client's subscription.
		 */
		static constexpr const TCHAR* UnsubscribeMessage = TEXT("stage.unsubscribe");

		/**
		 * The push of a state: `{"Type": "StageStateChanged", "State": {...}}`, the state's fields named and written as
		 * `GetState` answers them, as UTF-8 JSON.
		 */
		static TArray<uint8> PushOf(const FPerihelionStageState& State);

		/**
		 * Where a push goes: to one client of Remote Control's WebSocket server.
		 */
		using FSend = TFunction<void(const FGuid& Client, const TArray<uint8>& Push)>;

		/**
		 * Registers the routes on Remote Control's WebSocket server, with where the stage's current state comes from
		 * for a client that subscribes; without the server's module loaded, nothing is served and `GetState` is the
		 * only way to read the state.
		 */
		void Start(TFunction<FPerihelionStageState()> CurrentState);

		/**
		 * Serves the subscribers through a sender of its own, with no route registered: what `Start` does once it found
		 * the server, through the server.
		 */
		void Serve(TFunction<FPerihelionStageState()> CurrentState, FSend Send);

		/**
		 * Unregisters the routes and forgets every subscriber.
		 */
		void Stop();

		/**
		 * Whether any client subscribes, so the stage makes no state for a push nobody receives.
		 */
		bool HasSubscribers() const;

		/**
		 * Counts a span of real time, seconds, which a slowed or frozen world does not stretch, and, once the last push
		 * is at least a `PushesPerSecond` interval of real time ago, pushes a state to every subscriber it differs for
		 * from the state that subscriber was pushed last, serialising it only where one does.
		 */
		void Publish(const FPerihelionStageState& State, double RealSeconds);

		/**
		 * Adds a client and pushes it the current state, its first push.
		 */
		void Subscribe(const FGuid& Client);

		/**
		 * Removes a client.
		 */
		void Unsubscribe(const FGuid& Client);

	private:
		/**
		 * Remote Control's web module, while the routes are registered.
		 */
		IWebRemoteControlModule* Module = nullptr;

		/**
		 * Where the stage's current state comes from.
		 */
		TFunction<FPerihelionStageState()> CurrentState;

		/**
		 * Where a push goes; none while nothing is served.
		 */
		FSend Send;

		/**
		 * The subscribed clients, each with the state it was pushed last.
		 */
		TMap<FGuid, FPerihelionStageState> Subscribers;

		/**
		 * How long ago the last push went out, seconds.
		 */
		double SecondsSincePush = 0.0;

		/**
		 * The handle of the connection-closed subscription.
		 */
		FDelegateHandle ClosedHandle;
	};
}

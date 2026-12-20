#pragma once

#include "CoreMinimal.h"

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
	class FStateSubscriptions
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

		/** Registers the routes on Remote Control's WebSocket server; without its module loaded, nothing is served and `GetState` is the only way to read the state. */
		void Start();

		/** Unregisters the routes and forgets every subscriber. */
		void Stop();

		/** Pushes a state to every subscriber where it changed since the last push and the last push is long enough ago, after a span of real time, seconds, which a slowed or frozen world does not stretch. */
		void Publish(const FPerihelionStageState& State, double RealSeconds);

	private:
		/** Adds the client of a message and pushes it the last state. */
		void Subscribe(const FRemoteControlWebSocketMessage& Message);

		/** Removes the client of a message. */
		void Unsubscribe(const FRemoteControlWebSocketMessage& Message);

		/** Sends the latest push to one client. */
		void Send(const FGuid& Client) const;

		/** Remote Control's web module, while the routes are registered. */
		IWebRemoteControlModule* Module = nullptr;

		/** The subscribed clients. */
		TSet<FGuid> Subscribers;

		/** The push of the latest state, as UTF-8 JSON. */
		TArray<uint8> Latest;

		/** The push that went out last, to tell a change. */
		TArray<uint8> LastSent;

		/** How long ago the last push went out, seconds. */
		double SecondsSincePush = 0.0;

		/** The handle of the connection-closed subscription. */
		FDelegateHandle ClosedHandle;
	};
}

#pragma once

#include "Containers/StringView.h"
#include "Misc/Guid.h"
#include "Templates/Function.h"
#include "Templates/SharedPointer.h"

class IWebRemoteControlModule;

namespace Perihelion
{
	/**
	 * How a WebSocket client of Remote Control's own server stores drawings. An `http` message is answered at once, and
	 * drawings take up to seconds to build, so the call has a message of the stage's own, which is answered once they
	 * are stored or refused. It has the same `Parameters` and the same form of answer: `{"RequestId": 1,
	 * "ResponseCode": 200, "ResponseBody": {…}}`. Everything the guard checks of a request, it checks of this one, and
	 * the engine checks the passphrase, the address and the origin before it.
	 */
	class FDrawingMessage : public TSharedFromThis<FDrawingMessage>
	{
	public:
		/**
		 * The message's name.
		 */
		static constexpr const TCHAR* Name = TEXT("stage.setScreenDrawings");

		/**
		 * Where an answer goes: to one client of the server, or nowhere once that client has gone.
		 */
		using FSend = TFunction<void(const FGuid& Client, const TArray<uint8>& Answer)>;

		/**
		 * Registers the message on Remote Control's WebSocket server, where its module is loaded.
		 */
		void Start();

		/**
		 * Unregisters it.
		 */
		void Stop();

		/**
		 * Takes a message of a client, whose `Parameters` are given as their JSON text, and answers it now or later.
		 */
		static void Receive(const FGuid& Client, FStringView Parameters, const FSend& Send);

	private:
		/**
		 * Remote Control's web module, while the message is registered.
		 */
		IWebRemoteControlModule* Module = nullptr;
	};
}

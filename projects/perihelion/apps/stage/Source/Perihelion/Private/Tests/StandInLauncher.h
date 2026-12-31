#pragma once

#include <atomic>

#include "CoreMinimal.h"
#include "HttpResultCallback.h"
#include "HttpRouteHandle.h"
#include "HttpServerResponse.h"
#include "Templates/UnrealTemplate.h"

#if WITH_DEV_AUTOMATION_TESTS

class IHttpRouter;

namespace Perihelion
{
	/**
	 * What answers in the Launcher's place while a check runs: a server on the loopback
	 * address that serves what the check hands it, for as long as it lives. Nothing of
	 * it works by itself: the check has the server and the client take their turns.
	 */
	class FStandInLauncher : public FNoncopyable
	{
	public:
		/**
		 * Listens on a port. Each check takes its own, since the system holds one back for a while after its use.
		 */
		explicit FStandInLauncher(int32 Port);

		/**
		 * Stops listening, and answers nothing that still waits.
		 */
		~FStandInLauncher();

		/**
		 * Whether it listens.
		 */
		bool Listens() const;

		/**
		 * Serves bytes at a path, with a code of its own and, where it sends the client on, the address to go to.
		 */
		void Serve(const FString& Path, const TArray<uint8>& Bytes, EHttpServerResponseCodes Code = EHttpServerResponseCodes::Ok, const FString& Location = FString());

		/**
		 * Promises a file of some length, bytes, at a path and hangs up in the middle: no more comes than these bytes.
		 */
		void ServeCut(const FString& Path, const TArray<uint8>& Bytes, int64 Promised);

		/**
		 * Takes what is asked at a path and does not answer it until it
		 * is told to, as a voice that is still speaking does for a while.
		 */
		void Hold(const FString& Path);

		/**
		 * How many requests wait for an answer.
		 */
		int32 Held() const;

		/**
		 * Answers every request that waits with these bytes.
		 */
		void Answer(const TArray<uint8>& Bytes);

		/**
		 * How many requests of this program have ended, in an answer or without, since this began to listen.
		 */
		int32 Ended() const;

		/**
		 * Has the server and the client take one turn each, without waiting.
		 */
		static void Turn();

		/**
		 * Has both work until something holds, or for five seconds.
		 */
		static void Work(const TFunctionRef<bool()>& IsDone);

		/**
		 * A tone of a pitch, Hz, some seconds long and loud from its first swing, in
		 * the kind of file the Launcher's voice comes in: 24 kHz, 16 bits, one channel.
		 */
		static TArray<uint8> Tone(double Pitch, double Seconds);

		/**
		 * Nothing, some seconds long, in the same kind of file.
		 */
		static TArray<uint8> Silence(double Seconds);

		/**
		 * A noise that is the same every time and nowhere like itself, some seconds long, in the same kind of file:
		 * where in it a stretch of samples lies can be told to the sample.
		 */
		static TArray<uint8> Noise(double Seconds);

		/**
		 * Something like speech, some seconds long, in the same kind of file: a low voice's tone
		 * with its overtones, loudest where a mouth makes them loud, in syllables, and as loud as
		 * the Launcher's voice is, whose loudest sample is 1 dB under full scale. It says nothing.
		 */
		static TArray<uint8> Speech(double Seconds);

		/**
		 * Something like a finished track, some seconds long, 48 kHz in two channels: a bass, a chord and
		 * a kick on every beat, pressed against full scale as loud masters are.
		 */
		static TArray<uint8> Music(double Seconds);

	private:
		/**
		 * The port.
		 */
		int32 Port = 0;

		/**
		 * What takes the requests.
		 */
		TSharedPtr<IHttpRouter> Router;

		/**
		 * What a request asks it, by its handle.
		 */
		TArray<FHttpRouteHandle> Routes;

		/**
		 * The answers that wait to be given.
		 */
		TSharedRef<TArray<FHttpResultCallback>> Waiting = MakeShared<TArray<FHttpResultCallback>>();

		/**
		 * How many requests have ended, which the client counts on whatever thread one ends on.
		 */
		TSharedRef<std::atomic<int32>> Done = MakeShared<std::atomic<int32>>(0);

		/**
		 * What counts them.
		 */
		FDelegateHandle Counting;
	};
}

#endif

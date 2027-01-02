#pragma once

#include "CoreMinimal.h"

#include "Screens/PlayedUse.h"
#include "Screens/ScreenDrawing.h"
#include "ShowFrame.h"

namespace Perihelion
{
	class FMusic;

	/**
	 * Something the desk can play: a show's state, its rig and its pictures as a pure function of seconds of its own.
	 * It never changes once it is made, so several threads may ask it at once. Every state carries the source that made
	 * it (`FShowState::Source`), and whoever has the state asks that source for the rest of the frame, whatever it is.
	 */
	class IPlaybackSource : public TSharedFromThis<IPlaybackSource>
	{
	public:
		/**
		 * Lets go of it.
		 */
		virtual ~IPlaybackSource() = default;

		/**
		 * The source a state came from; the built-in score for a state that nothing played.
		 */
		static const IPlaybackSource& Of(const FShowState& State);

		/**
		 * The show's state at one of its moments, seconds.
		 */
		FShowState StateAt(double Seconds) const;

		/**
		 * A frame of a state of its own with nothing in it but the trusses, as it hangs them.
		 */
		FShowFrame HungFrom(const FShowState& State) const;

		/**
		 * The rig's frame for a state of its own but for the light of the screens (`FShowFrame::Picture`), which is
		 * black: it takes as long to measure as the rest, and pictures laid over the show's give another.
		 */
		FShowFrame RigFrom(const FShowState& State) const;

		/**
		 * The music its state's clock runs on, which says where a moment stands in the acts and
		 * the phrases, and how much energy it has, to whoever moves to it without being lit by it.
		 */
		virtual const FMusic& Music() const = 0;

		/**
		 * Has all else that hangs on the beat follow the beat of a state's clock, which somebody
		 * else than playback set there. A source whose state has more than one time in it does nothing.
		 */
		virtual void FollowBeat(FShowState& /*State*/) const
		{
		}

		/**
		 * Gives the heads, the lasers, the strobes, the pixel lines and the audience of a frame
		 * what they play in its state, each on its truss as that hangs in the frame, which need
		 * not be where the source hung it. A head whose gobo wheel waits has the slot it waits
		 * at, by the head's place in the rig; none waits where the list is empty.
		 */
		virtual void Light(FShowFrame& Frame, TConstArrayView<TOptional<int32>> WaitingGobos) const = 0;

		/**
		 * The pictures its screens show in a state at a moment of its clock, on no face yet, the lowest first.
		 */
		virtual TArray<FScreenUseDrawing> PicturesFrom(const FScreenState& Screens, const FShowClock& Clock) const = 0;

		/**
		 * The uses those pictures are at a moment of its clock, for a source that shows nothing else: two that
		 * show the same uses show the same pictures. None for a source whose pictures are no uses.
		 */
		virtual TOptional<TArray<FPlayedUse>> UsesAt(const FShowClock& /*Clock*/) const
		{
			return {};
		}

		/**
		 * Hangs the trusses of a frame as its state has them.
		 */
		virtual void Hang(FShowFrame& Frame) const = 0;

		/**
		 * Whether Clips play it, which may ask for any flash at any
		 * beat. The built-in show keeps to the limit by itself.
		 */
		virtual bool HasClips() const
		{
			return false;
		}

	protected:
		/**
		 * Makes the state at one of its moments, seconds; `StateAt` says whose it is.
		 */
		virtual FShowState MakeState(double Seconds) const = 0;
	};
}

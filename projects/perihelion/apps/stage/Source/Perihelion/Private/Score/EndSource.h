#pragma once

#include "CoreMinimal.h"

#include "Score/ScoreSource.h"

namespace Perihelion
{
	/**
	 * What follows a show that is over, as a source: a stage that is dark in its haze, for as long as nobody
	 * plays on. Every light is out and every screen black, the rig and the trusses stand as the show left
	 * them, what it fired plays out, and the audience and the performer come to rest
	 * (`FCrowdState::EndSeconds`). The programmer lights nothing in it: what is held comes back with the show.
	 */
	class FEndSource final : public IPlaybackSource
	{
	public:
		/**
		 * The end of a show whose last step falls at a moment of its score, seconds.
		 */
		FEndSource(TSharedRef<const IScoreSource> InShow, double LastSeconds);

		/**
		 * The music of the score, on whose clock the show ended.
		 */
		const FMusic& Music() const override;
		/**
		 * The trusses as they hung at the show's last step.
		 */
		void Hang(FShowFrame& Frame) const override;
		/**
		 * The heads as they stood at the show's last step, dark, and an audience that comes to rest.
		 */
		void Light(FShowFrame& Frame, TConstArrayView<TOptional<int32>> WaitingGobos) const override;
		/**
		 * No picture at all.
		 */
		TArray<FScreenUseDrawing> PicturesFrom(const FScreenState& Screens, const FShowClock& Clock) const override;

	protected:
		/**
		 * The show's last state, as many seconds after its end: the clock's seconds run on, and its beat stands.
		 */
		FShowState MakeState(double Seconds) const override;

	private:
		/**
		 * The score that was played.
		 */
		const TSharedRef<const IScoreSource> Show;

		/**
		 * The show's state at its last step.
		 */
		const FShowState Last;

		/**
		 * When the show ended, on its score's clock, seconds: up to the score's length, where that would begin again.
		 */
		const double EndSeconds;
	};
}

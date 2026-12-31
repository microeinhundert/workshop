#pragma once

#include "CoreMinimal.h"

#include "Score/ScoreSource.h"

namespace Perihelion
{
	struct FWallName;

	/**
	 * The opening (`Opening.h`) as a source: from its own first second to its end,
	 * and past it the score it leads into, with what it struck ringing on in there.
	 */
	class FOpeningSource final : public IPlaybackSource
	{
	public:
		/**
		 * An opening that leads into a score, with a name on the LED wall where it is given one.
		 */
		explicit FOpeningSource(TSharedRef<const IScoreSource> InInto, TSharedPtr<const FWallName> InName = nullptr);

		/**
		 * The name it shows; null where it has none.
		 */
		const TSharedPtr<const FWallName>& Name() const;

		/**
		 * The music of the score, whose last beats its own state's clock runs up through.
		 */
		const FMusic& Music() const override;
		/**
		 * As the score does: its own state takes no held beat before it has ended.
		 */
		void FollowBeat(FShowState& State) const override;
		/**
		 * Its own rise to the first pose of the score while it plays, and the score's trusses after it.
		 */
		void Hang(FShowFrame& Frame) const override;
		/**
		 * Its own few lamps while it plays, and the score's rig with the hit ringing on in it after it.
		 */
		void Light(FShowFrame& Frame, TConstArrayView<TOptional<int32>> WaitingGobos) const override;
		/**
		 * Its shots while it plays, and the score's pictures under the hit as that rings out.
		 */
		TArray<FScreenUseDrawing> PicturesFrom(const FScreenState& Screens, const FShowClock& Clock) const override;

	protected:
		/**
		 * A moment of its own from 0 to its end, and past that the score's from its first beat on.
		 */
		FShowState MakeState(double Seconds) const override;

	private:
		/**
		 * The score it leads into.
		 */
		const TSharedRef<const IScoreSource> Into;

		/**
		 * The name.
		 */
		const TSharedPtr<const FWallName> Shown;
	};
}

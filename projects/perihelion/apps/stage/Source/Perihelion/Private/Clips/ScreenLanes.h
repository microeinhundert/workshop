#pragma once

#include "Containers/Array.h"
#include "Containers/ArrayView.h"

#include "Clips/LaneTimes.h"
#include "Clips/ScreenClip.h"
#include "ScreenContent.h"
#include "ScreenUsePanel.h"
#include "Screens/PlayedUse.h"
#include "Stage/ScreenDrawings.h"

namespace Perihelion
{
	class FClipMusic;

	/**
	 * A picture of a Clip that shows at a beat.
	 */
	struct FShownPicture
	{
		/**
		 * Its Lane, by its place among those that play the Screens.
		 */
		int32 Lane = 0;

		/**
		 * Its Clip, by its place there.
		 */
		int32 Clip = 0;

		/**
		 * Its entry, by its place in the Clip or in the list of its Look.
		 */
		int32 Entry = 0;

		/**
		 * The panels it shows on: those on which nothing above it has come in whole.
		 */
		TArray<FScreenUsePanel> Panels;

		/**
		 * How it comes in over what is below it, or goes out.
		 */
		EScreenCrossing Crossing = EScreenCrossing::Cut;

		/**
		 * How far it has come in, over 0 to 1.
		 */
		double Crossed = 1.0;
	};

	/**
	 * What the Clips of some Lanes show on the Screens at any beat, as
	 * `projects/perihelion/packages/score/SPECIFICATION.md` says it, whose rules the words in bold name. The answer
	 * to a beat depends on the beat alone (**pure-moment**), so several threads may ask at once.
	 */
	class FScreenLanes
	{
	public:
		/**
		 * The Lanes, the lowest first.
		 */
		explicit FScreenLanes(TConstArrayView<FScreenLane> InLanes);

		/**
		 * The pictures that show at a beat, the lowest first (**picture-order**, **picture-crossing**).
		 */
		TArray<FShownPicture> ShownAt(double Beat) const;

		/**
		 * The same as uses: what they are at the beat on the clocks of their Clips,
		 * which play by a music and show some drawings by their names.
		 */
		TArray<FPlayedUse> UsesAt(double Beat, const FClipMusic& Music, const FScreenDrawings& Drawings) const;

		/**
		 * What a shown picture is.
		 */
		const FPreparedPicture& PictureOf(const FShownPicture& Shown) const;

		/**
		 * Which Clip of the Score shows it.
		 */
		const FClipPlace& ClipOf(const FShownPicture& Shown) const;

		/**
		 * At most what the pictures that show at a beat draw together a texel on one panel, told from
		 * the Clips alone: where that is little enough, nobody has to lay them on their panels to know.
		 */
		int32 MostCostAt(double Beat) const;

		/**
		 * The beats at which other pictures may begin to show than just before, in the order of time.
		 */
		TArray<double> Changes() const;

	private:
		/**
		 * A Lane.
		 */
		struct FLane
		{
			/**
			 * When its Clips play.
			 */
			FLaneTimes Times;

			/**
			 * The Clips.
			 */
			FScreenLane Clips;
		};

		/**
		 * Lays a picture over those that show already, which it hides where it has come in whole.
		 */
		static void Lay(FShownPicture&& Picture, TArray<FShownPicture>& Shown);

		/**
		 * Lays what the Clip before one leaves while that fades in: whole beneath
		 * it on the panels they share, and going out on those that it has alone.
		 */
		void LayBefore(int32 Lane, int32 Clip, double FadedIn, TArray<FShownPicture>& Shown) const;

		/**
		 * The Lanes.
		 */
		TArray<FLane> Lanes;
	};
}

#pragma once

#include "Containers/Array.h"
#include "Containers/ArrayView.h"

#include "Stage/LaidPicture.h"

namespace Perihelion
{
	/**
	 * A picture that an entry of a Clip lays on panels.
	 */
	struct FPreparedPicture
	{
		/**
		 * The picture, on the panels that no later entry covers.
		 */
		FLaidPicture Laid;

		/**
		 * How many pictures a texel of it draws (`ScreenStackCost`).
		 */
		int32 Cost = 1;
	};

	/**
	 * What some entries set on the Screens, one after the other, made ready once.
	 */
	class FPreparedScreens
	{
	public:
		/**
		 * These pictures, each covering the ones before it on the panels both are on
		 * (`projects/perihelion/packages/score/SPECIFICATION.md`, **picture-order**).
		 */
		explicit FPreparedScreens(TArray<FPreparedPicture> InPictures);

		/**
		 * The pictures, one for each entry.
		 */
		TConstArrayView<FPreparedPicture> Pictures() const;

		/**
		 * Whether one of them is on a panel, by the panel's place in `ScreenPanels::All()`.
		 */
		bool Covers(int32 Panel) const;

	private:
		/**
		 * The pictures.
		 */
		TArray<FPreparedPicture> Laid;
	};
}

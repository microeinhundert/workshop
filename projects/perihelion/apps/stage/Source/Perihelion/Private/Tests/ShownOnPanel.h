#pragma once

#include "CoreMinimal.h"

#include "Score.h"
#include "Score/Opening.h"
#include "ScreenAtlas.h"
#include "Screens/ScreenLight.h"
#include "Screens/ScreenPanels.h"
#include "Screens/ScreenPictures.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What a panel shows of the opening's pictures, for the Specs of its shots.
 */
namespace Perihelion::ShownOnPanel
{
	/**
	 * The screens' pictures at a beat of the opening.
	 */
	inline FScreenDrawing DrawingAt(const double Beat)
	{
		return ScreenPictures::DrawingOf(Opening::RigFrom(Opening::StateAt(Beat * 60.0 / Score::Tempo)));
	}

	/**
	 * What a panel shows of some pictures at a place of its own, from -1 to 1 each way.
	 */
	inline FLinearColor At(const FScreenDrawing& Drawing, const int32 Panel, const FVector2D& Within)
	{
		const ScreenAtlas::FFace& Face = ScreenAtlas::Faces()[ScreenPanels::All()[Panel].Front];
		FLinearColor Color = FLinearColor::Black;

		for (const FScreenUseDrawing& Use : Drawing.Uses)
		{
			for (const ScreenText::FStageFaceMap& Map : Use.Faces)
			{
				if (Face.Corner == FIntPoint(Map.CornerAcross, Map.CornerDown))
				{
					Color = ScreenLight::ComposedOver(Color, Use, Map, Within);
				}
			}
		}

		return ScreenLight::HeldToWhite(Color);
	}
}

#endif

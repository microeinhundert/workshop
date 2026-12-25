#pragma once

#include "Screens/ScreenDrawing.h"

/**
 * The screens' content worked out by the processor, from the same text the shaders draw it with: for whoever must know
 * how bright the screens are before the graphics card has drawn them.
 */
namespace Perihelion::ScreenLight
{
	/**
	 * The colour of a stack of layers at a place of a face, across and up from its centre, each -1 to 1; linear, 1 for
	 * a panel's full white, and not yet held to it.
	 */
	FLinearColor ColorAt(TConstArrayView<ScreenText::FStageScreenLayer> Layers, const ScreenText::FStageFaceMap& Face, const FVector2D& Within);

	/**
	 * The colour of a use's picture at such a place, crossed as far as it is and held to the panels' full white.
	 */
	FLinearColor ColorAt(const FScreenUseDrawing& Use, const ScreenText::FStageFaceMap& Face, const FVector2D& Within);
}

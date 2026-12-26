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
	 * The colour of such a place once a use's picture has come in, as far as it has, over the colour beneath, neither
	 * held to full white.
	 */
	FLinearColor ComposedOver(const FLinearColor& Beneath, const FScreenUseDrawing& Use, const ScreenText::FStageFaceMap& Face, const FVector2D& Within);

	/**
	 * A colour held to the panels' full white, as they are once every picture is in.
	 */
	FLinearColor HeldToWhite(const FLinearColor& Color);

	/**
	 * What a face shows at such a place of pictures that it shows alike, each over the one before.
	 */
	FLinearColor ColorAt(TConstArrayView<FScreenUseDrawing> Uses, const ScreenText::FStageFaceMap& Face, const FVector2D& Within);
}

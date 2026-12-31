#pragma once

#include "PerihelionScreenUse.h"
#include "ScreenContent.h"
#include "Stage/ScreenDrawings.h"
#include "Svg/SvgCost.h"

/**
 * What a stack of the screens costs to draw.
 */
namespace Perihelion::ScreenStackCost
{
	/**
	 * How the effects of a layer bend its drawing, each by its kind's row (`FScreenEffectCost`).
	 */
	SvgCost::FBend BendOf(TConstArrayView<FScreenEffect> Effects);

	/**
	 * How many pictures a texel of each layer of a stack draws at most in a use, whose overrides are laid over
	 * it: one, or for a drawing what it costs (`SvgCost::PicturesAt`), times what its effects cost it by their
	 * kinds' rows (`FScreenEffectCost`): its echoes, the parts of its colours and the places of its steps.
	 * An effect counts whatever its `Size` and `Amount` and at a `Wet` of 0 too, since a channel can
	 * bring it in at any moment. What a phaser or a swing moves counts where it costs the most.
	 *
	 * The graphics card has the colours beside a texel at hand, so a posterised layer costs three times as much only
	 * for the desk, which takes the light of the panels at every step.
	 *
	 * A drawing is counted by the panels the use covers: one that each of them shows whole costs more a texel the
	 * coarser they are, and counts by the mean over their texels. One the desk does not hold counts as one picture.
	 *
	 * A layer's mask counts beside it, by what its drawing costs times its
	 * own echoes: it has no colours to part and no light to cut into steps.
	 */
	TArray<int32> PicturesOf(TConstArrayView<FPerihelionScreenLayer> Stack, const FPerihelionScreenUse& Use, const FScreenDrawings& Drawings);
}

#pragma once

#include "PerihelionScreenLayerParameters.h"

/**
 * The drawings that mask the layers of the screens' content.
 */
namespace Perihelion::ScreenMasks
{
	/**
	 * The effects a mask takes (`FScreenEffectKind::bFitsMask`), in the order of their enum.
	 */
	TConstArrayView<EPerihelionScreenEffectKind> Effects();

	/**
	 * A mask as the parameters of the layer it is held and counted as, one of the generator `Drawing`: each of its
	 * fields but its inversion is the layer's of the same name.
	 */
	FPerihelionScreenLayerParameters AsLayer(const FPerihelionScreenMask& Mask);
}

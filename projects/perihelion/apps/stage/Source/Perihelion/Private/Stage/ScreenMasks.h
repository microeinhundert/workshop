#pragma once

#include "PerihelionScreenLayerParameters.h"

/**
 * The drawings that mask the layers of the screens' content.
 */
namespace Perihelion::ScreenMasks
{
	/**
	 * The effects a mask takes, in the order of their enum: those that move its drawing or repeat it. The others work
	 * on colours or light, and it has neither.
	 */
	inline constexpr EPerihelionScreenEffectKind Effects[] = {
		EPerihelionScreenEffectKind::Pixelate,
		EPerihelionScreenEffectKind::Twirl,
		EPerihelionScreenEffectKind::Warp,
		EPerihelionScreenEffectKind::Glitch,
		EPerihelionScreenEffectKind::ZoomPulse,
		EPerihelionScreenEffectKind::Echo,
	};

	/**
	 * A mask as the parameters of the layer it is held and counted as, one of the generator `Drawing`: each of its
	 * fields but its inversion is the layer's of the same name.
	 */
	FPerihelionScreenLayerParameters AsLayer(const FPerihelionScreenMask& Mask);
}

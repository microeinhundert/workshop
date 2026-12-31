#include "Stage/HeldDrawingElement.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The range of both its numbers, which are shares.
		 */
		constexpr CommandRanges::FRange Share{0.0, 1.0};
	}

	FHeldDrawingElement::FHeldDrawingElement(const FPerihelionScreenDrawingElement& Asked) : Id(Asked.Id), Color(Asked.Color)
	{
		Level.Hold(FNumberCommand(Asked.Level), {}, {});
		Draw.Hold(FNumberCommand(Asked.Draw), {}, {});
	}

	void FHeldDrawingElement::Harden(const FPerihelionColorPreset& Removed)
	{
		if (Color)
		{
			FColorPresets::Harden(*Color, Removed);
		}
	}

	bool FHeldDrawingElement::IsRunning() const
	{
		return Level.IsRunning() || Draw.IsRunning();
	}

	FScreenDrawingElement FHeldDrawingElement::At(const FDeskMoment& Moment, const double Drawn) const
	{
		FScreenDrawingElement Element{.Id = Id};
		Element.Level = Level.Over(Element.Level, Moment.Clock, Share);

		if (Color)
		{
			Element.Color = Moment.Presets.ColorOf(*Color, Moment.Palette);
		}

		if (Draw.IsHeld())
		{
			Element.Draw = Draw.Over(Drawn, Moment.Clock, Share);
		}

		return Element;
	}
}

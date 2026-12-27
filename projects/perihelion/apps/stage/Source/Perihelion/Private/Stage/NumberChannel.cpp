#include "Stage/NumberChannel.h"

namespace Perihelion
{
	FHeldNumber::FTurns TurnsOf(const EMirrored Mirrored, const FPerihelionSelection& Selection, const bool bIsPlaceMirrored)
	{
		if (!bIsPlaceMirrored)
		{
			return {};
		}

		const double Pan = Selection.bIsPanMirrored ? -1.0 : 1.0;
		const double Tilt = Selection.bIsTiltMirrored ? -1.0 : 1.0;

		switch (Mirrored)
		{
			case EMirrored::Never:
				return {};
			case EMirrored::Pan:
				return {.Values = Pan, .Swing = Pan};
			case EMirrored::Tilt:
				return {.Values = Tilt, .Swing = Tilt};
			case EMirrored::TiltSwing:
				return {.Swing = Tilt};
		}

		checkNoEntry();
		return {};
	}

	TOptional<CommandRanges::FRange> RangeOfValues(const TCHAR* const Parameters, const TCHAR* const Path)
	{
		const CommandRanges::FDeclared* const Declared = CommandRanges::Find(FString::Printf(TEXT("%s.%s.Values[]"), Parameters, Path));
		const CommandRanges::FRange* const Range = Declared ? Declared->Bound.TryGet<CommandRanges::FRange>() : nullptr;

		return Range ? TOptional<CommandRanges::FRange>(*Range) : TOptional<CommandRanges::FRange>();
	}
}

#include "PerihelionCrowd.h"

const FPerihelionCrowdMotionClip& UPerihelionCrowd::Clip(const EPerihelionCrowdMotion Motion) const
{
	check(Motions.Num() == PerihelionCrowdMotionCount);

	return Motions[static_cast<int32>(Motion)];
}

namespace Perihelion::CrowdAssets
{
	FString Path(const FStringView Name)
	{
		return FString::Printf(TEXT("/Game/Generated/Crowd/%.*s"), Name.Len(), Name.GetData());
	}
}

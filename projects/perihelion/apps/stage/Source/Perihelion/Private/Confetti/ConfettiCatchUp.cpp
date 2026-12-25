#include "ConfettiCatchUp.h"

namespace Perihelion::ConfettiCatchUp
{
	FFrameWork::FFrameWork(const bool bIsBounded) : Left(bIsBounded ? MostWork : MAX_int64)
	{
	}

	int32 FFrameWork::Take(const int32 Pieces, const int32 Behind)
	{
		const int64 Taken = FMath::Min<int64>(Behind, Left / FMath::Max(Pieces, 1));
		Left -= Taken * Pieces;
		return static_cast<int32>(Taken);
	}

	bool FCaptureWait::Waits(const bool bHasCaughtUp)
	{
		Settled = bHasCaughtUp ? FMath::Min(Settled + 1, SettlingFrames) : 0;
		return Settled < SettlingFrames;
	}
}

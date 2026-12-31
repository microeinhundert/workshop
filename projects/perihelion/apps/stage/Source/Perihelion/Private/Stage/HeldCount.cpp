#include "Stage/HeldCount.h"

#include "Stage/Phasers.h"

namespace Perihelion
{
	void FHeldCount::Hold(const FPerihelionCounts& Command, const TSharedPtr<const FPerihelionCountPhaser>& Phaser, const FSpreadPlace& Place)
	{
		if (!Command.Values.IsEmpty())
		{
			Base.Set<int32>(Command.Values[Place.Among(Command.Values.Num(), true).To]);
		}
		else if (!Command.Phaser.Steps.IsEmpty())
		{
			Base.Set<FRunning>({.Phaser = Phaser, .Delay = Place.DelayOver(Phaser->Phases)});
		}
	}

	bool FHeldCount::IsHeld() const
	{
		return !Base.IsType<FEmptyVariantState>();
	}

	bool FHeldCount::IsRunning() const
	{
		return Base.IsType<FRunning>();
	}

	int32 FHeldCount::Over(const int32 Shown, const FPhaserClock& Clock) const
	{
		if (const FRunning* const Running = Base.TryGet<FRunning>())
		{
			return Running->Phaser->Steps[Phasers::At(*Running->Phaser, Clock, Running->Delay).To].Value;
		}

		const int32* const Value = Base.TryGet<int32>();

		return Value ? *Value : Shown;
	}
}

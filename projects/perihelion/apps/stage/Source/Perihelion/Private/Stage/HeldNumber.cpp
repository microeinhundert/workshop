#include "Stage/HeldNumber.h"

#include "Stage/Phasers.h"

namespace Perihelion
{
	void FHeldNumber::Hold(const FNumberCommand& Command, const FSpreadPlace& Place, const FTurns& Turns)
	{
		if (!Command.IsSet())
		{
			return;
		}

		if (!Command.Values.IsEmpty())
		{
			const FBetween Taken = Place.Among(Command.Values.Num(), Command.bIsStepped);
			Base.Set<double>(FMath::Lerp(Command.Values[Taken.From], Command.Values[Taken.To], Taken.Share) * Turns.Values);
		}
		else if (Command.Phaser)
		{
			Base.Set<FRunning>({.Phaser = Command.Phaser, .Delay = Place.DelayOver(Command.Phaser->Phases), .Turn = Turns.Values});
		}

		Swing = Command.Swing ? FRunning{.Phaser = Command.Swing, .Delay = Place.DelayOver(Command.Swing->Phases), .Turn = Turns.Swing} : FRunning();
	}

	void FHeldNumber::Reset()
	{
		*this = {};
	}

	bool FHeldNumber::IsHeld() const
	{
		return !Base.IsType<FEmptyVariantState>() || Swing.Phaser;
	}

	bool FHeldNumber::IsRunning() const
	{
		return Base.IsType<FRunning>() || Swing.Phaser;
	}

	double FHeldNumber::Over(const double Shown, const double Beat, const TOptional<CommandRanges::FRange>& Range) const
	{
		const double* const Value = Base.TryGet<double>();
		const FRunning* const Running = Base.TryGet<FRunning>();
		double Now = Shown;

		if (Value)
		{
			Now = *Value;
		}
		else if (Running)
		{
			Now = At(*Running, Beat);
		}

		if (!Swing.Phaser)
		{
			return Now;
		}

		Now += At(Swing, Beat);

		return Range ? FMath::Clamp(Now, Range->Lowest, Range->Highest) : Now;
	}

	double FHeldNumber::At(const FRunning& Running, const double Beat)
	{
		const FBetween Between = Phasers::At(*Running.Phaser, Beat, Running.Delay);
		const TArray<FPerihelionNumberStep>& Steps = Running.Phaser->Steps;

		return FMath::Lerp(Steps[Between.From].Value, Steps[Between.To].Value, Between.Share) * Running.Turn;
	}
}

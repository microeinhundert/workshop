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

	bool FHeldNumber::IsHeld() const
	{
		return !Base.IsType<FEmptyVariantState>() || Swing.Phaser;
	}

	bool FHeldNumber::IsRunning() const
	{
		return Base.IsType<FRunning>() || Swing.Phaser;
	}

	bool FHeldNumber::StandsAt(const double Value) const
	{
		const double* const Still = Base.TryGet<double>();

		return Still != nullptr && *Still == Value && !Swing.Phaser;
	}

	double FHeldNumber::Over(const double Shown, const FPhaserClock& Clock, const TOptional<CommandRanges::FRange>& Range) const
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
			Now = At(*Running, Clock);
		}

		if (!Swing.Phaser)
		{
			return Now;
		}

		Now += At(Swing, Clock);

		return Range ? FMath::Clamp(Now, Range->Lowest, Range->Highest) : Now;
	}

	double FHeldNumber::At(const FRunning& Running, const FPhaserClock& Clock)
	{
		const FBetween Between = Phasers::At(*Running.Phaser, Clock, Running.Delay);
		const TArray<FPerihelionNumberStep>& Steps = Running.Phaser->Steps;

		return FMath::Lerp(Steps[Between.From].Value, Steps[Between.To].Value, Between.Share) * Running.Turn;
	}
}

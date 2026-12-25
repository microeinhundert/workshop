#include "Stage/HeldColor.h"

#include "Stage/Phasers.h"

namespace Perihelion
{
	bool FHeldColor::Hold(const FPerihelionColors& Command, const TSharedPtr<FPerihelionColorPhaser>& Phaser, const FSpreadPlace& Place)
	{
		if (!Command.Values.IsEmpty())
		{
			const FBetween Taken = Place.Among(Command.Values.Num(), Command.bIsStepped);
			Base.Set<FBlend>({.From = Command.Values[Taken.From], .To = Command.Values[Taken.To], .Share = Taken.Share});

			return true;
		}

		if (!Command.Phaser.Steps.IsEmpty())
		{
			Base.Set<FRunning>({.Phaser = Phaser, .Delay = Place.DelayOver(Phaser->Phases)});

			return true;
		}

		return false;
	}

	void FHeldColor::Harden(const FPerihelionColorPreset& Removed)
	{
		if (FBlend* const Blend = Base.TryGet<FBlend>())
		{
			FColorPresets::Harden(Blend->From, Removed);
			FColorPresets::Harden(Blend->To, Removed);
		}
		else if (const FRunning* const Running = Base.TryGet<FRunning>())
		{
			// The heads of an entry share the steps, so the first to come here hardens them for all.
			for (FPerihelionColorStep& Step : Running->Phaser->Steps)
			{
				FColorPresets::Harden(Step.Value, Removed);
			}
		}
	}

	bool FHeldColor::IsHeld() const
	{
		return !Base.IsType<FEmptyVariantState>();
	}

	TOptional<FLinearColor> FHeldColor::At(const FDeskMoment& Moment) const
	{
		if (const FBlend* const Blend = Base.TryGet<FBlend>())
		{
			return Blended(Blend->From, Blend->To, Blend->Share, Moment);
		}

		if (const FRunning* const Running = Base.TryGet<FRunning>())
		{
			const FBetween Between = Phasers::At(*Running->Phaser, Moment.Beat, Running->Delay);
			const TArray<FPerihelionColorStep>& Steps = Running->Phaser->Steps;

			return Blended(Steps[Between.From].Value, Steps[Between.To].Value, Between.Share, Moment);
		}

		return {};
	}

	FLinearColor FHeldColor::Blended(const FPerihelionColor& From, const FPerihelionColor& To, const double Share, const FDeskMoment& Moment)
	{
		const FLinearColor Reached = Moment.Presets.ColorOf(To, Moment.Palette);

		return Share < 1.0 ? FMath::Lerp(Moment.Presets.ColorOf(From, Moment.Palette), Reached, static_cast<float>(Share)) : Reached;
	}
}

#include "Stage/HeldScreenEffect.h"

#include "Stage/CarriedCycle.h"
#include "Stage/ScreenDefaults.h"
#include "Stage/ScreenEffectFields.h"

namespace Perihelion
{
	FHeldScreenEffect::FHeldScreenEffect(const FPerihelionScreenEffect& Asked) : Plain(ScreenDefaults::EffectOf(static_cast<EScreenEffect>(Asked.Kind)))
	{
		Plain.Seed = Asked.Seed.Get(Plain.Seed);
		Plain.Beats = Asked.Beats.Get(Plain.Beats);
		Wet.Hold(FNumberCommand(Asked.Wet), {}, {});
		Amount.Hold(FNumberCommand(Asked.Amount), {}, {});
		Angle.Hold(FNumberCommand(Asked.Angle), {}, {});
		Size.Hold(FNumberCommand(Asked.Size), {}, {});
		Count.Hold(Asked.Count, MakeShared<const FPerihelionCountPhaser>(Asked.Count.Phaser), {});
	}

	void FHeldScreenEffect::CarryOnFrom(const FHeldScreenEffect& Before, const double Beat)
	{
		if (Before.Plain.Kind == Plain.Kind)
		{
			Ahead = CarriedCycle(Before.Ahead, Before.Plain.Beats, Plain.Beats, Beat);
		}
	}

	bool FHeldScreenEffect::IsRunning() const
	{
		return Plain.Beats > 0.0 || Wet.IsRunning() || Amount.IsRunning() || Angle.IsRunning() || Size.IsRunning() || Count.IsRunning();
	}

	FScreenEffect FHeldScreenEffect::At(const double Beat) const
	{
		const FScreenEffectFields& Fields = FScreenEffectFields::Of(Plain.Kind);
		FScreenEffect Effect = Plain;
		Effect.Wet = Wet.Over(Plain.Wet, Beat, CommandRanges::FRange{0.0, 1.0});
		Effect.Amount = Amount.Over(Plain.Amount, Beat, Fields.Amount);
		Effect.Angle = Angle.Over(Plain.Angle, Beat, Fields.Angle);
		Effect.Size = Size.Over(Plain.Size, Beat, Fields.Size);
		Effect.Count = Count.Over(Plain.Count, Beat);
		Effect.Phase = 360.0 * Ahead;

		return Effect;
	}
}

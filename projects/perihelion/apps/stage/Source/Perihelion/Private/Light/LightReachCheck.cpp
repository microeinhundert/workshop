#include "Light/LightReachCheck.h"

#if WITH_EDITOR

#include "Components/PrimitiveComponent.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"

#include "PerihelionStage.h"
#include "Stage/StageLog.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;

	/**
	 * How far a ray is asked to run, metres: past the hall's farthest corner.
	 */
	constexpr double Farthest = 200.0;

	/**
	 * How many rays that end apart are named, so a stage that is wholly wrong does not fill the log.
	 */
	constexpr int32 MostNamed = 12;

	/**
	 * Whether two reaches end in one place; both past the farthest are one.
	 */
	bool IsSame(const double One, const double Other)
	{
		return FMath::Abs(One - Other) < LightReachCheck::Tolerance;
	}

	/**
	 * Where a ray ends by the stage's triangles, from where its light begins; none where nothing stops it.
	 */
	TOptional<FLightStop> StopOf(const FLightStops& Stops, const FLightRays& Light, const FVector& Along)
	{
		return Stops.First(Light.Start + Light.Begins * Along, Along, Farthest - Light.Begins, Light.PassedOver);
	}

	/**
	 * How far a ray runs by the stage's triangles, metres, `Farthest` where nothing stops it.
	 */
	double ReachOf(const FLightStops& Stops, const FLightRays& Light, const FVector& Along)
	{
		const TOptional<FLightStop> Stop = StopOf(Stops, Light, Along);

		return Stop ? Light.Begins + Stop->Distance : Farthest;
	}

	/**
	 * Whether the graphics card's end of a ray that fell short of the triangles' lies on something the copy of the mesh
	 * leaves out: a posed body, or a small part of a face that is near.
	 */
	bool EndsOnDetail(const FLightStops& Stops, const FVector& End)
	{
		if (Stops.IsOnBody(End))
		{
			return true;
		}

		for (int32 Axis = 0; Axis < 3; ++Axis)
		{
			FVector Across = FVector::ZeroVector;
			Across[Axis] = 1.0;

			// From both sides, since a face is met only from its front.
			for (const double Side : {-1.0, 1.0})
			{
				if (Stops.First(End - Side * LightReachCheck::DetailMetres * Across, Side * Across, 2.0 * LightReachCheck::DetailMetres))
				{
					return true;
				}
			}
		}

		return false;
	}

	/**
	 * How far beside one of a light's rays an edge may lie that it grazes, at a distance along it, metres.
	 */
	double GrazeAt(const FLightRays& Light, const double Distance)
	{
		const double Between = FMath::Max(Light.Across.Size() / FMath::Max(Light.Size.X - 1, 1), Light.Up.Size() / FMath::Max(Light.Size.Y - 1, 1));

		return FMath::Max(LightReachCheck::GrazeMetres, 0.5 * Between * Distance);
	}

	/**
	 * Whether a ray beside this one ends where the graphics card says this one does: one that passes it a quarter, a
	 * half or all of the grazing distance off at the nearer of its two ends, where the edge would be.
	 */
	bool Grazes(const FLightStops& Stops, const FLightRays& Light, const FVector& Along, const double Traced, const double Own)
	{
		constexpr int32 Beside = 8;
		FVector Right;
		FVector Up;
		Along.FindBestAxisVectors(Right, Up);

		for (const double Share : {0.25, 0.5, 1.0})
		{
			for (int32 Turn = 0; Turn < Beside; ++Turn)
			{
				const double Round = UE_DOUBLE_TWO_PI * Turn / Beside;
				const double Nearer = FMath::Max(FMath::Min(Traced, Own), 0.1);
				const double Off = Share * GrazeAt(Light, Nearer) / Nearer;

				if (IsSame(ReachOf(Stops, Light, (Along + Off * (FMath::Cos(Round) * Right + FMath::Sin(Round) * Up)).GetSafeNormal()), Traced))
				{
					return true;
				}
			}
		}

		return false;
	}

	/**
	 * How many frames a View has to stand before its reaches are compared: the camera is there with the first.
	 */
	constexpr int32 FramesToStand = 3;

	/**
	 * Asks for the reaches of the frame a stage has just moved to and logs how they compare with its triangles as they
	 * stand in it: an error where a ray ends apart with nothing to explain it.
	 */
	void CompareFrame(const APerihelionStage& Stage, const FString& Title)
	{
		// With every light dark nothing is traced, so nothing would come back.
		if (Stage.Reaches().Asked().IsEmpty())
		{
			UE_LOGFMT(LogPerihelionStage, Display, "{Line}", LightReachCheck::FFindings().Line(Title));

			return;
		}

		const TSharedRef<FLightStops> Stops = MakeShared<FLightStops>(Stage);
		Stage.Reaches().ReadNext([Stops, Title, Lights = TArray<FLightRays>(Stage.Reaches().Asked())](TArray<float>&& Reaches) {
			const LightReachCheck::FFindings Found = LightReachCheck::Compare(Lights, Reaches, *Stops);
			UE_LOGFMT(LogPerihelionStage, Display, "{Line}", Found.Line(Title));

			if (Found.IsWrong())
			{
				for (const FString& Ray : Found.Named)
				{
					UE_LOGFMT(LogPerihelionStage, Error, "The lights' reaches at {Title}: {Ray}", Title, Ray);
				}
			}
		});
	}

	/**
	 * Takes the View the console names and compares a frame of it, once every actor of that frame has moved.
	 */
	// NOLINTNEXTLINE(misc-const-correctness): the console's delegate hands its world over as one that may change.
	void CompareView(const TArray<FString>& Arguments, UWorld* const World)
	{
		const int64 View = Arguments.Num() == 1 ? StaticEnum<EPerihelionView>()->GetValueByNameString(Arguments[0]) : INDEX_NONE;
		const TActorIterator<APerihelionStage> Stage(World);

		if (View == INDEX_NONE || !Stage)
		{
			UE_LOGFMT(LogPerihelionStage, Error, "Perihelion.LightReach.Compare needs one View of a stage, such as Crane.");

			return;
		}

		FPerihelionViewCommand Command;
		Command.View = static_cast<EPerihelionView>(View);
		Stage->SetView(Command);

		const TSharedRef<FDelegateHandle> Handle = MakeShared<FDelegateHandle>();
		*Handle = FWorldDelegates::OnWorldPostActorTick.AddLambda([Handle, Watched = TWeakObjectPtr<APerihelionStage>(*Stage), Title = Arguments[0], Left = FramesToStand](UWorld* const Ticked, ELevelTick /*Kind*/, float /*Seconds*/) mutable {
			if (Watched.IsValid() && (Ticked != Watched->GetWorld() || --Left > 0))
			{
				return;
			}

			if (Watched.IsValid())
			{
				CompareFrame(*Watched, FString::Printf(TEXT("%s, %.2f s"), *Title, Watched->GetState().Seconds));
			}

			FWorldDelegates::OnWorldPostActorTick.Remove(FDelegateHandle(*Handle));
		});
	}

	/**
	 * The console's name for it.
	 */
	FAutoConsoleCommandWithWorldAndArgs CompareCommand(TEXT("Perihelion.LightReach.Compare"), TEXT("<View>: takes the View, sets the reaches a frame of it traces beside those of the stage's own triangles and logs an error for each ray they part over."),
		FConsoleCommandWithWorldAndArgsDelegate::CreateStatic(&CompareView));
}

namespace Perihelion::LightReachCheck
{
	FString FFindings::Line(const FString& Title) const
	{
		return FString::Printf(TEXT("The lights' reaches at %s: of %d rays %d end where the stage's triangles have it, %d graze an edge and %d are apart."), *Title, Rays, Same, Grazing, Apart);
	}

	bool FFindings::IsWrong() const
	{
		return Apart > HeadsApart || HeadsApart > HeadsApartShare * HeadRays;
	}

	FFindings Compare(const TConstArrayView<FLightRays> Lights, const TConstArrayView<float> Reaches, const FLightStops& Stops)
	{
		FFindings Found;

		for (const FLightRays& Light : Lights)
		{
			const bool bIsHead = Light.Texel.Y >= LightReachLayout::HeadRows;
			const int32 ApartBefore = Found.Apart;

			for (int32 Ray = 0; Ray < Light.Size.X * Light.Size.Y; ++Ray)
			{
				const FIntPoint At(Ray % Light.Size.X, Ray / Light.Size.X);
				const FVector Along = Light.Direction(At);
				const FIntPoint Texel = Light.Texel + At;
				const double Traced = FMath::Min(Reaches[Texel.Y * LightReachLayout::ReachWidth + Texel.X] / StageSpace::CentimetresPerMetre, Farthest);
				const double Own = ReachOf(Stops, Light, Along);
				++Found.Rays;

				if (IsSame(Traced, Own) || (Traced < Own && EndsOnDetail(Stops, Light.Start + Traced * Along)))
				{
					++Found.Same;
				}
				else if (Grazes(Stops, Light, Along, Traced, Own))
				{
					++Found.Grazing;
				}
				else if (++Found.Apart <= MostNamed)
				{
					const TOptional<FLightStop> Stop = StopOf(Stops, Light, Along);
					Found.Named.Add(FString::Printf(TEXT("a ray from %s along %s runs %.2f m, by the triangles %.2f m to %s"), *Light.Start.ToCompactString(), *Along.ToString(), Traced, Own, Stop ? *Stop->Piece.Component->GetName() : TEXT("nothing")));
				}
			}

			if (bIsHead)
			{
				Found.HeadRays += Light.Size.X * Light.Size.Y;
				Found.HeadsApart += Found.Apart - ApartBefore;
			}
		}

		return Found;
	}
}

#endif

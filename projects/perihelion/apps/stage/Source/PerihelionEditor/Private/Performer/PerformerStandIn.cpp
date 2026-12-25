#include "Performer/PerformerCast.h"

#include "Animation/AnimSequence.h"
#include "Animation/Skeleton.h"

#include "Crowd/PoseBuilder.h"
#include "Crowd/StandInRig.h"
#include "Kernel/GeneratorContext.h"
#include "PerihelionCrowd.h"
#include "StageSpace.h"

namespace Perihelion::PerformerCast
{
	namespace
	{
		/**
		 * How a move's clip is recorded and played.
		 */
		struct FMoveShape
		{
			/**
			 * The move at the decks it records.
			 */
			EPerihelionPerformerMove Move;

			/**
			 * Its name in the clip's asset name.
			 */
			const TCHAR* Name;

			/**
			 * The beats the clip lasts, after which it loops.
			 */
			int32 Beats;

			/**
			 * Whether only the arms take it, over whatever the body does.
			 */
			bool bIsArmsOnly;
		};

		/**
		 * The moves' clips, in `EPerihelionPerformerMove`'s order: the hands' clips span whole bars, so they loop on a
		 * downbeat over the two-beat groove they were recorded on.
		 */
		constexpr FMoveShape Shapes[] = {
			{EPerihelionPerformerMove::Groove, TEXT("Groove"), 2, false},
			{EPerihelionPerformerMove::LookUp, TEXT("LookUp"), 2, false},
			{EPerihelionPerformerMove::NudgeJog, TEXT("NudgeJog"), 4, true},
			{EPerihelionPerformerMove::RideFader, TEXT("RideFader"), 4, true},
			{EPerihelionPerformerMove::HandUp, TEXT("HandUp"), 2, true},
			{EPerihelionPerformerMove::RaiseHand, TEXT("RaiseHand"), 2, true},
		};
		static_assert(UE_ARRAY_COUNT(Shapes) == PerihelionPerformerMoveCount);

		/**
		 * The moves' poses, keyed on the body at the performer's place, the hands reaching the controls by the engine's
		 * two-bone IK.
		 */
		class FMoveBaker
		{
		public:
			/**
			 * Measures the skeleton in its reference pose and brings the booth's controls into its space; the skeleton
			 * and the rig have to outlive the baker.
			 */
			FMoveBaker(const FReferenceSkeleton& InBones, const FStandInRig& InRig) : Bones(InBones), Rig(InRig), Rest(InBones), Axes(FBodyAxes::Of(Rest, Rig))
			{
				ArmLength = FVector::Distance(Rest.Where(Rig.UpperArm[0]), Rest.Where(Rig.LowerArm[0])) + FVector::Distance(Rest.Where(Rig.LowerArm[0]), Rest.Where(Rig.Hand[0]));
				HandFrames(Rest, Rig, Axes, HandRest);
				Jog = ComponentPoint(PerformerLayout::JogWheel(PerformerLayout::WorkedPlayer));
				JogRadius = PerformerLayout::JogRadius(PerformerLayout::WorkedPlayer) * StageSpace::CentimetresPerMetre;
				Fader = ComponentPoint(PerformerLayout::ChannelFader(PerformerLayout::RiddenChannel));
				Crossfader = ComponentPoint(PerformerLayout::Crossfader());
			}

			/**
			 * The pose of a move at a beat of its clip.
			 */
			TArray<FTransform> PoseAt(const EPerihelionPerformerMove Move, const double Beat) const
			{
				FPoseBuilder Pose(Bones);
				Groove(Pose, Beat, Move == EPerihelionPerformerMove::LookUp);

				switch (Move)
				{
					case EPerihelionPerformerMove::Groove:
					case EPerihelionPerformerMove::LookUp:
					case EPerihelionPerformerMove::NudgeJog:
						OnJog(Pose, Beat, true);
						OnCap(Pose, Crossfader, 0.0);
						break;
					case EPerihelionPerformerMove::RideFader:
						OnJog(Pose, Beat, false);
						OnCap(Pose, Fader, FaderRide * FMath::Sin(UE_TWO_PI * Beat / 4.0));
						break;
					case EPerihelionPerformerMove::HandUp:
						OnJog(Pose, Beat, false);
						AimHand(Pose, 1, Raised(Pose, OnBeat(FMath::Frac(Beat))));
						break;
					case EPerihelionPerformerMove::RaiseHand:
						OnJog(Pose, Beat, false);
						AimHand(Pose, 1, Raising(Pose, Beat <= 1.0 ? Beat : 2.0 - Beat));
						break;
				}

				return Pose.Local;
			}

		private:
			/**
			 * How far the hand moves a fader's cap to and fro as it rides it, centimetres.
			 */
			static constexpr double FaderRide = 1.2;

			/**
			 * A point of the stage plan, metres, in the body's component space at the performer's place, centimetres.
			 */
			static FVector ComponentPoint(const FVector& Plan)
			{
				return PerformerLayout::Root().InverseTransformPosition(StageSpace::Position(Plan));
			}

			/**
			 * The direction away from the body on a side: left for the left arm.
			 */
			FVector Out(const int32 Side) const
			{
				return Side == 0 ? Axes.Left : -Axes.Left;
			}

			/**
			 * The groove: the hips up to the desk before the feet, whose toes stay clear of its drape, the knees giving
			 * on every beat, the trunk leaning over the desk and swaying a little, the head nodding with the beat, down
			 * at the decks or up at the crowd.
			 */
			void Groove(FPoseBuilder& Pose, const double Beat, const bool bLooksUp) const
			{
				const double Dip = OnBeat(FMath::Frac(Beat));
				const double Sway = FMath::Sin(UE_PI * Beat);
				Pose.Move(Rig.Pelvis, Axes.Forward * 8.0 - Axes.Up * (1.0 + 3.5 * Dip) + Axes.Left * 1.2 * Sway);

				for (int32 Side = 0; Side < 2; ++Side)
				{
					const FVector Knee = Rest.Where(Rig.Calf[Side]) + Axes.Forward * 60.0;
					Pose.Reach(Rig.Thigh[Side], Rig.Calf[Side], Rig.Foot[Side], Rest.Where(Rig.Foot[Side]), Knee);
					Pose.SetComponentRotation(Rig.Foot[Side], Rest.Component[Rig.Foot[Side]].GetRotation());
				}

				for (const int32 Bone : Rig.Spine)
				{
					Pose.Turn(Bone, FQuat(Axes.BendAxis(), FMath::DegreesToRadians((13.0 + 2.0 * Dip) / 3.0)) * FQuat(Axes.Forward, FMath::DegreesToRadians(1.5 * Sway / 3.0)));
				}

				// Only the neck and head differ between looking down and up, so the hands' clips land the same over
				// either.
				const double Nod = bLooksUp ? -10.0 + 3.0 * Dip : 12.0 + 6.0 * Dip;
				Pose.Turn(Rig.Neck, FQuat(Axes.BendAxis(), FMath::DegreesToRadians(0.4 * Nod)));
				Pose.Turn(Rig.Head, FQuat(Axes.BendAxis(), FMath::DegreesToRadians(0.6 * Nod)));
			}

			/**
			 * The aim that rests the tip of a hand's middle finger on a point of the desk, the finger's own thickness
			 * above it, the fingers nearly straight and the thumb held up off the desk; the pose's hand is left at it.
			 */
			FHandAim Touch(FPoseBuilder& Pose, const int32 Side, const FVector& Point, const FVector& Fingers) const
			{
				FHandAim Aim = {.Target = Point, .Pole = Pole(Side), .Fingers = Fingers, .Palm = -Axes.Up, .Grip = {.Curl = 12.0, .Spread = 2.0, .ThumbLift = 18.0}};
				AimHand(Pose, Side, Aim);
				const int32(&Middle)[3] = Rig.Fingers[Side][2];
				// A finger's last bone is its last joint, and the tip most of the last but one's length past it.
				const FVector Tip = Pose.Where(Middle[2]) + 0.8 * (Pose.Where(Middle[2]) - Pose.Where(Middle[1]));
				// From where the hand came to, which is short of the point where the arm is.
				Aim.Target = Pose.Where(Rig.Hand[Side]) + Point + Axes.Up * 1.4 - Tip;
				AimHand(Pose, Side, Aim);

				return Aim;
			}

			/**
			 * Puts the left hand's fingertips on the jog wheel's platter, on the side of the body, which the arm still
			 * reaches as it leans to the fader; nudging, they push it to and fro on the beat.
			 */
			void OnJog(FPoseBuilder& Pose, const double Beat, const bool bIsNudging) const
			{
				const double Nudge = bIsNudging ? 0.2 * FMath::Sin(UE_TWO_PI * Beat / 2.0) : 0.0;
				Touch(Pose, 0, Jog + Axes.Left * (Nudge - 0.25) * JogRadius, Axes.Forward - 0.2 * Axes.Up + 0.2 * Out(0));
			}

			/**
			 * Puts the right hand's fingertips on a cap (a fader's or the crossfader's), the cap moved along its track
			 * by an offset, centimetres. The hand comes from the side, the forearm clear of the belly.
			 */
			FHandAim OnCap(FPoseBuilder& Pose, const FVector& Cap, const double Offset) const
			{
				return Touch(Pose, 1, Cap + Axes.Forward * Offset, Axes.Forward - 0.35 * Axes.Up - 0.6 * Out(1));
			}

			/**
			 * The right hand thrown up over the head, pumping on the beat.
			 */
			FHandAim Raised(const FPoseBuilder& Pose, const double Pump) const
			{
				const FVector Shoulder = Pose.Where(Rig.UpperArm[1]);

				return {.Target = Shoulder + Axes.Up * (0.74 + 0.1 * Pump) * ArmLength + Axes.Forward * (0.22 + 0.1 * Pump) * ArmLength + Out(1) * 0.12 * ArmLength,
					.Pole = Shoulder + Out(1) * 0.6 * ArmLength - Axes.Forward * 0.2 * ArmLength,
					.Fingers = Axes.Up + 0.2 * Axes.Forward,
					.Palm = Axes.Forward,
					.Grip = {.Curl = 18.0, .Roll = 3.0}};
			}

			/**
			 * The right hand a share of the way from the crossfader to over the head: up off the desk first, then out
			 * past the bent face. Laid over one another joint by joint, the two poses would take the fingers through
			 * the console.
			 */
			FHandAim Raising(FPoseBuilder& Pose, const double Share) const
			{
				FHandAim Low = OnCap(Pose, Crossfader, 0.0);
				Low.Target += Axes.Up * 3.0;
				const FHandAim High = Raised(Pose, 0.5);
				const FVector Past = Low.Target + (Axes.Up * 0.6 + Out(1) * 0.4) * ArmLength;
				const double Before = 1.0 - Share;

				return {.Target = Before * Before * Low.Target + 2.0 * Share * Before * Past + Share * Share * High.Target,
					.Pole = FMath::Lerp(Low.Pole, High.Pole, Share),
					.Fingers = FMath::Lerp(Low.Fingers.GetSafeNormal(), High.Fingers.GetSafeNormal(), Share),
					.Palm = FMath::Lerp(Low.Palm, High.Palm, Share),
					.Grip = Between(Low.Grip, High.Grip, Share)};
			}

			/**
			 * Where an elbow is pulled working the desk: out to the side, back and down.
			 */
			FVector Pole(const int32 Side) const
			{
				const FVector Shoulder = Rest.Where(Rig.UpperArm[Side]);

				return Shoulder + Axes.Forward * 0.1 * ArmLength + Out(Side) * 1.0 * ArmLength - Axes.Up * 0.5 * ArmLength;
			}

			/**
			 * Brings a hand to its aim: the arm's chain reaches the target, the hand turns to the fingers' and palm's
			 * directions.
			 */
			void AimHand(FPoseBuilder& Pose, const int32 Side, const FHandAim& Aim) const
			{
				Perihelion::AimHand(Pose, Rig, Side, Aim, HandRest[Side]);
			}

			/**
			 * The skeleton posed.
			 */
			const FReferenceSkeleton& Bones;

			/**
			 * Which of its bones the moves move.
			 */
			const FStandInRig& Rig;

			/**
			 * Its reference pose.
			 */
			const FPoseBuilder Rest;

			/**
			 * The directions of the body in that pose.
			 */
			const FBodyAxes Axes;

			/**
			 * The length of an arm from the shoulder to the wrist, centimetres.
			 */
			double ArmLength = 60.0;

			/**
			 * Each hand's rotation in its own frame (fingers, palm) in the reference pose, left first.
			 */
			FQuat HandRest[2];

			/**
			 * The middle of the worked player's jog wheel's top, in component space, centimetres.
			 */
			FVector Jog = FVector::ZeroVector;

			/**
			 * That jog wheel's radius, centimetres.
			 */
			double JogRadius = 15.0;

			/**
			 * The ridden channel's fader's cap, in component space, centimetres.
			 */
			FVector Fader = FVector::ZeroVector;

			/**
			 * The crossfader's cap, in component space, centimetres.
			 */
			FVector Crossfader = FVector::ZeroVector;
		};
	}

	TValueOrError<TArray<FPerihelionPerformerClip>, FString> Moves(FGeneratorContext& Context, USkeleton& Skeleton)
	{
		const FReferenceSkeleton& Bones = Skeleton.GetReferenceSkeleton();
		TValueOrError<FStandInRig, FString> Rig = FindStandInRig(Bones, Skeleton.GetPathName());

		if (Rig.HasError())
		{
			return MakeError(Rig.StealError());
		}

		const FMoveBaker Baker(Bones, Rig.GetValue());
		TArray<FPerihelionPerformerClip> Moves;

		for (const FMoveShape& Shape : Shapes)
		{
			// NOLINTNEXTLINE(misc-const-correctness): the repertoire holds the clip as a mutable pointer, as the engine's asset fields do.
			UAnimSequence& Sequence = WriteClip(Context, CrowdAssets::Path(FString::Printf(TEXT("A_Performer_%s"), Shape.Name)), Skeleton, Shape.Beats, [&Baker, &Shape](const double Beat) {
				return Baker.PoseAt(Shape.Move, Beat);
			});
			Moves.Add({.Move = Shape.Move, .Clip = &Sequence, .LoopBeats = static_cast<float>(Shape.Beats), .bIsArmsOnly = Shape.bIsArmsOnly});
		}

		return MakeValue(MoveTemp(Moves));
	}
}

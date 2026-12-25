#include "Effects/JetFogMaterial.h"

#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionSceneDepth.h"
#include "Materials/MaterialExpressionTextureObjectParameter.h"
#include "Materials/MaterialExpressionVectorParameter.h"
#include "Materials/MaterialExpressionVertexInterpolator.h"

#include "Backdrop.h"
#include "Co2Plume.h"
#include "EffectDevices.h"
#include "Effects/PlumeExpressions.h"
#include "FixtureOptics.h"
#include "FixturePersonality.h"
#include "JetFog.h"
#include "JetLights.h"
#include "ScreenLuminance.h"
#include "ShowParameters.h"
#include "VenueLayout.h"

namespace Perihelion::JetFogMaterial
{
	namespace
	{
		/**
		 * What a view ray meets in the jet's fog: its light and how much it hides. Every position is on the stage plan,
		 * where the plumes are; the ray is measured in metres.
		 */
		const TCHAR* const Marched = TEXT(R"hlsl(
			const float3 ToPixel = GetTranslatedWorldPosition(Parameters) - ResolvedView.TranslatedWorldCameraOrigin;
			const float3 Ray = normalize(ToPixel);
			const float Distance = SceneDepth / max(dot(Ray, ResolvedView.ViewForward), 1e-3) * 0.01;
			const float3 Camera = StageHazePlanFromWorld(Point - ToPixel);
			const float3 Direction = float3(Ray.y, Ray.z, -Ray.x);
			FStageJetFlow Flow;
			Flow.Outlet = Outlet.xyz;
			Flow.ExitSpeed = ExitSpeed;
			Flow.Drag = Drag;
			Flow.Seconds = Time;
			const float Jitter = InterleavedGradientNoise(Parameters.SvPosition.xy, View.StateFrameIndexMod8);
			const float2 Pixel = Parameters.SvPosition.xy + 37.0 * float(View.StateFrameIndexMod8);
			const float2 BlurPoint = float2(PerihelionHash(Pixel + 113.0), PerihelionHash(Pixel.yx + 271.0));
			// The smoke machines' smoke before the jet hides it as it does everything behind it.
			const float ToJet = distance(Camera.xz, Flow.Outlet.xz) / max(length(Direction.xz), 1e-3);
			return StageSmokeKept(InSight, ToJet) * StageJetSeen(Plumes, int(Plume), Flow, Lights, Images, ImagesSampler, LensRadius, Hall.xyz + Wall, Camera, Direction, Distance, Jitter, BlurPoint);
		)hlsl");

		/**
		 * The output of a vector parameter that holds all four of its numbers.
		 */
		constexpr int32 AllFour = 5;

		/**
		 * A parameter of four numbers.
		 */
		FGraphValue Vector(FMaterialGraph& Graph, const FString& Name)
		{
			UMaterialExpression* const Created = UMaterialEditingLibrary::CreateMaterialExpression(&Graph.GetMaterial(), UMaterialExpressionVectorParameter::StaticClass());
			UMaterialExpressionVectorParameter& Expression = *CastChecked<UMaterialExpressionVectorParameter>(Created);
			Expression.ParameterName = FName(Name);
			Expression.DefaultValue = FLinearColor::Transparent;

			return {&Graph, &Expression, AllFour};
		}

		/**
		 * The heads that light the fog, read from the material's parameters into the shader's `Lights`: adds what the
		 * expression takes to its inputs and returns the HLSL that gathers them.
		 */
		FString GatherLights(FMaterialGraph& Graph, TArray<TPair<FName, FGraphValue>>& Inputs)
		{
			FString Gathered = FString::Printf(TEXT("#if STAGE_JET_LIGHTS != %d || STAGE_JET_LIGHT_VECTORS != %d\n#error StageJet.ush does not hold the lights JetLights.h and JetFog.h say\n#endif\n"), JetLights::Capacity, JetFog::VectorsPerLight);
			Gathered += TEXT("FStageJetLights Lights;\nLights.Count = int(LightCount);\n");
			Inputs.Emplace(TEXT("LightCount"), Graph.Scalar(JetFog::LightCountParameter, 0.0f));

			for (int32 Index = 0; Index < JetLights::Capacity * JetFog::VectorsPerLight; ++Index)
			{
				const FString Name = JetFog::LightName(Index);
				Inputs.Emplace(FName(Name), Vector(Graph, Name));
				Gathered += FString::Printf(TEXT("Lights.Vectors[%d] = %s;\n"), Index, *Name);
			}

			return Gathered;
		}

		/**
		 * One screen's light on the jet as HLSL that adds it to `Sum`: a screen of a width and height whose foot stands
		 * on the deck, its middle so far across from the centre line, read at points across and up.
		 */
		FString AddScreen(const double Across, const double Width, const double Height, const double Depth, const FIntPoint& Reads)
		{
			return FString::Printf(TEXT("Sum += StageScreenLight(Middle, float2(%f, %f), float2(%f, %f), %f, int2(%d, %d), Turbulence, TurbulenceSampler, Show);\n"), Across - Width / 2.0, VenueLayout::DeckTop, Across + Width / 2.0,
				VenueLayout::DeckTop + Height, Depth, Reads.X, Reads.Y);
		}

		/**
		 * The light of the LED wall and its wings on the jet's middle, nits, from the picture they show in the frame.
		 * One value holds for the whole jet, so the box's corners work it out and no pixel does.
		 */
		FGraphValue WallLight(FMaterialGraph& Graph, const FGraphValue& Outlet, UTexture& Turbulence)
		{
			FString Body = FString::Printf(TEXT("const float3 Middle = Outlet.xyz + float3(0.0, %f, 0.0);\nfloat3 Sum = 0.0;\n"), EffectDevices::Co2Jet.PlumeHeightMetres / 2.0);
			Body += AddScreen(0.0, Backdrop::WallWidth, Backdrop::WallHeight, Backdrop::WallZ, FIntPoint(6, 4));

			for (int32 Out = 0; Out < Backdrop::WingsPerSide; ++Out)
			{
				for (const double Side : {-1.0, 1.0})
				{
					Body += AddScreen(Side * Backdrop::WingOffset(Out), Backdrop::WingWidth, Backdrop::WingHeight(Out), Backdrop::WingZ(Out), FIntPoint(1, 4));
				}
			}

			Body += TEXT("return Sum * Level * Nits;");
			const TPair<FName, FGraphValue> Inputs[] = {
				{TEXT("Outlet"), Outlet},
				{TEXT("Level"), Graph.ShowScalar(ShowParameters::WallLevel)},
				{TEXT("Nits"), Graph.Constant(ScreenLuminance::LedWall)},
				{TEXT("Turbulence"), Graph.TextureObject(Turbulence)},
			};
			const FGraphValue Light = Graph.Custom(TEXT("WallLight"), CMOT_Float3, Body, Inputs, {TEXT("StageWallLight.ush")});
			UMaterialExpression* const Corners = UMaterialEditingLibrary::CreateMaterialExpression(&Graph.GetMaterial(), UMaterialExpressionVertexInterpolator::StaticClass());
			UMaterialEditingLibrary::ConnectMaterialExpressions(Light.Expression, FString(), Corners, FString());

			return {&Graph, Corners};
		}
	}

	FMaterialSettings Settings()
	{
		return {.Domain = MD_Surface, .Blend = BLEND_AlphaComposite, .ShadingModel = MSM_Unlit};
	}

	TValueOrError<void, FString> Build(FMaterialGraph& Graph, UMaterialParameterCollection& Plumes, UTexture& Turbulence, UTexture& Blank, const SmokeExpressions::FTargets& Smoke)
	{
		UMaterial& Material = Graph.GetMaterial();
		// The march stops at the scene's first surface, so what stands before the box's faces must not hide it whole.
		Material.bDisableDepthTest = true;

		const PlumeExpressions::FReader Reader = PlumeExpressions::Read(Graph, Plumes);
		UMaterialExpression* const SceneDepth = UMaterialEditingLibrary::CreateMaterialExpression(&Material, UMaterialExpressionSceneDepth::StaticClass());
		const double ExitSpeed = EffectDevices::Co2Jet.ExitSpeed * Co2Plume::Stem.SpeedShares.Middle();
		const FGraphValue Outlet = Vector(Graph, JetFog::OutletParameter);
		UMaterialExpressionTextureObjectParameter* const Images = CastChecked<UMaterialExpressionTextureObjectParameter>(UMaterialEditingLibrary::CreateMaterialExpression(&Material, UMaterialExpressionTextureObjectParameter::StaticClass()));
		Images->ParameterName = FixtureOptics::ImagesParameter;
		Images->Texture = &Blank;
		Images->SamplerType = SAMPLERTYPE_LinearColor;
		TArray<TPair<FName, FGraphValue>> Inputs = {
			{TEXT("Point"), Graph.WorldPosition()},
			{TEXT("SceneDepth"), FGraphValue{.Graph = &Graph, .Expression = SceneDepth}},
			{TEXT("Time"), Graph.ShowScalar(ShowParameters::Time)},
			{TEXT("Plume"), Graph.Scalar(JetFog::PlumeParameter, 0.0f)},
			{TEXT("Outlet"), Outlet},
			{TEXT("Hall"), Vector(Graph, JetFog::HallParameter)},
			{TEXT("Wall"), WallLight(Graph, Outlet, Turbulence)},
			{TEXT("ExitSpeed"), Graph.Constant(ExitSpeed)},
			{TEXT("Drag"), Graph.Constant(EffectDevices::Co2Jet.Drag)},
			{TEXT("Images"), FGraphValue{.Graph = &Graph, .Expression = Images}},
			{TEXT("LensRadius"), Graph.Constant(Personalities::Profile.LensRadius())},
		};
		Inputs.Append(Reader.Inputs);
		Inputs.Append(SmokeExpressions::Inputs(Graph, Smoke));
		const FString Body = Reader.Prologue + GatherLights(Graph, Inputs) + SmokeExpressions::Prologue + Marched;
		const FGraphValue Seen = Graph.Custom(TEXT("Fog"), CMOT_Float4, Body, Inputs, {TEXT("StageJet.ush"), TEXT("StageSmoke.ush")});
		Graph.Connect(MP_EmissiveColor, Graph.Mask(Seen, true, true, true));
		Graph.Connect(MP_Opacity, Graph.Mask(Seen, false, false, false, true));

		return MakeValue();
	}
}

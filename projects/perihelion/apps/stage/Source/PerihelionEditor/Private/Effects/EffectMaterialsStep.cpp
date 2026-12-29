#include "Engine/Texture2D.h"
#include "Materials/Material.h"

#include "EffectDevices.h"
#include "Effects/JetFogMaterial.h"
#include "Effects/ParticleExpressions.h"
#include "FixtureOptics.h"
#include "JetFog.h"
#include "Kernel/CollectionWriter.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Light/SmokeExpressions.h"
#include "PlumeBlock.h"
#include "ScreenAtlas.h"
#include "Surfaces/PeriodicNoise.h"
#include "Surfaces/SurfaceGraph.h"
#include "Surfaces/TextureBaker.h"

namespace Perihelion::EffectMaterials
{
	namespace
	{
		/**
		 * The hot air's ripples over a flame: the gradient of a relief of fractal
		 * noise, a few millimetres high over a 20 cm tile, which turns the scene behind
		 * it a few pixels this way and that, as the varying density of hot air does.
		 */
		const FTexturePattern ShimmerRelief = {
			.Name = EffectDevices::ShimmerReliefTexture,
			.Width = 256,
			.Height = 256,
			.Content = ETextureContent::Relief,
			.TileMillimetres = FVector2D(200.0, 200.0),
			.Value =
				[](const FVector2D Point) {
			return FLinearColor(3.0f * PeriodicNoise::Fractal(Point, FIntPoint(5, 5), 4, 47), 0.0f, 0.0f, 1.0f);
		},
		};

		/**
		 * A sprite's place across its quad, from -1 to 1 on each axis about its centre, float2.
		 */
		FGraphValue Centred(FMaterialGraph& Graph)
		{
			return (Graph.TextureCoordinate(0) - Graph.Constant(FVector2D(0.5, 0.5))) * 2.0;
		}

		/**
		 * A soft disc over a sprite: 1 at its centre, falling to 0 at its rim.
		 */
		FGraphValue Disc(FMaterialGraph& Graph)
		{
			const FGraphValue Across = Centred(Graph);
			return Graph.Saturate(1.0 - Graph.Dot(Across, Across));
		}

		/**
		 * How steep the billows' slopes get, in heights a tile: what a full channel of their texture stands for.
		 */
		constexpr float BillowSlopeRange = 14.0f;

		/**
		 * The billows of a cloud's surface, as a plume's puffs are carved with them
		 * (`Shaders/StagePuff.ush`): their height in red, and its slopes across and down
		 * the tile in green and blue, as shares of `BillowSlopeRange` about a half.
		 */
		const FTexturePattern Billows = {
			.Name = EffectDevices::BillowsTexture,
			.Width = 256,
			.Height = 256,
			.Content = ETextureContent::Fields,
			.Value =
				[](const FVector2D Point) {
			const auto Height = [](const FVector2D At) {
				return PeriodicNoise::Billows(FVector2D(FMath::Frac(At.X), FMath::Frac(At.Y)), FIntPoint(5, 5), 4, 71);
			};
			constexpr double Step = 0.5 / 256.0;
			const float Across = (Height(Point + FVector2D(Step, 0.0)) - Height(Point - FVector2D(Step, 0.0))) / static_cast<float>(2.0 * Step);
			const float Down = (Height(Point + FVector2D(0.0, Step)) - Height(Point - FVector2D(0.0, Step))) / static_cast<float>(2.0 * Step);
			return FLinearColor(Height(Point), 0.5f + 0.5f * Across / BillowSlopeRange, 0.5f + 0.5f * Down / BillowSlopeRange, 1.0f);
		},
		};

		/**
		 * How deep the creases between a puff's billows cut into it, as a share of its radius squared.
		 */
		constexpr double CreaseDepth = 0.75;

		/**
		 * How many puffs' worth of fog the light crosses behind the one
		 * it falls on, for what shines through a plume lit from behind.
		 */
		constexpr double PuffsBehind = 4.0;

		/**
		 * The CO2 fog's material, which each puff of a jet's plume (`Co2Plume`) draws on its sprite: a billowing ball
		 * of white, lit as a surface by every light that falls on it and by the wall's light in the hall, letting
		 * through where it is thin the light that falls on its back, as opaque as its extinction (the particle's alpha,
		 * per metre) makes it, torn as its snow goes (the share left is the particle's red), and as deep as it is wide.
		 */
		TValueOrError<void, FString> BuildCo2Fog(FMaterialGraph& Graph, UTexture& BillowsTexture)
		{
			const FGraphValue RadiusMetres = ParticleExpressions::Size(Graph).X() * 0.005;
			const TArray<TPair<FName, FGraphValue>> Inputs = {
				{TEXT("Coordinates"), Graph.TextureCoordinate(0)},
				{TEXT("Random"), ParticleExpressions::Random(Graph)},
				{TEXT("Extinction"), ParticleExpressions::Color(Graph).Channel(TextureChannel::Alpha)},
				{TEXT("SnowLeft"), ParticleExpressions::Color(Graph).Channel(TextureChannel::Red)},
				{TEXT("RadiusMetres"), RadiusMetres},
				{TEXT("Billows"), Graph.TextureObject(BillowsTexture)},
				{TEXT("SlopeRange"), Graph.Constant(BillowSlopeRange)},
				{TEXT("CreaseDepth"), Graph.Constant(CreaseDepth)},
				{TEXT("PuffsBehind"), Graph.Constant(PuffsBehind)},
				{TEXT("Anisotropy"), Graph.Constant(PlumeBlock::FogAnisotropy)},
			};
			const TArray<FString> Include = {TEXT("StagePuff.ush")};

			/**
			 * Each property's shader keeps only what it reads of the puff.
			 */
			const auto OfPuff = [&Graph, &Inputs, &Include](const TCHAR* const Description, const ECustomMaterialOutputType Type, const TCHAR* const Returned) {
				const FString Body = FString::Printf(TEXT("const FStagePuff Puff = StagePuff(Coordinates, Random, Billows, BillowsSampler, SlopeRange, CreaseDepth);\nreturn %s;"), Returned);
				return Graph.Custom(Description, Type, Body, Inputs, Include);
			};
			const FGraphValue Transmission = OfPuff(TEXT("Transmission"), CMOT_Float1, TEXT("StagePuffTransmission(StagePuffDepth(Puff, Extinction, RadiusMetres, SnowLeft) * PuffsBehind, Anisotropy)"));

			Graph.Connect(MP_BaseColor, (1.0 - Transmission) * Graph.Constant(FLinearColor::White));
			Graph.Connect(MP_SubsurfaceColor, Transmission * Graph.Constant(FLinearColor::White));
			Graph.Connect(MP_Specular, Graph.Constant(0.0));
			Graph.Connect(MP_Roughness, Graph.Constant(1.0));
			Graph.Connect(MP_Normal, OfPuff(TEXT("Normal"), CMOT_Float3, TEXT("Puff.Normal")));
			Graph.Connect(MP_OpacityMask, OfPuff(TEXT("Mask"), CMOT_Float1, TEXT("StagePuffMask(StagePuffDepth(Puff, Extinction, RadiusMetres, SnowLeft), Parameters.SvPosition.xy, Random)")));
			Graph.Connect(MP_PixelDepthOffset, OfPuff(TEXT("Depth"), CMOT_Float1, TEXT("RadiusMetres * 100.0 * (1.0 - sqrt(saturate(Puff.Body)))")));

			return MakeValue();
		}

		/**
		 * How deep the billows cut into a flame's parcels, as a share of their
		 * radius squared: deeper than into fog, since a flame's surface is torn.
		 */
		constexpr double FlameCreaseDepth = 0.9;

		/**
		 * The inputs of a flame's custom expressions, which `Shaders/StageFlame.ush` draws a parcel from.
		 */
		TArray<TPair<FName, FGraphValue>> FlameInputs(FMaterialGraph& Graph, UTexture& BillowsTexture)
		{
			return {
				{TEXT("Coordinates"), Graph.TextureCoordinate(0)},
				{TEXT("Random"), ParticleExpressions::Random(Graph)},
				{TEXT("Eaten"), 1.0 - ParticleExpressions::Color(Graph).Channel(TextureChannel::Alpha)},
				{TEXT("Billows"), Graph.TextureObject(BillowsTexture)},
				{TEXT("SlopeRange"), Graph.Constant(BillowSlopeRange)},
				{TEXT("CreaseDepth"), Graph.Constant(FlameCreaseDepth)},
			};
		}

		/**
		 * The soot's light by its temperature as the flame's shader takes it, Wien's law for each colour
		 * channel, L = e^(Magnitude − Slope / T): fitted through the black body's light (`BlackBodyLuminance`,
		 * `BlackBodyColor`) at the ends of a flame's range, and within 3 % of it between them. A channel the
		 * black body leaves dark at both ends (blue, which soot this cool hardly gives) stays dark.
		 */
		TPair<FLinearColor, FLinearColor> SootGlow()
		{
			constexpr double CoolKelvin = 1200.0;
			constexpr double HotKelvin = 1900.0;
			const FLinearColor Cool = EffectDevices::BlackBodyColor(CoolKelvin) * static_cast<float>(EffectDevices::BlackBodyLuminance(CoolKelvin));
			const FLinearColor Hot = EffectDevices::BlackBodyColor(HotKelvin) * static_cast<float>(EffectDevices::BlackBodyLuminance(HotKelvin));
			FLinearColor Magnitude(-100.0f, -100.0f, -100.0f);
			FLinearColor Slope(0.0f, 0.0f, 0.0f);

			for (int32 Channel = 0; Channel < 3; ++Channel)
			{
				if (Cool.Component(Channel) > 0.0f && Hot.Component(Channel) > 0.0f)
				{
					const double Steepness = FMath::Loge(Hot.Component(Channel) / Cool.Component(Channel)) / (1.0 / CoolKelvin - 1.0 / HotKelvin);
					Slope.Component(Channel) = static_cast<float>(Steepness);
					Magnitude.Component(Channel) = static_cast<float>(FMath::Loge(Cool.Component(Channel)) + Steepness / CoolKelvin);
				}
			}

			return {Magnitude, Slope};
		}

		/**
		 * A flame's burning gas: a torn ball whose soot glows by its temperature, the particle's
		 * red in thousands of kelvin where it burns hottest and cooler where the billows tear
		 * it, which rims the white body in orange; times the particle's green, the emissivity a
		 * sprite adds; eaten away as its alpha falls. It fades where it meets the deck.
		 */
		TValueOrError<void, FString> BuildFlame(FMaterialGraph& Graph, UTexture& BillowsTexture, const SmokeExpressions::FTargets& Smoke)
		{
			const FGraphValue Particle = ParticleExpressions::Color(Graph);
			const TPair<FLinearColor, FLinearColor> Glow = SootGlow();
			TArray<TPair<FName, FGraphValue>> Inputs = FlameInputs(Graph, BillowsTexture);
			Inputs.Append({
				{TEXT("Kelvin"), Particle.Channel(TextureChannel::Red) * 1000.0},
				{TEXT("Emissivity"), Particle.Channel(TextureChannel::Green)},
				{TEXT("EdgeKelvinDrop"), Graph.Constant(EffectDevices::FlameUnit.EdgeKelvinDrop)},
				{TEXT("Magnitude"), Graph.Constant(Glow.Key)},
				{TEXT("Slope"), Graph.Constant(Glow.Value)},
			});
			const FGraphValue Light = Graph.Custom(TEXT("Burning gas"), CMOT_Float3, TEXT(R"hlsl(
				const float Burning = StageFlameBurning(StagePuff(Coordinates, Random, Billows, BillowsSampler, SlopeRange, CreaseDepth), Eaten);
				return StageFlameGlow(Kelvin - EdgeKelvinDrop * (1.0 - Burning), Magnitude, Slope) * Burning * Emissivity;
			)hlsl"),
				Inputs, {TEXT("StageFlame.ush")});
			Graph.Connect(MP_EmissiveColor, Light * ParticleExpressions::DepthFade(Graph, Graph.Constant(1.0), 30.0f) * SmokeExpressions::Clear(Graph, Smoke));

			return MakeValue();
		}

		/**
		 * The blue foot of a flame, where its gas burns before it has made
		 * soot: a torn ball that glows with the particle's colour, in nits.
		 */
		TValueOrError<void, FString> BuildFlameFoot(FMaterialGraph& Graph, UTexture& BillowsTexture, const SmokeExpressions::FTargets& Smoke)
		{
			const FGraphValue Burning =
				Graph.Custom(TEXT("Blue foot"), CMOT_Float1, TEXT("return StageFlameBurning(StagePuff(Coordinates, Random, Billows, BillowsSampler, SlopeRange, CreaseDepth), Eaten);"), FlameInputs(Graph, BillowsTexture), {TEXT("StageFlame.ush")});
			Graph.Connect(MP_EmissiveColor, ParticleExpressions::Color(Graph).Channel(TextureChannel::Rgb) * Burning * SmokeExpressions::Clear(Graph, Smoke));

			return MakeValue();
		}

		/**
		 * The star a granule bursts into as it burns out: a dozen fine sparks flung out from its
		 * middle, each a ray of its own length and brightness, bright at the middle and thinning
		 * to its end. The particle's colour is the star's light, in nits at a ray's root.
		 */
		TValueOrError<void, FString> BuildSparkBurst(FMaterialGraph& Graph, const SmokeExpressions::FTargets& Smoke)
		{
			const TCHAR* const Star = TEXT(R"hlsl(
				const float2 Across = (Coordinates - 0.5) * 2.0;
				const float Away = length(Across);
				const float Rays = 13.0;
				const float Turn = (atan2(Across.y, Across.x) / (2.0 * PI) + 0.5) * Rays;
				const float Ray = floor(Turn);
				const float Reach = 0.35 + 0.65 * PerihelionHash(float2(Ray, Random * 977.0));
				// How far the pixel lies off the ray's own line, against the ray's width: a tenth of a sprite's radius at its root, finer outward.
				const float Aim = 0.5 + 0.6 * (PerihelionHash(float2(Ray + 31.0, Random * 977.0)) - 0.5);
				const float Off = abs(Turn - Ray - Aim) / Rays * 2.0 * PI * Away;
				// A ray is drawn a pixel wide at least, and as much dimmer as that is wider than it is.
				const float Width = 0.035 * (1.2 - Away);
				const float Drawn = Width + 0.7 * length(float2(ddx(Across.x), ddy(Across.x)));
				return saturate(1.0 - Off / Drawn) * Width / Drawn * saturate(1.0 - Away / Reach) + saturate(1.0 - Away * 9.0) * 2.0;
			)hlsl");
			const FGraphValue Light = Graph.Custom(TEXT("Star"), CMOT_Float1, Star, TArray<TPair<FName, FGraphValue>>{{TEXT("Coordinates"), Graph.TextureCoordinate(0)}, {TEXT("Random"), ParticleExpressions::Random(Graph)}}, {});
			Graph.Connect(MP_EmissiveColor, ParticleExpressions::Color(Graph).Channel(TextureChannel::Rgb) * Light * SmokeExpressions::Clear(Graph, Smoke));

			return MakeValue();
		}

		/**
		 * A granule's streak (`Shaders/StageSpark.ush`): as long as the granule travels while the
		 * shutter is open, and as wide as the granule or, where that is thinner than a pixel, as a
		 * pixel, so that the light the granule leaves on the sensor is the same however fast it
		 * flies and however far off it is. The particle's colour is the granule's light, in candela.
		 */
		TValueOrError<void, FString> BuildSpark(FMaterialGraph& Graph, const SmokeExpressions::FTargets& Smoke)
		{
			const TArray<TPair<FName, FGraphValue>> Inputs = {
				{TEXT("Place"), Centred(Graph) * ParticleExpressions::Size(Graph) * 0.5},
				{TEXT("Speed"), ParticleExpressions::Speed(Graph)},
				{TEXT("ShutterSeconds"), Graph.Scalar(EffectDevices::ShutterParameter, static_cast<float>(EffectDevices::ShutterSeconds))},
				{TEXT("Width"), Graph.Constant(EffectDevices::GranuleDiameterMetres() * 100.0)},
			};
			const FGraphValue Streak = Graph.Custom(TEXT("Streak"), CMOT_Float1, TEXT("return StageSparkStreak(Place, Speed * ShutterSeconds, Width);"), Inputs, {TEXT("StageSpark.ush")});
			Graph.Connect(MP_EmissiveColor, ParticleExpressions::Color(Graph).Channel(TextureChannel::Rgb) * Streak * SmokeExpressions::Clear(Graph, Smoke));

			return MakeValue();
		}

		/**
		 * The hot air over a flame: no light of its own, only the scene behind it shifted along
		 * the relief's slopes, as strongly as the particle's alpha says and fading to its edge.
		 */
		TValueOrError<void, FString> BuildHeatShimmer(FMaterialGraph& Graph, UTexture& Relief)
		{
			const FGraphValue Coordinates = Graph.TextureCoordinate(0) + ParticleExpressions::Random(Graph) * Graph.Constant(FVector2D(5.3, 2.9));
			const FGraphValue Slope = Graph.Texture(TEXT("Ripples"), Relief, SAMPLERTYPE_Normal, Coordinates).XY();
			const FGraphValue Strength = Disc(Graph) * ParticleExpressions::Color(Graph).Channel(TextureChannel::Alpha) * 0.012;

			Graph.GetMaterial().RefractionMethod = RM_2DOffset;
			Graph.Connect(MP_EmissiveColor, Graph.Constant(FLinearColor::Black));
			Graph.Connect(MP_Opacity, Graph.Constant(0.0));
			Graph.Connect(MP_Refraction, Slope * Strength);

			return MakeValue();
		}
	}
}

namespace
{

	/**
	 * The effects' textures and materials (the CO2 fog, the flames, their shimmer and the sparks), and the collection
	 * of the plumes that stand in the air, which the jets' fog reads.
	 */
	PERIHELION_GENERATOR_STEP(EffectMaterials, Perihelion::StepOrder::Materials, ShowCollection, FixtureOptics, ScreenAtlas, SmokeTargets, Textures)
	{
		using namespace Perihelion;

		TArray<FName> PlumeVectors;

		for (int32 Plume = 0; Plume < PlumeBlock::Capacity; ++Plume)
		{
			for (int32 Vector = 0; Vector < PlumeBlock::VectorsPerPlume; ++Vector)
			{
				PlumeVectors.Add(FName(PlumeBlock::VectorName(Plume, Vector)));
			}
		}

		UMaterialParameterCollection& Plumes = CollectionWriter::Write(Context, PlumeBlock::Collection, {{.Name = PlumeBlock::Count}}, PlumeVectors);

		const TValueOrError<UTexture2D*, FString> Relief = TextureBaker::Bake(Context, EffectMaterials::ShimmerRelief);
		const TValueOrError<UTexture2D*, FString> Billows = TextureBaker::Bake(Context, EffectMaterials::Billows);

		for (const TValueOrError<UTexture2D*, FString>* const Baked : {&Relief, &Billows})
		{
			if (Baked->HasError())
			{
				return MakeError(Baked->GetError());
			}
		}

		const TCHAR* const PictureNames[] = {ScreenAtlas::Texture, FixtureOptics::BlankImages};
		const TValueOrError<TArray<UTexture*>, FString> Pictures = SurfaceGraph::FindTextures(Context, PictureNames);

		if (Pictures.HasError())
		{
			return MakeError(Pictures.GetError());
		}

		const TValueOrError<SmokeExpressions::FTargets, FString> Smoke = SmokeExpressions::Find(Context);

		if (Smoke.HasError())
		{
			return MakeError(Smoke.GetError());
		}

		const TArray<EMaterialUsage> Sprites = {MATUSAGE_NiagaraSprites};
		const FMaterialSettings Fog = {.Domain = MD_Surface, .Blend = BLEND_Masked, .ShadingModel = MSM_TwoSidedFoliage, .Usages = Sprites};
		const FMaterialSettings Glow = {.Domain = MD_Surface, .Blend = BLEND_Additive, .ShadingModel = MSM_Unlit, .Usages = Sprites};
		const FMaterialSettings Shimmer = {.Domain = MD_Surface, .Blend = BLEND_Translucent, .ShadingModel = MSM_Unlit, .Usages = Sprites};

		const TValueOrError<UMaterial*, FString> Written[] = {
			MaterialAssetWriter::WriteGraphMaterial(Context, EffectDevices::Co2FogMaterial, Fog,
				[&Billows](FMaterialGraph& Graph) {
			return EffectMaterials::BuildCo2Fog(Graph, *Billows.GetValue());
		}),
			MaterialAssetWriter::WriteGraphMaterial(Context, EffectDevices::FlameMaterial, Glow,
				[&Billows, &Smoke](FMaterialGraph& Graph) {
			return EffectMaterials::BuildFlame(Graph, *Billows.GetValue(), Smoke.GetValue());
		}),
			MaterialAssetWriter::WriteGraphMaterial(Context, EffectDevices::FlameFootMaterial, Glow,
				[&Billows, &Smoke](FMaterialGraph& Graph) {
			return EffectMaterials::BuildFlameFoot(Graph, *Billows.GetValue(), Smoke.GetValue());
		}),
			MaterialAssetWriter::WriteGraphMaterial(Context, EffectDevices::SparkMaterial, Glow,
				[&Smoke](FMaterialGraph& Graph) {
			return EffectMaterials::BuildSpark(Graph, Smoke.GetValue());
		}),
			MaterialAssetWriter::WriteGraphMaterial(Context, EffectDevices::SparkBurstMaterial, Glow,
				[&Smoke](FMaterialGraph& Graph) {
			return EffectMaterials::BuildSparkBurst(Graph, Smoke.GetValue());
		}),
			MaterialAssetWriter::WriteGraphMaterial(Context, EffectDevices::HeatShimmerMaterial, Shimmer,
				[&Relief](FMaterialGraph& Graph) {
			return EffectMaterials::BuildHeatShimmer(Graph, *Relief.GetValue());
		}),
			MaterialAssetWriter::WriteGraphMaterial(Context, JetFog::Material, JetFogMaterial::Settings(),
				[&Plumes, &Pictures, &Smoke](FMaterialGraph& Graph) {
			return JetFogMaterial::Build(Graph, Plumes, *Pictures.GetValue()[0], *Pictures.GetValue()[1], Smoke.GetValue());
		}),
		};

		TArray<UMaterialInterface*> Materials;

		for (const TValueOrError<UMaterial*, FString>& Material : Written)
		{
			if (Material.HasError())
			{
				return MakeError(Material.GetError());
			}

			Materials.Add(Material.GetValue());
		}

		return MaterialAssetWriter::Compile(Materials);
	}
}

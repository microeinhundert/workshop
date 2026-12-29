import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { hermeticGit } from '@microeinhundert/git/testing';
import { Array, Duration, Effect, FileSystem, Path, pipe, Record, Schema, String, Tuple } from 'effect';

import { checkSources, writeSources } from '#src/features/source-format/lib/source-format.ts';
import { projectWith } from '#tests/helpers/laid-out-project.ts';

/**
 * What HLSL holds and C++ does not, or writes another way, each without the layout the project gives it: semantics,
 * registers and modifiers, `in`, `out` and `inout`, attributes, swizzles, matrices, casts of whole vectors, the
 * engine's macros and its paths, and comments wherever they may stand.
 */
const Declaration = Schema.Literals([
  '#include "/Engine/Private/SceneData.ush"',
  '#include "/Engine/Private/Common.ush"',
  '#define   STAGE_BARS   8',
  '#define STAGE_BAR(Beat)   ((Beat)*4)',
  '#if   STAGE_BARS!=8\n#error   the bars do not match\n#endif',
  '#if FEATURE\nstatic const float Bars=8.;\n#else\nstatic const float Bars=.5;\n#endif',
  'struct FBar{float4 Position:SV_Position;nointerpolation uint Index:TEXCOORD0;centroid float2 Place:TEXCOORD1;};',
  'cbuffer Settings:register(b0){float4 Colour:packoffset(c0);}',
  'Texture2D<float4>Source:register(t0);',
  'StructuredBuffer<FBar>Bars;RWTexture2D<float>Reaches;',
  'groupshared float Shared[64];',
  'static const float Sizes[2][2]={{1.0,2.0},{3.0,-4.0}};',
  'void Split(in float3 In,inout float Sum,out float2 Rest){Sum+=In.x;Rest=In.yz;}',
  '/** A bar.\n   *  of four beats */\nfloat Bar(float Beat){return floor(Beat/4.0);}',
  '//no space\nfloat Bar(float Beat):SV_Target0{return Beat;}',
  '[numthreads(8,8,1)]void Main(uint3 Id:SV_DispatchThreadID,uint Thread:SV_GroupIndex){Reaches[Id.xy]=Thread;}',
  '[earlydepthstencil]\n\nfloat4 MainPS(FBar In):SV_Target0{return In.Position;}',
  '[maxvertexcount(3)]void Geometry(triangle FBar In[3],inout TriangleStream<FBar>Stream){Stream.RestartStrip();}',
]);

/**
 * A statement of a function's body in the same way.
 */
const Statement = Schema.Literals([
  'float2 Way=-float2(1.,.5)*Fog.xy.yx;',
  'FBar Bar=(FBar)0;',
  'const int Look=(int)round(Show.Look);',
  'const float3x3 Turn=float3x3(A[0],A[1],A[2]);Way=mul(Turn,Way.xyx).xy;',
  'const float3 Dies[2]={float3(1.0,0.0,0.0),float3(0.0,1.0,0.0)};',
  'const float Bright=Beat>0.5&&Bar<(2)?1.0:Way.x- -Way.y;',
  'const uint Size=Packed&0xffff;Size<<=2;',
  'UNROLL for(int Beat=0;Beat<4;++Beat){Way+=Beat;}',
  'UNROLL\nfor(int Beat=0;Beat<4;Beat++)Way+=Beat;',
  'BRANCH if(Way.x>0.0){return;}else if(Way.y>0.0){discard;}else Way=0.0;',
  '[unroll]for(int Beat=0;Beat<4;++Beat){continue;}',
  '[loop]\nwhile(Way.x>0.0){Way*=0.5;break;}',
  '[branch]if(Way.x>0.0){return;}',
  'do{Way*=0.5;}while(Way.x>1.0);',
  'switch((int)round(Look)){case LOOK_BARS:Way=1.0;break;case LOOK_RINGS:{return;}default:break;}',
  '// a reason\nWay=1.0;// another',
  'Way=/* the widest */1.0;',
  '#if FEATURE\nWay=2.0;\n#endif',
  `const float Long=${String.repeat('Read.SampleLevel(ReadSampler,Way+float2(0.5,-0.5),0.0).x*', 6)}1e-4;`,
]);

/**
 * How many declarations or statements stand in a row at most. Without
 * a bound a list may grow as long as the list of shaders around it.
 */
const IN_A_ROW = Schema.isMaxLength(10);

/**
 * A shader of a few declarations, one of them a function with a few statements.
 */
const Shader = Schema.Struct({
  after: Schema.Array(Declaration).check(IN_A_ROW),
  before: Schema.Array(Declaration).check(IN_A_ROW),
  statements: Schema.Array(Statement).check(IN_A_ROW),
});

/**
 * A shader's text.
 */
const shaderText = ({ after, before, statements }: typeof Shader.Type) => {
  return pipe([...before, 'void Body()\n{', ...statements, '}', ...after, ''], Array.join('\n'));
};

/**
 * A text without its white space: the plainest proof that nothing
 * else of it changed, which shares no code with the tool's own.
 */
const withoutWhiteSpace = (text: string) => {
  return String.replaceAll(text, /\s+/gu, '');
};

/**
 * The lines of a text that are directives, without their white space: each ends with its line, so none may run on.
 */
const directivesOf = (text: string) => {
  return pipe(text, String.split('\n'), Array.filter(String.startsWith('#')), Array.join('\n'), String.replaceAll(/[\t ]+/gu, ''));
};

/**
 * How many shaders the property is tried on.
 */
const SHADERS = 50;

/**
 * The shaders of one project: all that the property is tried on, since each project
 * starts git several times, which takes about as long as to lay a dozen of them out.
 */
const Shaders = Schema.Array(Shader).check(Schema.isMinLength(SHADERS), Schema.isMaxLength(SHADERS));

/**
 * How long the property may take: it lays every shader out twice and compares each layout with the text before it,
 * about a second of computing, which takes several times as long where other work holds every core.
 */
const LAYOUT_TIMEOUT = Duration.toMillis(Duration.seconds(20));

/**
 * The file of a project a shader stands in, by its place among the others.
 */
const fileAt = (index: number) => {
  return `Shaders/Bar${index}.usf`;
};

layer(NodeServices.layer)('Source format over any shader', (it) => {
  it.effect.prop(
    'moves nothing but white space, keeps every line break a directive or a comment ends with, and has nothing left to lay out',
    [Shaders],
    ([shaders]) => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const texts = Array.map(shaders, shaderText);

        const root = yield* projectWith(
          Record.fromEntries(
            Array.map(texts, (text, index) => {
              return Tuple.make(fileAt(index), text);
            }),
          ),
        );

        yield* writeSources(root);

        const formatted = yield* Effect.forEach(
          texts,
          (_text, index) => {
            return fileSystem.readFileString(path.join(root, fileAt(index)));
          },
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(Array.map(formatted, withoutWhiteSpace), Array.map(texts, withoutWhiteSpace));
        assert.deepStrictEqual(Array.map(formatted, directivesOf), Array.map(texts, directivesOf));

        yield* checkSources(root);
      }).pipe(hermeticGit);
    },
    {
      arbitrary: {
        runs: 1,
      },
      timeout: LAYOUT_TIMEOUT,
    },
  );
});

/**
 * Outbound ports. Implementations are injected at the composition root.
 * Domain and use cases never import Cloudflare bindings, fetch or HTTP adapters.
 *
 * @typedef {{mime: string, size: number, body: ReadableStream|Uint8Array,
 *   etag?: string, readBytes: () => Promise<Uint8Array>}} StoredAsset
 * @typedef {{get: (id:string)=>Promise<import('../domain/composition.js').Composition|null>,
 *   save: (composition:import('../domain/composition.js').Composition)=>Promise<void>,
 *   list: ()=>Promise<Array<import('../domain/composition.js').Composition>>}} CompositionRepository
 * @typedef {{get: (ref:import('../domain/identity.js').GenerationRef)=>Promise<import('../domain/generation.js').Generation|null>,
 *   save: (generation:import('../domain/generation.js').Generation)=>Promise<boolean>,
 *   listAll: (cursor?:string)=>Promise<{items:Array<import('../domain/generation.js').Generation>,cursor:string|null}>,
 *   claim: (generation:import('../domain/generation.js').Generation)=>Promise<boolean>,
 *   list: (draftId:string,cursor?:string)=>Promise<{items:Array<import('../domain/generation.js').Generation>,cursor:string|null}>}} GenerationRepository
 * @typedef {{get:(id:string)=>Promise<StoredAsset|null>,
 *   put:(id:string,asset:{mime:string,data:Uint8Array})=>Promise<void>}} ImageStore
 * @typedef {{get:(ref:import('../domain/identity.js').GenerationRef,range?:object)=>Promise<StoredAsset|null>,
 *   remove:(ref:import('../domain/identity.js').GenerationRef)=>Promise<void>,
 *   head:(ref:import('../domain/identity.js').GenerationRef)=>Promise<{mime:string,size:number}|null>,
 *   getPreview:(ref:import('../domain/identity.js').GenerationRef,key:string)=>Promise<StoredAsset|null>,
 *   putPreview:(ref:import('../domain/identity.js').GenerationRef,key:string,asset:{mime:string,data:Uint8Array})=>Promise<void>,
 *   previewInfo:(ref:import('../domain/identity.js').GenerationRef,version:string)=>Promise<{width:number,height:number}|null>,
 *   savePreviewInfo:(ref:import('../domain/identity.js').GenerationRef,version:string,info:{width:number,height:number})=>Promise<void>,
 *   removePreviews:(ref:import('../domain/identity.js').GenerationRef)=>Promise<void>,
 *   put:(ref:import('../domain/identity.js').GenerationRef,asset:{mime:string,data:Uint8Array})=>Promise<void>}} ResultStore
 * @typedef {{configured:()=>Promise<boolean>, get:()=>Promise<string|null>,
 *   save:(key:string)=>Promise<void>, remove:()=>Promise<void>}} CredentialVault
 * @typedef {{verify:(key:string)=>Promise<void>,
 *   submit:(request:object,key:string)=>Promise<object>,
 *   poll:(url:string,key:string,timeout?:number)=>Promise<object>,
 *   download:(url:string)=>Promise<{mime:string,data:Uint8Array}>,
 *   recoverUrl:(url:string,key:string)=>Promise<string|null>}} ImageGenerator
 * @typedef {{size:number, read:(offset:number,length:number)=>Promise<Uint8Array>}} RangeImageSource
 * @typedef {{inspect:(source:RangeImageSource)=>Promise<{width:number,height:number}>,
 *   render:(source:RangeImageSource,spec:import('./preview-policy.js').PreviewSpec)=>Promise<{mime:string,data:Uint8Array}>}} PreviewRenderer
 * @typedef {{compositions:CompositionRepository, generations:GenerationRepository,
 *   images:ImageStore, results:ResultStore, credentials:CredentialVault,
 *   generator:ImageGenerator,
 *   previewRenderer:PreviewRenderer,
 *   pollingClock:{now:()=>number,sleep:(milliseconds:number)=>Promise<void>},
 *   chatImages:{download:(file:object)=>Promise<{mime:string,data:Uint8Array}>},
 *   ids:()=>string, now:()=>string}} Ports
 */
export {};

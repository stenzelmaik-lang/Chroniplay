// Import already-produced files without image modification; original generation
// files remain in the image-production workspace. Every copied byte is hashed.
import {readFileSync,writeFileSync,mkdirSync,copyFileSync,existsSync,realpathSync} from 'node:fs';
import {resolve,join,relative,isAbsolute,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2),sourceArg=args.indexOf('--source-root');
if(sourceArg<0||!args[sourceArg+1])throw Error('Usage: node scripts/import-item-assets.mjs --source-root ABSOLUTE_PATH [--ids item.a,item.b]');
const sourceRoot=realpathSync(args[sourceArg+1]);
const source=JSON.parse(readFileSync(join(sourceRoot,'item-assets-manifest.json'),'utf8'));
const replaceReviewed=args.includes('--replace-reviewed');
const selection=args.indexOf('--ids'),ids=selection>=0?new Set(args[selection+1].split(',')):null;
const planned=JSON.parse(readFileSync(join(root,'data/item-catalog/asset-manifest.json'),'utf8'));
const enrichmentBytes=readFileSync(join(root,'data/item-catalog/catalog-enrichment.json'));
const objectKinds=new Map(JSON.parse(enrichmentBytes).map(entry=>[entry.itemId,entry.distinctUseKey]));
const targetPath=join(root,'data/item-assets/manifest.json');
const manifest=existsSync(targetPath)?JSON.parse(readFileSync(targetPath,'utf8')):{schemaVersion:1,artStyle:'urban-noir-plastic-single-v1',assets:[]};
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function inputPath(path){const absolute=realpathSync(resolve(sourceRoot,path));const rel=relative(sourceRoot,absolute);if(isAbsolute(rel)||rel==='..'||rel.startsWith('..\\')||rel.startsWith('../'))throw Error('Asset path escapes source root');return absolute;}
const imported=[];
for(const asset of source.assets.filter(a=>!ids||ids.has(a.itemId))){
 if(!/^item\.[a-z0-9-]+$/.test(asset.itemId)||asset.itemId!==asset.assetId||!planned.some(a=>a.itemId===asset.itemId))throw Error('Unknown or mismatched item identity');
 if(!objectKinds.has(asset.itemId)||(asset.distinctUseKey&&asset.distinctUseKey!==objectKinds.get(asset.itemId)))throw Error('Image object kind contradicts the current catalog');
 if(asset.status!=='ready'||asset.artStyle!==manifest.artStyle||asset.visualReview?.status!=='accepted')throw Error('Unreviewed or inconsistent image style');
 if(!asset.provenance?.rightsEvidence||!['ai-generated','licensed'].includes(asset.provenance.type)||(asset.provenance.type==='licensed'&&!asset.provenance.licenseSpdx))throw Error('Missing provenance/rights evidence');
 const variants=[];
 for(const role of ['catalog','thumbnail','detail']){
  const v=asset.variants.find(v=>v.role===role);if(!v||v.format!=='webp'||!v.hasAlpha||v.width<1||v.height<1)throw Error('Missing transparent WebP variant');
  const path=inputPath(v.file),bytes=readFileSync(path);if(digest(bytes)!==v.sha256||bytes.length!==v.bytes||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP')throw Error('Asset integrity mismatch');
  const filename=asset.itemId+(role==='catalog'?'':`-${role}`)+'.webp',target=join(root,'public/images/items',filename);
  if(!replaceReviewed&&existsSync(target)&&digest(readFileSync(target))!==v.sha256)throw Error('Refusing to overwrite a different existing image');
  variants.push({...v,file:'/images/items/'+filename,sourceFile:v.file});
 }
 const existing=manifest.assets.find(a=>a.itemId===asset.itemId),primary=variants.find(v=>v.role==='catalog');
 if(!replaceReviewed&&existing&&existing.variants.find(v=>v.role==='catalog')?.sha256!==primary.sha256)throw Error('Manifest already names a different image');
 if(manifest.assets.some(a=>a.itemId!==asset.itemId&&a.variants.some(v=>v.role==='catalog'&&v.sha256===primary.sha256)))throw Error('One image cannot count for different items');
 const prompt=inputPath(asset.provenance.promptFile),promptBytes=readFileSync(prompt);
 mkdirSync(join(root,'public/images/items'),{recursive:true});mkdirSync(join(root,'data/item-assets/prompts'),{recursive:true});
 for(const v of variants)copyFileSync(inputPath(v.sourceFile),join(root,'public',v.file));
 const promptPath=`data/item-assets/prompts/${asset.itemId}.txt`;writeFileSync(join(root,promptPath),promptBytes);
 const next={...asset,distinctUseKey:objectKinds.get(asset.itemId),path:primary.file,thumbnailPath:variants.find(v=>v.role==='thumbnail').file,detailPath:variants.find(v=>v.role==='detail').file,variants,provenance:{...asset.provenance,promptFile:promptPath,promptSha256:digest(promptBytes),sourceManifestCommit:source.catalogCommit}};
 manifest.assets=manifest.assets.filter(a=>a.itemId!==asset.itemId);manifest.assets.push(next);imported.push(asset.itemId);
}
if(ids&&imported.length!==ids.size)throw Error('Requested image missing from source manifest');
manifest.assets.sort((a,b)=>a.itemId.localeCompare(b.itemId));manifest.distinctReadyItemMotifs=manifest.assets.length;
manifest.schemaVersion=2;manifest.distinctReadyObjectKinds=new Set(manifest.assets.map(a=>objectKinds.get(a.itemId))).size;manifest.catalogEnrichmentSha256=digest(enrichmentBytes);
mkdirSync(dirname(targetPath),{recursive:true});writeFileSync(targetPath,JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({importedCount:imported.length,distinctReadyItemMotifs:manifest.assets.length,distinctReadyObjectKinds:manifest.distinctReadyObjectKinds},null,2));

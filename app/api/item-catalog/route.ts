import { z } from 'zod';
import { actor, json, failure, HttpError } from '@/server/access';
import { catalogPage, findCatalogItem, catalogAsset, catalogEnrichment } from '@/server/item-catalog';
const querySchema=z.object({query:z.string().max(200).default(''),category:z.string().max(100).default(''),offset:z.coerce.number().int().min(0).max(1000000).default(0),limit:z.coerce.number().int().min(1).max(48).default(24)});
export async function GET(req:Request) {
  try {
    await actor();
    const params=new URL(req.url).searchParams,id=params.get('id');
    if(id){const item=findCatalogItem(id);if(!item)throw new HttpError(404,'Kataloggegenstand nicht gefunden.');return json({item,enrichment:catalogEnrichment(item.id),asset:catalogAsset(item.id),status:'draft'});}
    const parsed=querySchema.safeParse(Object.fromEntries(params));
    if(!parsed.success)throw new HttpError(400,'Ungültige Katalogsuche.');
    return json(catalogPage(parsed.data));
  } catch(error) { return failure(error,req); }
}

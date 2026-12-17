import {readResearch} from '../research/store.ts';
import {queryResearch} from '../research/query.ts';
import {readIntroductions, localizeItems} from '../research/introductions.ts';

export async function GET(request: Request) {
  const state = await readResearch();
  const params = new URL(request.url).searchParams;
  const localized = params.has('lang') ? localizeItems(state.items, await readIntroductions(), params.get('lang') || 'en') : {items: state.items};
  return Response.json({...state, ...localized, ...queryResearch(localized.items, params)}, {headers: {'Cache-Control': 'no-store'}});
}

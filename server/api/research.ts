import {readResearch} from '../research/store.ts';
import {queryResearch} from '../research/query.ts';

export async function GET(request: Request) {
  const state = await readResearch();
  const params = new URL(request.url).searchParams;
  return Response.json({...state, ...queryResearch(state.items, params)}, {headers: {'Cache-Control': 'no-store'}});
}

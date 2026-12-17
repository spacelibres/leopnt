import {readResearch} from '../research/store.ts';

export async function GET(request: Request) {
  const state = await readResearch();
  const params = new URL(request.url).searchParams;
  const q = (params.get('q') || '').slice(0, 200).toLowerCase();
  const kind = params.get('kind');
  const limit = Math.min(200, Math.max(1, Number(params.get('limit')) || 50));
  const offset = Math.max(0, Number(params.get('offset')) || 0);
  const matches = state.items.filter(p => (!kind || p.kind === kind) && (!q || `${p.title} ${p.summary}`.toLowerCase().includes(q)));
  return Response.json({...state, total: matches.length, offset, items: matches.slice(offset, offset + limit)}, {headers: {'Cache-Control': 'no-store'}});
}

import {clientIpFromHeaders, locateClient} from '../../src/lib/geo.ts';


export async function GET(request: Request) {
  const ip = clientIpFromHeaders(request.headers);
  try {
    const location = await locateClient(ip);
    if (!location) {
      return Response.json(
        {error: 'IP 定位服务暂不可用，请稍后重试或手动输入经纬度'},
        {status: 502, headers: {'Cache-Control': 'no-store'}},
      );
    }
    return Response.json({location}, {headers: {'Cache-Control': 'no-store'}});
  } catch {
    return Response.json(
      {error: 'IP 定位服务暂不可用，请稍后重试或手动输入经纬度'},
      {status: 502, headers: {'Cache-Control': 'no-store'}},
    );
  }
}

import packageInfo from '../../package.json' with {type: 'json'};

export function GET(){
  return Response.json({status:'ok',version:packageInfo.version,release:process.env.LEOPNT_RELEASE??'local'}, {headers:{'Cache-Control':'no-store'}});
}

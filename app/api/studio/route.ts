import {NextRequest,NextResponse} from 'next/server';
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {Redis} from '@upstash/redis';
import {verifier} from '@/lib/studio/owner';
import {titles,validate} from '@/lib/studio/report';

export const dynamic='force-dynamic';
export const runtime='nodejs';
const ttl=12*3600;
const cookie='__Host-studio';
const hash=(v:string)=>createHash('sha256').update(v).digest('hex');
const digest=process.env.STUDIO_OWNER_SHA256||verifier;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{
  'Cache-Control':'private, no-store, max-age=0','Vary':'Cookie','X-Robots-Tag':'noindex, nofollow'
}});
const denied=()=>reply({error:'Sign in to view this report.'},401);
const offline=()=>reply({error:'Studio access is unavailable. Try again later.'},503);
function withCookie(key:string){
  const res=reply({ok:true});
  res.cookies.set(cookie,key,{path:'/',httpOnly:true,secure:true,sameSite:'strict',maxAge:key?ttl:0});
  return res;
}
async function handle(req:NextRequest){
 const game=req.nextUrl.searchParams.get('game')||'';
 if(!Object.hasOwn(titles,game))return reply({error:'Unknown game.'},404);
 const write=req.method==='POST';
 if(write && (req.headers.get('origin')!==req.nextUrl.origin || req.headers.get('content-type')!=='application/json'))return reply({error:'Invalid request.'},403);
 const token=req.cookies.get(cookie)?.value||'';
 if(!write&&!token)return denied();
 const url=process.env.UPSTASH_REDIS_REST_URL||process.env.KV_REST_API_URL;
 const auth=process.env.UPSTASH_REDIS_REST_TOKEN||process.env.KV_REST_API_TOKEN;
 if(!url||!auth||!/^[a-f0-9]{64}$/.test(digest))return offline();
 const db=new Redis({url,token:auth,automaticDeserialization:false,enableAutoPipelining:false});
 const session=(id:string)=>'studio:session:'+hash(digest+id);
 const key='studio:reports:v1:'+game;
 let body;
 if(write){
   const size=Number(req.headers.get('content-length')||Infinity);
   if(!(size>0&&size<=16384))return reply({error:'Use a smaller report.'},413);
   body=await req.json().catch(()=>null);
   if(body?.action==='login'){
     const k=body.key;
     if(typeof k!=='string'||!/^[\w-]{43}$/.test(k)||!timingSafeEqual(Buffer.from(hash(k)),Buffer.from(digest)))return denied();
     const id=randomBytes(32).toString('base64url');
     await db.set(session(id),'ok',{ex:ttl});
     return withCookie(id);
   }
   if(body?.action==='logout'){
     if(token)await db.del(session(token));
     return withCookie('');
   }
 }
 if(!/^[\w-]{43}$/.test(token)||await db.get(session(token))!=='ok')return denied();
 if(write){
   if(body?.action!=='save')return reply({error:'Unknown operation.'},400);
   let report;
   try{report=validate(body.report)}catch{return reply({error:'Invalid aggregate report.'},400)}
   const log=key+':'+report.source;
   await db.multi().lpush(log,JSON.stringify({...report,saved:new Date().toISOString()})).ltrim(log,0,89).exec();
 }
 const reports=await Promise.all(['meta','unity'].map(async source=>
    (await db.lrange<string>(key+':'+source,0,89)).map(r=>JSON.parse(r))));
 return reply({reports:reports.flat()});
}
export async function GET(req:NextRequest){try{return await handle(req)}catch{return offline()}}
export const POST=GET;

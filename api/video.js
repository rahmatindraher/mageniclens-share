import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
export default async function handler(req,res){
 if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');return res.status(405).end();}
 const id=String(req.query.id||'');
 if(!/^[A-Za-z0-9_-]{10,150}$/.test(id))return res.status(400).end();
 const key=process.env.GOOGLE_DRIVE_API_KEY;
 if(!key)return res.status(503).end();
 const url='https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(id);
 const params='&supportsAllDrives=true&key='+encodeURIComponent(key);
 try{
 const meta=await fetch(url+'?fields=mimeType,size'+params);
 if(!meta.ok)return res.status(404).end();
 const file=await meta.json();
 if(!String(file.mimeType).startsWith('video/'))return res.status(415).end();
 const size=Number(file.size);
 res.setHeader('Accept-Ranges','bytes');
 res.setHeader('Content-Type',file.mimeType);
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method==='HEAD'){if(Number.isSafeInteger(size))res.setHeader('Content-Length',String(size));return res.status(200).end();}
 const range=req.headers.range;
 if(range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range))return res.status(416).end();
 const upstream=await fetch(url+'?alt=media'+params,{headers:range?{Range:range}:{}});
 if(!upstream.ok){if(upstream.status===416&&Number.isSafeInteger(size))res.setHeader('Content-Range','bytes */'+size);return res.status(upstream.status===416?416:502).end();}
 if(range && upstream.status!==206){await upstream.body?.cancel();return res.status(502).end();}
 for(const h of ['content-range','content-length']){const v=upstream.headers.get(h);if(v)res.setHeader(h,v);}
 res.status(upstream.status);
 const stream=Readable.fromWeb(upstream.body);
 res.on('close',()=>stream.destroy());
 await pipeline(stream,res);
 }catch(e){if(!res.headersSent)return res.status(502).end();res.destroy();}
}

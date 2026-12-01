import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
const origin = 'https://mageniclens-share.vercel.app';
const esc = v => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export default async function handler(req,res) {
  const id = String(req.query.album || '');
  if (!/^[a-zA-Z0-9]{8}$/.test(id)) return res.redirect(302, origin);
  const url = origin + '/?album=' + encodeURIComponent(id);
  let title = 'Mageniclens Share', image = origin + '/mageniclens-cover.jpg';
  try {
    const project = process.env.FIREBASE_PROJECT_ID;
    const key = process.env.FIREBASE_API_KEY;
    const response = await fetch('https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(project)+'/databases/(default)/documents/albums/'+id+'?key='+encodeURIComponent(key), {signal:AbortSignal.timeout(3500)});
    if (response.ok) {
      const f = (await response.json()).fields || {};
      if (f.hasPassword?.booleanValue === false && f.password?.stringValue === '' && f.enableWatermark?.booleanValue === false) {
        title = f.folderName?.stringValue || title;
        const folder = f.folderId?.stringValue || '';
        if (/^[A-Za-z0-9_-]+$/.test(folder)) {
          const params = new URLSearchParams({q:"'"+folder+"' in parents and mimeType contains 'image/' and trashed = false",fields:'files(id)',pageSize:'1',orderBy:'name',key:process.env.GOOGLE_DRIVE_API_KEY || ''});
          const drive = await fetch('https://www.googleapis.com/drive/v3/files?'+params,{signal:AbortSignal.timeout(3500)});
          if (drive.ok) {
            const photo = (await drive.json()).files?.[0]?.id;
            if (photo && /^[A-Za-z0-9_-]+$/.test(photo)) image = 'https://lh3.googleusercontent.com/d/'+photo+'=s1200';
          }
        }
      }
    }
  } catch (_) {}
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','text/html; charset=utf-8');
  const tags = '<meta property="og:type" content="website"><meta property="og:title" content="'+esc(title)+'"><meta property="og:description" content="Lihat dan pilih foto galeri Anda di Mageniclens Share."><meta property="og:url" content="'+esc(url)+'"><meta property="og:site_name" content="Mageniclens Share">'+(image?'<meta property="og:image" content="'+esc(image)+'"><meta name="twitter:card" content="summary_large_image">':'');
  try {
    const html = await readFile(join(process.cwd(),'index.html'),'utf8');
    return res.status(200).send(html.replace(/<meta\s+property="og:[^"]+"[^>]*>/gi,'').replace(/<title>[^<]*<\/title>/i,()=>'<title>'+esc(title)+'</title>'+tags));
  } catch (_) {
    return res.status(200).send('<!doctype html><html><head><title>'+esc(title)+'</title>'+tags+'</head><body><a href="/index.html?album='+id+'">Buka galeri</a></body></html>');
  }
}

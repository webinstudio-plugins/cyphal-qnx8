import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const types = {
  '.html':'text/html', '.svg':'image/svg+xml', '.css':'text/css',
  '.js':'text/javascript', '.mjs':'text/javascript', '.json':'application/json',
  '.txt':'text/plain', '.woff2':'font/woff2'
};

export async function serve(port=0) {
  const root=resolve('docs');
  const server = createServer(async(req,res)=>{
    try {
      const url=new URL(req.url,'http://127.0.0.1');
      const request=decodeURIComponent(url.pathname);
      const path=resolve(root, request==='/' ? 'index.html' : '.'+request);
      if (!path.startsWith(root+sep) || !types[extname(path)]) throw Error('Invalid path');
      const data=await readFile(path);
      res.writeHead(200, {'Content-Type':types[extname(path)],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      res.end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve,reject)=>server.on('error',reject).listen(port,'127.0.0.1',resolve));
  return {url:'http://127.0.0.1:'+server.address().port+'/',close:()=>new Promise(resolve=>server.close(resolve))};
}

if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const site=await serve(Number(process.env.PORT || 8080));
  console.log('Serving '+site.url);
}

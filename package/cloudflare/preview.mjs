// Static preview with the deployment's CSP and MIME types. No CAS endpoint.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {extname} from 'node:path';

const directory=new URL('./output/site/',import.meta.url);
const types={'.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.html':'text/html; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json',
  '.png':'image/png','.svg':'image/svg+xml','.wasm':'application/wasm','.zip':'application/zip'};
export async function preview(port=0,record=()=>{},override=()=>null) {
  const manifest=JSON.parse(readFileSync(new URL('../manifest.json',directory),'utf8'));
  const rules=readFileSync(new URL('_headers',directory),'utf8').trim().split(/\r?\n\r?\n/).map(group=>{
    const [path,...lines]=group.split(/\r?\n/);
    return [path,lines.map(line=>line.trim().split(/:\s+(.+)/).slice(0,2))];
  });
  const server=createServer((req,res)=>{
    const path=new URL(req.url,'http://localhost').pathname;
    record(req.method,path);
    for(const [pattern,headers] of rules) {
      if(pattern.endsWith('*')?path.startsWith(pattern.slice(0,-1)):pattern===path) {
        for(const [key,value] of headers) res.setHeader(key,value);
      }
    }
    let file=path==='/'?'index.html':path.slice(1);
    const custom=override(file);
    if(!['GET','HEAD'].includes(req.method) || (!Object.hasOwn(manifest.assets,file) && !custom) || file==='_headers') {
      res.statusCode=404;
      file='404.html';
    }
    const bytes=custom?.bytes||readFileSync(fileURLToPath(new URL(file,directory)));
    if(custom?.status) res.statusCode=custom.status;
    res.setHeader('Content-Type',types[extname(file)]||'text/plain; charset=utf-8');
    res.setHeader('Content-Length',bytes.length);
    res.end(req.method==='HEAD'?undefined:bytes);
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(port,'127.0.0.1',resolve));
  return {url:'http://127.0.0.1:'+server.address().port+'/',server};
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const {url}=await preview(Number(process.argv[2]||8788));
  console.log('弧光 CAS 计算  '+url);
}

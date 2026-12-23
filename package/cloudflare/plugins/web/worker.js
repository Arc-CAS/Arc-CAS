// Classic Worker for wide WebKit support. Only same-origin static assets.
const runtime=new URL('../@RUNTIME@',self.location.href).href;
const archive=new URL('../@MATH@',self.location.href);
let request;
self.onmessage=async ({data})=>{
  try {
    if(data.kind==='start') {
      self.postMessage({kind:'stage',label:'加载数学引擎'});
      importScripts(runtime+'pyodide.js');
      const [py,response]=await Promise.all([
        loadPyodide({indexURL:runtime,env:{SYMPY_CACHE_SIZE:'128',PYTHONDONTWRITEBYTECODE:'1'}}),
        fetch(archive)
      ]);
      if(!response.ok) throw Error('Missing math archive');
      const bytes=new Uint8Array(await response.arrayBuffer());
      self.postMessage({kind:'stage',label:'准备符号计算'});
      py.FS.writeFile('/tmp/cas.zip',bytes);
      py.runPython("import sys\nsys.path.insert(0, '/tmp/cas.zip')\nimport cloud_bridge");
      const bridge=py.pyimport('cloud_bridge');
      const warning=bridge.start(data.snapshot||'');
      request=bridge.request;
      self.postMessage({kind:'ready',warning});
    } else if(data.kind==='run') {
      const result=JSON.parse(request(JSON.stringify(data.payload)));
      self.postMessage({kind:'result',id:data.id,result});
    }
  } catch(e) {
    self.postMessage({kind:'error',id:data.id,reason:e.message});
  }
};

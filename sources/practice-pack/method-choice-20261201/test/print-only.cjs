'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'test-results');
fs.mkdirSync(out,{recursive:true});
const profile=fs.mkdtempSync(path.join(out,'browser-profile-'));
const browser=spawn(process.env.METHOD_CHOICE_BROWSER||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-sandbox','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let ws;const results=[];const errors=[];
(async()=>{
 try{
  const active=path.join(profile,'DevToolsActivePort');let port;
  for(let i=0;i<150;i++){if(fs.existsSync(active)){port=Number(fs.readFileSync(active,'utf8').split('\n')[0]);break;}await delay(100);}
  if(!port)throw Error('No isolated browser debugging port');
  const pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  const target=pages.find(p=>p.type==='page');if(!target)throw Error('No browser page');
  ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
  let seq=0;const pending=new Map();
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const q=pending.get(m.id);pending.delete(m.id);clearTimeout(q.timer);m.error?q.reject(Error(JSON.stringify(m.error))):q.resolve(m.result);}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},30000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  const ready=async()=>{for(let i=0;i<50;i++){if(await evaluate("document.readyState==='complete' && !!document.querySelector('#method-vsm')"))return;await delay(100);}throw Error('Page did not finish loading');};
  await send('Page.enable');await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:pathToFileURL(path.join(root,'public/index.html')).href});await ready();
  const note='PRINTSTART\n'+Array.from({length:60},(_,i)=>'Printed note line '+(i+1)+': The whole response must remain readable across page boundaries.').join('\n')+'\nPRINTEND';
  await evaluate("document.querySelector('textarea').value="+JSON.stringify(note));
  const pdf=await send('Page.printToPDF',{printBackground:false,paperWidth:8.27,paperHeight:11.69,marginTop:.5,marginBottom:.5,marginLeft:.5,marginRight:.5,displayHeaderFooter:true,headerTemplate:'<div></div>',footerTemplate:'<div style="font-size:9px;width:100%;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>'});
  const bytes=Buffer.from(pdf.data,'base64');assert.ok(bytes.subarray(0,5).equals(Buffer.from('%PDF-')));fs.writeFileSync(path.join(out,'print-layout.pdf'),bytes);
  fs.writeFileSync(path.join(out,'print-generation-report.json'),JSON.stringify({status:'passed',bytes:bytes.length,longNoteLines:60,nativeBrowserPdf:true})+'\n');console.log('Native browser print PDF generated');
 }catch(e){fs.writeFileSync(path.join(out,'print-generation-report.json'),JSON.stringify({status:'failed',error:e.stack,results},null,2));console.error(e.stack);process.exitCode=1;}
 finally{if(ws)ws.close();browser.kill();setTimeout(()=>process.exit(process.exitCode||0),250);}
})();

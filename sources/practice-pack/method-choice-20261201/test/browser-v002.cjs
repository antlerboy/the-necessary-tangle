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
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  const ready=async()=>{for(let i=0;i<50;i++){if(await evaluate("document.readyState==='complete' && !!document.querySelector('#method-vsm')"))return;await delay(100);}throw Error('Page did not finish loading');};
  await send('Page.enable');await send('Runtime.enable');
  const waitFor = async expression => { for(let i=0;i<100;i++){if(await evaluate(expression))return;await delay(100);}throw Error('Browser condition timed out: '+expression); };
  const selectFile = async file => {
    const tree=await send('DOM.getDocument',{depth:0});
    const input=await send('DOM.querySelector',{nodeId:tree.root.nodeId,selector:'#import-work'});
    await send('DOM.setFileInputFiles',{nodeId:input.nodeId,files:[file]});
    await waitFor("!document.querySelector('#apply-import').disabled || document.querySelector('#import-status').textContent.startsWith('File not loaded:')");
  };
  const firstValue=()=>evaluate("document.querySelector('textarea').value");
  for(const [name,width,height]of[['desktop',1440,1000],['mobile',390,844]]){
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:pathToFileURL(path.join(root,'public/index.html')).href});await ready();
    const layout=await evaluate("({width:innerWidth,scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth,labels:[...document.querySelectorAll('textarea')].every(e=>!!document.querySelector('label[for=\"'+e.id+'\"]')),heading:document.querySelectorAll('h1').length})");
    assert.ok(layout.scroll<=layout.client+1,JSON.stringify(layout));assert.equal(layout.heading,1);assert.ok(layout.labels);
    assert.equal(await evaluate("getComputedStyle(document.querySelector('#openUpdates'),'::after').backgroundColor"),'rgb(141, 41, 41)');
    const selection=await evaluate("document.querySelector('#concern').value='allocation';document.querySelector('#purpose').value='no';document.querySelector('#excluded').value='yes';document.querySelector('#choice-form').requestSubmit();[...document.querySelectorAll('#recommendations a')].map(a=>a.hash)");
    assert.deepEqual(selection,['#method-csh','#method-ssm','#method-psms']);assert.equal(await evaluate('document.activeElement.id'),'recommendations');
    await evaluate("document.querySelector('#queue-form').requestSubmit()");
    const queue=await evaluate("document.querySelector('#queue-result').textContent");assert.match(queue,/145/);assert.match(queue,/100/);
    const downloadDir=fs.mkdtempSync(path.join(out,'download-'+name+'-'));
    await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloadDir,eventsEnabled:true});
    const savedNote='Synthetic saved note <script>window.__injected=true</script>';
    await evaluate("document.querySelector('textarea').value="+JSON.stringify(savedNote)+";document.querySelector('#export-work').click()");
    const exportedFile=path.join(downloadDir,'method-choice-worksheet.json');
    for(let i=0;i<100&&!fs.existsSync(exportedFile);i++)await delay(100);
    assert.ok(fs.existsSync(exportedFile),'Actual export did not reach disk');
    const exported=JSON.parse(fs.readFileSync(exportedFile,'utf8'));
    assert.equal(exported.schema,'tangle-method-choice-worksheet');assert.equal(exported.version,'0.02');assert.equal(exported.choice.concern,'allocation');assert.equal(exported.queue.initial,'120');assert.equal(exported.responses[0].response,savedNote);
    await evaluate("document.querySelectorAll('textarea')[0].value='Local note to preserve';document.querySelectorAll('textarea')[1].value='Another local note';document.querySelector('#concern').value='local';document.querySelector('#initial').value='7'");
    await selectFile(exportedFile);
    assert.equal(await firstValue(),'Local note to preserve');assert.equal(await evaluate("document.querySelector('#initial').value"),'7');
    await evaluate("document.querySelector('#apply-import').click()");
    assert.equal(await firstValue(),'Local note to preserve');assert.equal(await evaluate("document.querySelectorAll('textarea')[1].value"),'Another local note');assert.equal(await evaluate("document.querySelector('#initial').value"),'120');assert.equal(await evaluate("document.querySelector('#concern').value"),'allocation');
    await selectFile(exportedFile);
    await evaluate("document.querySelector('#replace-existing').checked=true;document.querySelector('#apply-import').click()");
    assert.equal(await firstValue(),savedNote);assert.equal(await evaluate("document.querySelectorAll('textarea')[1].value"),'');assert.equal(await evaluate("window.__injected===undefined"),true);
    const legacyFile=path.join(downloadDir,'legacy.json');
    fs.writeFileSync(legacyFile,JSON.stringify({version:'0.01',responses:[{method:exported.responses[0].method,prompt:exported.responses[0].prompt,response:'Restored legacy note'}]}));
    await evaluate("document.querySelectorAll('textarea')[1].value='Omitted note stays';document.querySelector('#initial').value='9'");
    await selectFile(legacyFile);assert.equal(await evaluate("document.querySelector('#restore-context').disabled"),true);
    await evaluate("document.querySelector('#replace-existing').checked=true;document.querySelector('#apply-import').click()");
    assert.equal(await firstValue(),'Restored legacy note');assert.equal(await evaluate("document.querySelectorAll('textarea')[1].value"),'Omitted note stays');assert.equal(await evaluate("document.querySelector('#initial').value"),'9');
    const invalidFile=path.join(downloadDir,'invalid.json');
    fs.writeFileSync(invalidFile,JSON.stringify({version:'0.01',responses:[{...exported.responses[0],response:'MUST NOT APPLY'},{method:'unknown',prompt:'unknown',response:'bad'}]}));
    await selectFile(invalidFile);assert.equal(await evaluate("document.querySelector('#apply-import').disabled"),true);assert.equal(await firstValue(),'Restored legacy note');
    assert.equal(await evaluate("document.querySelector('#initial').value"),'9');
    if(name==='desktop'){
      const longNote='PRINTSTART\n'+Array.from({length:60},(_,i)=>'Printed note line '+(i+1)+': The whole response must remain readable across page boundaries.').join('\n')+'\nPRINTEND';
      await evaluate("document.querySelector('textarea').value="+JSON.stringify(longNote)+";document.querySelector('#queue-form').requestSubmit()");
      const pdf=await send('Page.printToPDF',{printBackground:false,paperWidth:8.27,paperHeight:11.69,marginTop:.5,marginBottom:.5,marginLeft:.5,marginRight:.5,displayHeaderFooter:true,headerTemplate:'<div></div>',footerTemplate:'<div style="font-size:9px;width:100%;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>'});
      const bytes=Buffer.from(pdf.data,'base64');assert.ok(bytes.subarray(0,5).equals(Buffer.from('%PDF-')));fs.writeFileSync(path.join(out,'print-layout.pdf'),bytes);
    }
    await evaluate("document.querySelector('#concern').focus()");
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
    assert.equal(await evaluate('document.activeElement.id'),'purpose');
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});assert.equal(await evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches"),true);
    const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(shot.data,'base64'));
    results.push({viewport:name,width,height,layout,selection,actualDownloadBytes:fs.statSync(exportedFile).size,downloadPersistence:'passed',previewNoMutation:'passed',preserveConflicts:'passed',explicitReplacement:'passed',contextRoundTrip:'passed',legacyCompatibility:'passed',rejectInvalidWholeFile:'passed',inertHtmlNotes:'passed',keyboard:'passed',reducedMotion:'passed'});
  }
  await send('Emulation.setScriptExecutionDisabled',{value:true});await send('Page.navigate',{url:pathToFileURL(path.join(root,'public/index.html')).href});await delay(500);
  const tree=await send('DOM.getDocument',{depth:0});const found=await send('DOM.querySelectorAll',{nodeId:tree.root.nodeId,selector:'.method'});assert.equal(found.nodeIds.length,17);
  const table=await send('DOM.querySelectorAll',{nodeId:tree.root.nodeId,selector:'#comparison tbody tr'});assert.equal(table.nodeIds.length,14);assert.deepEqual(errors,[]);
  const report={status:'passed',version:'0.02',results,noJavaScript:{examples:17,situationRows:14},printPdfGenerated:true,printLayoutReview:'separate PDF extraction/render report',browserErrors:errors,humanPractitionerAcceptance:'not recorded'};
  fs.writeFileSync(path.join(out,'browser-report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
 }catch(e){fs.writeFileSync(path.join(out,'browser-report.json'),JSON.stringify({status:'failed',error:e.stack,results},null,2));console.error(e.stack);process.exitCode=1;}
 finally{if(ws)ws.close();browser.kill();setTimeout(()=>process.exit(process.exitCode||0),250);}
})();

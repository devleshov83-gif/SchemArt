const test = require('node:test')
const assert = require('node:assert/strict')
const {execFileSync} = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {pathToFileURL} = require('node:url')

const chrome = process.env.SCHEMART_CHROME
const options = {skip: !chrome && 'Set SCHEMART_CHROME to the Chrome executable'}
function browser(t) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'schemart-browser-'))
  t.after(() => fs.rmSync(profile, {recursive:true, force:true, maxRetries:5}))
  return page => execFileSync(chrome, [
    '--headless', '--no-first-run', '--disable-background-networking',
    '--user-data-dir=' + profile, '--virtual-time-budget=5000','--dump-dom', pathToFileURL(page).href
  ], {encoding:'utf8', timeout:30000, windowsHide:true, stdio:'pipe'})
}

test('local index.html renders the starter circuit', options, t => {
  const html = browser(t)(path.resolve(__dirname, '../index.html'))
  const sheet = html.match(/<svg\b[^>]*id="sheet"[^>]*>[\s\S]*?<\/svg>/)?.[0]
  assert.ok(sheet, 'Missing drawing sheet')
  assert.equal(sheet.match(/data-part="\d+"/g)?.length, 13)
  assert.equal(sheet.match(/data-wire="\d+"/g)?.length, 14)
})

function editor(t, setup='') {
  const run = browser(t)
  const root = path.join(__dirname,'..')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'schemart-page-'))
  t.after(() => fs.rmSync(dir, {recursive:true, force:true, maxRetries:5}))
  for (const file of ['model.js','views.js','editor.js','wires.js','exports.js','drafts.js','shared-devices.js','kos-face.js','step.js'])
    fs.copyFileSync(path.join(root,file),path.join(dir,file))
  const page = path.join(dir,'index.html')
  const source = fs.readFileSync(path.join(root,'index.html'),'utf8')
    .replace('<script src="model.js">',`<script>${setup}</script><script src="model.js">`)
  return function visit(script) {
    fs.writeFileSync(page,source.replace('</html>',`<script>(async()=>{${script}})()</script></html>`))
    return run(page)
  }
}

test('projects start screen, custom artwork, scaling and free canvas',options,t=>{
  const html=editor(t)(`
    if(!$('recovery').open)return
    $('homeNew').click()
    replaceDoc(${JSON.stringify(require('../examples/multipin.schemart.json'))})
    selected=2;render();$('edit').click()
    $('factor').value=50
    strokes.push(['rect',-40,-20,40,20])
    $('props').querySelector('form').requestSubmit()
    part(2).x=-2000
    render();$('fit').click()
    Model.validate(doc)
    if(terminal(part(2),16)[0]===-1955 && $('drawing').innerHTML.includes('x="-40" y="-20"') && bounds()[0]<-2000)
      document.body.dataset.custom='ok'
  `)
  assert.match(html, /<body data-custom="ok"/)
})

test('drawing editor moves lines and pins, rotates and escapes captions',options,t=>{
  const html=editor(t)(`
    $('recovery').close()
    replaceDoc(${JSON.stringify(require('../examples/multipin.schemart.json'))})
    selected=2;render();$('edit').click();$('widePad').click()
    pad.setPointerCapture=()=>{}
    function mouse(x,y,dataset={}){
      const p=new DOMPoint(x,y).matrixTransform(pad.getScreenCTM())
      return {button:0,clientX:p.x,clientY:p.y,target:{dataset}}
    }
    pen.value='line';pad.onpointerdown(mouse(0,0));pad.onpointermove(mouse(20,20));pad.onpointerup()
    pad.onpointerdown(mouse(10,10,{i:'0'}));pad.onpointermove(mouse(20,10));pad.onpointerup()
    pad.onpointerdown(mouse(30,20,{grip:'3'}));pad.onpointermove(mouse(50,30));pad.onpointerup()
    pad.onpointerdown(mouse(-90,-30,{anchor:'0'}));pad.onpointermove(mouse(-70,-60));pad.onpointerup()
    pen.value='text';$('caption').value='<DI1>';$('angle').selectedIndex=1
    pad.onpointerdown(mouse(0,0));pad.onpointerup();$('applyArt').click()
    const p=Model.validate(doc).parts[1]
    if(p.art[0].join()==='line,10,0,50,30' && p.art[1][4]===90 &&
       p.anchors[0].join()==='0,-70,-60' && sheet.innerHTML.includes('&lt;DI1&gt;'))
      document.body.dataset.drawing='ok'
  `)
  assert.match(html, /<body data-drawing="ok"/)
})

test('multi-pin devices render with their own pin indexes', options, t => {
  const visit=editor(t)
  const html=visit(`
    replaceDoc(${JSON.stringify(require('../examples/multipin.schemart.json'))})
    document.body.dataset.count=sheet.querySelectorAll('[data-pin]').length
  `)
  assert.match(html, /<body data-count="18"/)
  assert.match(html, /data-pin="2,18"/)
})

test('desktop shortcuts and exports use native file commands', options, t => {
  const visit = editor(t, `
    const requests=[]
    window.__TAURI__={core:{invoke:async (command,payload)=>{
      if (command==='open_project') return [JSON.stringify({
        version:1,title:'Шкаф',parts:[],wires:[],layout:[],models:[{id:'R1',width:18,t:4}]
      }),'link']
      if (command==='save_file') requests.push(payload)
    }}}
  `)
  const html = visit(`
    $('recovery').close()
    await $('load').onclick()
    document.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,code:'KeyS'}))
    $('exportBtn').click()
    tabs[2].click()
    $('librarySave').click()
    const [project,svg,library]=requests
    if (JSON.parse(project.data).title==='Шкаф' && svg.data.includes('<svg') &&
        JSON.parse(library.data).commands[0].value.id==='R1')
      document.body.dataset.formats=requests.map(p=>p.ext).join(',')
  `)
  assert.match(html, /<body data-formats="schemart.json,svg,library.json"/)
})

test('drafts survive restart, project switches and undo', options, t => {
  const visit = editor(t)
  const first = visit(`
    $('titleField').value='Проект 1'
    $('titleField').dispatchEvent(new Event('change'))
    await 0
    $('blank').click()
    await 0
    $('undo').click()
    document.body.dataset.count=listDrafts().length
    localStorage.setItem(draftPrefix+'bad','{')
  `)
  assert.match(first, /<body data-count="2"/)
  const second = visit(`
    if (!$('recovery').open) return
    const row=[...$('draftList').children].find(r=>r.textContent.includes('Проект 1'))
    row.querySelector('button').click()
    await 0
    document.body.dataset.result=[doc.title,doc.parts.length,listDrafts().length].join('/')
    Storage.prototype.setItem=()=>{throw Error('quota')}
    $('blank').click()
    await 0
    if ($('drafts').classList.contains('error') && !doc.parts.length) document.body.dataset.warning='yes'
  `)
  assert.match(second, /<body data-result="Проект 1\/13\/3" data-warning="yes"/)
})

test('library creates a controller and places a separate copy',options,t=>{
  const html=editor(t)(`
    $('createShortcut').click()
    $('note').value='Мой контроллер'
    addPort(-30,-30);addPort(30,30)
    $('applyArt').click()
    const saved=myDevices()[0]
    if(saved.left.join()!=='DI1,DI2')return
    placeDevice(saved)
    const pt=new DOMPoint(210,210).matrixTransform(sheet.getScreenCTM())
    sheet.onpointerdown({button:0,clientX:pt.x,clientY:pt.y,target:sheet})
    const copy=Model.validate(doc).parts.at(-1)
    if(copy.note===saved.note&&copy.anchors.length===2&&Model.pins(kosMaster).length===30)
       document.body.dataset.library='ok'
  `)
  assert.match(html, /<body data-library="ok"/)
})

test('left marquee moves parts together and right drag only pans',options,t=>{
  const html=editor(t)(`
    $('recovery').close()
    replaceDoc(${JSON.stringify(require('../examples/multipin.schemart.json'))})
    sheet.setPointerCapture=()=>{}
    const at=(x,y,target=sheet,button=0)=>{
      const pt=new DOMPoint(x,y).matrixTransform(sheet.getScreenCTM())
      return {target,button,clientX:pt.x,clientY:pt.y,preventDefault(){}}
    }
    const old=cx
    sheet.onpointerdown(at(100,150));sheet.onpointermove(at(620,330));sheet.onpointerup()
    if(cx!==old||groupIds.size!==2)return
    sheet.onpointerdown(at(210,250,sheet.querySelector('[data-part="1"]')))
    sheet.onpointermove(at(250,270));sheet.onpointerup()
    if(part(1).x!==250||part(2).x!==530||part(3).x!==810)return
    sheet.onpointerdown(at(200,100,sheet,2));sheet.onpointermove(at(270,100));sheet.onpointerup()
    if(cx!==old&&part(1).x===250)document.body.dataset.group='ok'
  `)
  assert.match(html, /<body data-group="ok"/)
})

test('single library preview and marquee selection inside symbol',options,t=>{
  const html=editor(t)(`
    $('recovery').close();tabs[2].click();openSymbol(structuredClone(kosMaster),true)
    pad.setPointerCapture=()=>{}
    const at=(x,y,dataset={})=>{
      const pt=new DOMPoint(x,y).matrixTransform(pad.getScreenCTM())
      return {button:0,target:{dataset},clientX:pt.x,clientY:pt.y}
    }
    pad.onpointerdown(at(-270,-110));pad.onpointermove(at(270,110));pad.onpointerup()
    if(groupArt.size!==strokes.length)return
    $('note').value='Мой блок'
    $('applyArt').click()
    const svg=$('devicePreview').querySelector('svg')
    if($('deviceRows').querySelectorAll('button').length===5+sharedDevices.length&&
      $('deviceBrowser').querySelectorAll('svg').length===1&&svg.clientWidth<=$('devicePreview').clientWidth)
      document.body.dataset.preview='ok'
  `)
  assert.match(html, /<body data-preview="ok"/)
})

test('extra DI4 can be dragged and deleted without selecting SVG text',options,t=>{
  const html=editor(t)(`
    $('recovery').close();tabs[2].click();openSymbol(structuredClone(kosMaster),true)
    pad.setPointerCapture=()=>{}
    const count=strokes.length
    $('pinName').value='DI4'
    addPort(52,-160);drawPreview()
    const at=(x,y)=>{
      const pt=new DOMPoint(x,y).matrixTransform(pad.getScreenCTM())
      return {button:0,target:{dataset:{anchor:'30'}},clientX:pt.x,clientY:pt.y}
    }
    $('pinName').focus()
    pad.onpointerdown(at(52,-160));pad.onpointermove(at(60,-170));pad.onpointerup()
    if(document.activeElement!==pad||getComputedStyle(pad.querySelector('text')).userSelect!=='none'||!pinCaption(30))return
    pad.dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',bubbles:true}))
    if(Model.pins(preview).length!==30||strokes.length!==count||!preview.left.includes('DI4'))return
    $('backShape').click()
    if(Model.pins(preview).length===31&&pinCaption(30))document.body.dataset.pin='ok'
  `)
  assert.match(html, /<body data-pin="ok"/)
})

test('recent previews, save handles and drawing exports',options,t=>{
 const html=editor(t,`
   const saves=[]
   window.__TAURI__={core:{invoke:async (_,p)=>{saves.push(p);return 0}}}
 `)(`
   saveDraft();showDrafts()
   if(!$('draftList').querySelector('svg path'))return
   $('recovery').close()
   await saveProject(false)
   if(saves.length||!draft.key)return
   await saveProject(true)
   showDrafts();$('draftList').querySelector('button').click()
   await saveProject(false);await saveProject(true)
   if(saves[0].handle!==null||saves[1].handle!==0||saves[2].handle!==null)return
   await exportDrawing('dxf')
   if(!saves[3].data.includes('AcDbLine')||!saves[3].data.includes('AcDbText')||saves[3].data.includes('NaN'))return
   await exportDrawing('png')
   await exportDrawing('pdf')
   if(saves[4].data.startsWith('iVBOR')&&atob(saves[5].data).startsWith('%PDF-1.4'))document.body.dataset.files='ok'
 `)
 assert.ok(html.includes('<body data-files="ok"'))
})

test('separate relay strokes cover both outer corners at high zoom',options,t=>{
 const html=editor(t)(`
   $('recovery').close()
   const art=[['line',0,-10,0,0],['line',0,0,6,0],['line',6,0,14,5]]
   const device={...kosMaster,art,anchors:[],hideBase:true}
   openSymbol(device,true)
   pad.setAttribute('viewBox','-3 -6 20 12')
   const paths=[...pad.querySelectorAll('path[data-i]')]
   const covered=(x,y)=>paths.some(p=>p.isPointInStroke(new DOMPoint(x,y)))
   if(paths.length!==3||!covered(-.55,.55)||!covered(6.2,-.8)||covered(3,2))return
   const svg=projectImage({...doc,parts:[device],wires:[]})
   if(svg.querySelectorAll('path[stroke-linecap="round"]').length===3)
     document.body.dataset.joints='ok'
 `)
 assert.ok(html.includes('<body data-joints="ok"'))
})

test('terminal at 698% stays small with a larger clickable area',options,t=>{
 const html=editor(t)(`
   $('recovery').close()
   const hit=sheet.querySelector('[data-pin]'),dot=hit.nextElementSibling
   cx=hit.cx.baseVal.value;cy=hit.cy.baseVal.value
   scale=6.98;view()
   const b=dot.getBoundingClientRect()
   if(b.width>5&&b.width<7&&hit.getBoundingClientRect().width>15&&
     document.elementFromPoint(b.left+b.width/2+6,b.top+b.height/2)===hit)
     document.body.dataset.small='ok'
 `)
 assert.ok(html.includes('<body data-small="ok"'))
})

test('route free wire, move segment, undo, create and tap three buses',options,t=>{
 const html=editor(t)(`
   window.onunhandledrejection=e=>document.body.dataset.err=String(e.reason)
   window.onerror=m=>document.body.dataset.err=m
   window.alert=m=>document.body.dataset.err=m
   $('recovery').close();$('blank').click()
   sheet.setPointerCapture=()=>{}
   const at=(x,y,target=sheet)=>{
     const pt=new DOMPoint(x,y).matrixTransform(sheet.getScreenCTM())
     return {button:0,target,clientX:pt.x,clientY:pt.y}
   }
   const click=(...args)=>{sheet.onpointerdown(at(...args));document.body.dataset.step=args.slice(0,2)+'/'+doc.wires.length}
   $('wireTool').click();click(100,100);click(300,100);click(300,200);click(500,200)
   $('finishWire').click()
   if(String(doc.wires[0][4].points)!=='300,100,300,200')return
   click(300,150,sheet.querySelector('[data-wire] path'))
   click(300,150,sheet.querySelector('[data-segment="2"]'))
   sheet.onpointermove(at(320,150));sheet.onpointerup()
   if(String(doc.wires[0][4].points)!=='320,100,320,200')return
   $('undo').click()
   if(doc.wires[0][4].points[0][0]!==300)return
   $('busTool').click();click(100,250);click(600,260)
   if(doc.wires.slice(1).map(w=>w[4].bus).join('')!=='ABC')return
   $('wireTool').click();click(400,330,sheet.querySelector('[data-wire="3"] path'));click(400,450);click(400,450)
   const saved=Model.validate(JSON.parse(snapshot()))
   if(saved.wires.length!==6||saved.parts.filter(p=>!p.free).length!==1)return
   const svg=projectImage(saved)
   if([...svg.querySelectorAll('text')].map(t=>t.textContent).join('')==='ABC'&&svg.querySelectorAll('path[stroke-width="5"]').length===4)
   {
     wire=doc.wires.length-1;render();$('removeBtn').click()
     if(doc.parts.length!==8||doc.wires.length!==4||doc.wires[3][4].bus!=='C'||doc.wires[3][4].points.length)return
     $('undo').click()
     if(doc.wires.length!==6)return
     $('redo').click()
     if(Model.validate(doc).wires.length===4)document.body.dataset.route='ok'
   }
 `)
 assert.ok(html.includes('data-route="ok"'),html.match(/<body[^>]*>/)[0])
})

test('existing automatic wire can be rerouted and returned to automatic mode',options,t=>{
 const html=editor(t)(`
   $('recovery').close()
   sheet.setPointerCapture=()=>{}
   const at=(x,y,target=sheet)=>{
     const p=new DOMPoint(x,y).matrixTransform(sheet.getScreenCTM())
     return {button:0,target,clientX:p.x,clientY:p.y}
   }
   sheet.onpointerdown(at(190,250,sheet.querySelector('[data-wire="0"] path')))
   sheet.onpointerdown(at(190,250,sheet.querySelector('[data-segment="1"]')))
   sheet.onpointermove(at(190,200));sheet.onpointerup()
   if(String(doc.wires[0][4].points)!=='150,200,230,200')return
   $('autoWire').click()
   if(doc.wires[0].length!==4)return
   const click=(x,y,pin)=>sheet.onpointerdown(at(x,y,pin?sheet.querySelector('[data-pin="'+pin+'"]'):sheet))
   click(70,250,'0,0');click(70,100);click(970,100);click(970,250,'5,1')
   const w=Model.validate(doc).wires.at(-1)
   if(String(w.slice(0,4))==='0,0,5,1'&&String(w[4].points)==='70,100,970,100')document.body.dataset.reroute='ok'
 `)
 assert.ok(html.includes('data-reroute="ok"'))
})

test('visible snap targets and rotation of a wired library device',options,t=>{
 const html=editor(t)(`
   $('recovery').close()
   doc=Model.validate({...empty(),parts:[
     {id:1,t:11,x:100,y:100,r:0,name:'K1',note:'',left:['A1'],right:[],anchors:[[0,20,-10]],size:50,hideBase:true,art:[['line',20,-10,20,10]]},
     {id:2,t:9,x:260,y:100,r:0,name:'X1',note:''}
   ]})
   cx=170;cy=100;scale=1;reset();view()
   const fire=(x,y,type='pointerdown')=>{
     const pt=new DOMPoint(x,y).matrixTransform(sheet.getScreenCTM())
     document.elementFromPoint(pt.x,pt.y).dispatchEvent(new PointerEvent(type,{bubbles:true,clientX:pt.x,clientY:pt.y}))
   }
   $('wireTool').click()
   fire(220,100);fire(119,95,'pointermove')
   if(!sheet.querySelector('#snapRing'))return
   fire(119,95)
   if(route||String(doc.wires[0].slice(0,4))!=='2,0,1,0')return
   groupIds.add(1);selected=1;render()
   $('rotate').click()
   if(part(1).r!==1||String(wirePoints(doc.wires[0]).at(-1))!=='105,110')return
   if(!projectImage(Model.validate(doc)).querySelector('[transform="rotate(90)"]'))return
   const dot=sheet.querySelector('[data-pin="1,0"]+.pinDot')
   if(dot.cx.baseVal.value!==105||dot.cy.baseVal.value!==110)return
   for(let i=0;i<3;i++)$('rotate').click()
   if(String(terminal(part(1),0))==='110,95')document.body.dataset.snapped='ok'
 `)
 assert.ok(html.includes('data-snapped="ok"'))
})

test('right click finishes at cursor, right drag pans, properties preserve automatic routes',options,t=>{
 const html=editor(t)(`
   $('recovery').close()
   sheet.setPointerCapture=()=>{}
   const at=(x,y,button=0,target=sheet)=>{
     const pt=new DOMPoint(x,y).matrixTransform(sheet.getScreenCTM())
     return {button,target,clientX:pt.x,clientY:pt.y,preventDefault(){}}
   }
   sheet.onpointerdown(at(190,250,0,sheet.querySelector('[data-wire="0"] path')))
   $('edit').click()
   $('conductor').value='Тест';$('sectionMm').value='1,5'
   $('wireProps').querySelector('form').requestSubmit()
   const w=doc.wires[0]
   if(w[4].points||w[4].section!==1.5||w[4].conductor!=='Тест')return
   $('wireTool').click()
   sheet.onpointerdown(at(100,100))
   const old=cx
   sheet.onpointerdown(at(150,100,2));sheet.onpointermove(at(200,100,2));sheet.onpointerup({button:2})
   if(!route||cx===old)return
   sheet.onpointerdown(at(300,150,2));sheet.onpointerup({button:2})
   const pts=wirePoints(Model.validate(doc).wires.at(-1))
   if(!route&&String(pts)==='100,100,300,100,300,150')document.body.dataset.right='ok'
 `)
 assert.ok(html.includes('data-right="ok"'))
})
test('left menu creates 1P 2P 3P and pumps with separate PE',options,t=>{
 const html=editor(t)(`
   $('recovery').close();$('blank').click()
   function place(t,index){
     document.querySelector('[data-symbol="'+t+'"]').click()
     $('variants').children[index].click()
     const pt=new DOMPoint(100+doc.parts.length*160,200).matrixTransform(sheet.getScreenCTM())
     sheet.onpointerdown({button:0,target:sheet,clientX:pt.x,clientY:pt.y})
   }
   place(0,0);place(0,1)
   $('edit').click()
   $('breakerType').value='Тип 2'
   $('applyArt').click()
   place(0,2);place(13,0);place(13,1)
   if(doc.parts[1].breakerType!=='Тип 2')return
   if(Model.validate(doc).parts.map(p=>Model.pins(p).join()).join('/')!=='0,1/0,1,3,4/0,1,2,3,4,5/0,1,3/0,1,2,3')return
   tabs[3].click()
   if(panel.textContent.includes('Тип 2')&&panel.textContent.includes('Насос 2 + PE'))document.body.dataset.poles='ok'
 `)
 assert.ok(html.includes('data-poles="ok"'))
})

test('breaker caption moves and rotates separately from body and pins',options,t=>{
 const html=editor(t)(`
   $('recovery').close()
   doc=Model.validate({...empty(),parts:[{id:1,t:12,name:'QF2',note:'3P',x:300,y:300,r:1}]})
   reset();sheet.setPointerCapture=()=>{}
   const at=(x,y,target=sheet)=>{
     const pt=new DOMPoint(x,y).matrixTransform(sheet.getScreenCTM())
     return {button:0,target,clientX:pt.x,clientY:pt.y}
   }
   const pin=String(terminal(part(1),0))
   sheet.onpointerdown(at(300,218,sheet.querySelector('[data-caption="name"]')))
   sheet.onpointermove(at(390,298));sheet.onpointerup()
   $('rotate').click()
   const pos=String(part(1).labels.name)
   if(pos!=='390,298,1'||String(terminal(part(1),0))!==pin||!$('removeBtn').disabled)return
   sheet.onpointerdown(at(300,300,sheet.querySelector('[data-part]')))
   sheet.onpointermove(at(350,350));sheet.onpointerup()
   $('rotate').click()
   if(part(1).r!==2||part(1).x!==350||String(part(1).labels.name)!==pos)return
   const svg=projectImage(Model.validate(JSON.parse(snapshot())))
   const text=[...svg.querySelectorAll('text')].find(el=>el.textContent==='QF2')
   if(text.getAttribute('transform')!=='translate(390 298) rotate(90)')return
   $('resetCaption').click()
   if(!part(1).labels)document.body.dataset.captions='ok'
 `)
 assert.ok(html.includes('data-captions="ok"'))
})

test('deleting a branch retains the corner, conductor properties and undo',options,t=>{
 const html=editor(t)(`
   $('recovery').close()
   const parts=[[100,100],[200,100],[200,300],[350,100]].map(([x,y],id)=>({id,x,y,t:10,name:'',note:'',r:0,...(id===1?{}:{free:true})}))
   const spec={points:[],section:1.5,conductor:'Тест'}
   doc=Model.validate({...empty(),parts,wires:[[0,0,1,0,spec],[1,0,2,0,spec],[1,0,3,0,{points:[]}]]})
   reset();wire=2;render();$('removeBtn').click()
   const w=Model.validate(doc).wires[0]
   if(doc.parts.length!==2||doc.wires.length!==1||w[4].section!==1.5||w[4].conductor!=='Тест'||String(w[4].points)!=='200,100')return
   $('undo').click()
   doc.wires.pop();selected=1;render();$('removeBtn').click()
   if(doc.wires.length===1&&!part(1))document.body.dataset.join='ok'
 `)
 assert.ok(html.includes('data-join="ok"'))
})

test('jumpers on a single device support manual routing, automatic routing and undo',options,t=>{
 const html=editor(t)(`
   $('recovery').close()
   doc=Model.validate({...empty(),parts:[{...structuredClone(kosMaster),id:1,x:300,y:300}]})
   reset()
   const click=(x,y,target=sheet)=>{
     const pt=new DOMPoint(x,y).matrixTransform(sheet.getScreenCTM())
     sheet.onpointerdown({button:0,target,clientX:pt.x,clientY:pt.y})
   }
   const pin=n=>click(...terminal(part(1),n),sheet.querySelector('[data-pin="1,'+n+'"]'))
   $('wireTool').click();pin(3);click(168,155);pin(4)
   if(route||doc.wires.length!==1||doc.wires[0][4].points.length!==2)return
   $('undo').click()
   if(doc.wires.length)return
   pin(4);pin(3);pin(3);pin(4)
   const saved=Model.validate(JSON.parse(snapshot()))
   if(saved.wires.length===1&&wirePoints(saved.wires[0]).length===4)document.body.dataset.jumper='ok'
 `)
 assert.ok(html.includes('data-jumper="ok"'))
})

test('wire color, vertical caption, DXF and hiding the caption',options,t=>{
 const html=editor(t)(`
   $('recovery').close()
   doc=Model.validate({...empty(),parts:[100,300].map((y,id)=>({id,x:100,y,r:0,t:10,free:true,name:'',note:''})),wires:[[0,0,1,0]]})
   reset();wire=0;render();$('edit').click()
   $('wireColor').value='#123456';$('conductor').value='Тест';$('sectionMm').value='1,5'
   $('wireProps').querySelector('form').requestSubmit()
   const saved=Model.validate(JSON.parse(snapshot()))
   const svg=projectImage(saved),label=svg.querySelector('.wireLabel')
   if(svg.querySelector('.wireLine').getAttribute('stroke')!=='#123456'||label.textContent!=='Тест · 1,5 мм²'||!label.getAttribute('transform').includes('rotate(-90)'))return
   const dxf=projectImage(saved,dxfDrawing)
   if(!dxf.includes('1193046')||!dxf.includes(label.textContent))return
   $('edit').click();$('showWireLabel').checked=false;$('defaultWireColor').click()
   $('wireProps').querySelector('form').requestSubmit()
   if(!sheet.querySelector('.wireLabel')&&!doc.wires[0][4].color&&doc.wires[0][4].section===1.5)document.body.dataset.color='ok'
 `)
 assert.ok(html.includes('data-color="ok"'))
})

test('automation symbols in sidebar, properties, pins, export and BOM',options,t=>{
 const html=editor(t)(`
   $('recovery').close();$('blank').click()
   for(let t=15;t<=19;t++){
     document.querySelector('[data-symbol="'+t+'"]').click()
     const pt=new DOMPoint(100+(t-15)*160,200).matrixTransform(sheet.getScreenCTM())
     sheet.onpointerdown({button:0,target:sheet,clientX:pt.x,clientY:pt.y})
     if(t!==16){
       $('edit').click();$('contactState').value='1';$('applyArt').click()
       if(!doc.parts.at(-1).closed)return
     }
   }
   if(doc.parts.map(p=>p.name).join()!=='SA1,YA1,SP1,K1,SL1')return
   if(sheet.querySelectorAll('[data-pin]').length!==10)return
   if(projectImage(Model.validate(doc)).querySelectorAll('path').length!==5)return
   tabs[3].click()
   if(panel.textContent.includes('Герконовый датчик уровня'))document.body.dataset.automation='ok'
 `)
 assert.ok(html.includes('data-automation="ok"'))
})

test('LED lamp placement, changing the rating, export and BOM',options,t=>{
 const html=editor(t)(`
   $('recovery').close();$('blank').click();$('ledTool').click()
   $('variants').querySelector('button').click()
   const pt=new DOMPoint(250,220).matrixTransform(sheet.getScreenCTM())
   sheet.onpointerdown({button:0,target:sheet,clientX:pt.x,clientY:pt.y})
   if(!sheet.textContent.includes('220 В AC')||sheet.querySelector('.ledLens').getAttribute('fill')!=='#ffce21')return
   $('edit').click()
   const [lens,volts,current]=$('ledSettings').querySelectorAll('select')
   lens.value='green';volts.value='24';current.value='DC'
   lens.dispatchEvent(new Event('change',{bubbles:true}))
   if(pad.querySelector('.ledLens').getAttribute('fill')!=='#39cf79')return
   $('applyArt').click()
   const saved=Model.validate(JSON.parse(snapshot()))
   const svg=projectImage(saved)
   if(!svg.textContent.includes('24 В DC')||svg.querySelector('.ledLens').getAttribute('fill')!=='#39cf79'||sheet.querySelectorAll('[data-pin]').length!==2)return
   tabs[3].click()
   if(panel.textContent.includes('Зелёная · 24 В DC'))document.body.dataset.lamp='ok'
 `)
 assert.ok(html.includes('data-lamp="ok"'))
})

test('small symbols scale wires across a junction without shrinking the hit target or bus',options,t=>{
 const html=editor(t)(`
   $('recovery').close()
   doc=Model.validate({...empty(),parts:[17,10,9,15,10,10].map((t,id)=>({t,id,name:'T'+id,note:'',x:100+id*110,y:200,r:0,size:id===0?50:100})),
     wires:[[0,1,1,0],[1,0,2,0],[1,0,3,0],[4,0,5,0,{bus:'A',points:[]}]]})
   scale=4.8;reset();view()
   const widths=root=>[...root.querySelectorAll('.wireLine')].map(el=>el.getAttribute('stroke-width')).join()
   if(widths(sheet)!=='1.4,1.4,1.4,5'||widths(projectImage(doc))!==widths(sheet))return
   if(sheet.querySelector('[data-wire] path[stroke="transparent"]').getAttribute('stroke-width')!=='14')return
   part(0).size=25;render()
   if(widths(sheet)==='0.7,0.7,0.7,5')document.body.dataset.weight='ok'
 `)
 assert.ok(html.includes('data-weight="ok"'))
})

test('ground symbols in sidebar have one rotating pin and export without BOM entries',options,t=>{
 const html=editor(t)(`
   $('recovery').close();$('blank').click();$('size').value='100%'
   for(const t of [21,22]){
     document.querySelector('[data-symbol="'+t+'"]').click()
     const pt=new DOMPoint(200+(t-21)*200,250).matrixTransform(sheet.getScreenCTM())
     sheet.onpointerdown({button:0,target:sheet,clientX:pt.x,clientY:pt.y})
   }
   if(sheet.querySelectorAll('[data-pin]').length!==2||String(terminal(part(1),0))!=='400,224')return
   $('rotate').click()
   if(String(terminal(part(1),0))!=='426,250')return
   const saved=Model.validate(JSON.parse(snapshot()))
   if(!Model.devices(saved).size&&projectImage(saved).querySelectorAll('path').length===2)document.body.dataset.ground='ok'
 `)
 assert.ok(html.includes('data-ground="ok"'))
})

test('two taps keep one main label, junctions and independent wire sections',options,t=>{
 const html=editor(t)(`
   $('recovery').close()
   doc=Model.validate({...empty(),parts:[100,600].map((x,id)=>({id,x,y:200,r:0,t:10,free:true,name:'',note:''})),wires:[[0,0,1,0,{section:0.75,color:'#005bd1'}]]})
   reset()
   for(const x of [200,300]){
     drawingMode='wire'
     route={from:{pos:[x,100]},points:[[x,100]]}
     finishWire({pos:[x,200]})
   }
   if(doc.wires.length!==5||sheet.querySelectorAll('.junction').length!==2||sheet.querySelectorAll('.wireLabel').length!==1)return
   const before=+sheet.querySelector('.wireLine').getAttribute('stroke-width')
   wire=0;render();$('edit').click();$('sectionMm').value='2,5';$('wireProps').querySelector('form').requestSubmit()
   const svg=projectImage(Model.validate(doc))
   if(doc.wires.filter(w=>w[4].section===2.5).length!==3||svg.querySelectorAll('.junction').length!==2)return
   if(+svg.querySelector('.wireLine').getAttribute('stroke-width')<=before||svg.querySelector('.wireLabel').textContent!=='2,5 мм²')return
   if(snappedTarget([250,200])?.index===undefined)return
   $('undo').click()
   if(doc.wires[0][4].section===.75)document.body.dataset.taps='ok'
 `)
 assert.ok(html.includes('data-taps="ok"'))
})
test('cabinet editor changes size, moves devices to a rail and back to door',options,t=>{
 const html=editor(t)(`
   $('homeNew').click()
   replaceDoc(${JSON.stringify(require('../examples/lamps.schemart.json'))})
   tabs[1].click()
   const samples=[{t:0},{t:12,poles:3},{t:11,note:'КосМастер'},{t:4},{t:9},{t:15},{t:7,mushroom:true}]
   if(samples.some(p=>!cabinetFace(p,50,80,'black').includes('url(#')))return
   if(document.querySelectorAll('[data-duct]').length!==2||$('board').querySelector('[data-device]'))return
   $('doorTab').click()
   $('markDoor').click()
   if(document.querySelectorAll('[data-hole]').length!==3||!$('drillList').textContent.includes('100'))return
   $('installed').firstChild.click()
   $('position').elements.hole.value=22.5
   $('position').elements.x.value=94
   $('position').requestSubmit()
   $('markDoor').click()
   if(!$('drillList').textContent.includes('109')||!$('drillList').textContent.includes('22.5'))return
   $('markDoor').click()
   const boardEl=$('board')
   boardEl.setPointerCapture=()=>{}
   const lamp=boardEl.querySelector('[data-device="2"]')
   lamp.dispatchEvent(new PointerEvent('pointerdown',{clientX:200,clientY:120,bubbles:true}))
   boardEl.dispatchEvent(new PointerEvent('pointermove',{clientX:216,clientY:120}))
   boardEl.dispatchEvent(new PointerEvent('pointerup',{clientX:216,clientY:120}))
   if(doc.layout.at(-1).y!==60||doc.layout.at(-1).x===94)return
   tabs[1].click()
   for(const b of document.querySelectorAll('#channels button'))b.click()
   $('osmos').click()
   $('caseForm').elements.width.value=460
   $('caseForm').requestSubmit()
   if(doc.enclosure.width!==460||doc.enclosure.rails.length!==3)return
   $('installed').firstChild.click()
   const a=$('position').elements
   a.target.value='0';a.target.onchange();a.x.value=12
   $('position').requestSubmit()
   if(doc.layout.at(-1).row!==0)return
   $('installed').firstChild.click()
   $('doorTab').click()
   $('installed').firstChild.click()
   const pt=new DOMPoint(600,180).matrixTransform($('board').getScreenCTM())
   $('board').dispatchEvent(new PointerEvent('pointerup',{clientX:pt.x,clientY:pt.y}))
   if(doc.layout.at(-1).surface==='door' && $('board').querySelectorAll('[data-device]').length===3)
     document.body.dataset.cabinet='passed'
 `)
 assert.ok(html.includes('data-cabinet="passed"'))
})

test('STEP preview, placement, and undo',options,t=>{
 const html=editor(t)(`
   $('homeNew').click()
   replaceDoc(${JSON.stringify(require('../examples/facade.schemart.json'))})
   tabs[2].click()
   if(!$('devicePreview').querySelector('img')||!$('stepDevice'))return
   tabs[1].click()
   if(!$('board').querySelector('image'))return
   const f={...doc.models[0].facade,size:[40,92,60]}
   setProjectFace('QF1',false,f)
   if(doc.layout[0].width!==40||doc.layout[0].height!==92)return
   $('undo').click()
   if(doc.layout[0].width===36)document.body.dataset.cad='passed'
 `)
 assert.ok(html.includes('data-cad="passed"'))
})

test('door emulator traces contacts and leaves the project unchanged',options,t=>{
 const html=editor(t)(`
   $('homeNew').click()
   replaceDoc(${JSON.stringify(require('../examples/simulator.schemart.json'))})
   const before=snapshot()
   $('simTab').click()
   if($('board').querySelectorAll('[data-device]').length!==2)return
   $('allLamps').click()
   if(!$('tray').lastChild.classList.contains('active'))return
   const lamp=$('board').querySelector('[data-device="1"]')
   if(lamp.style.filter||!lamp.querySelector('g').style.filter)return
   $('simMode').selectedIndex=1
   $('simA').value='0:0';$('simB').value='3:1';$('simMode').onchange()
   if($('tray').lastChild.classList.contains('active'))return
   $('board').querySelector('[data-device="0"]').dispatchEvent(new MouseEvent('click',{bubbles:true}))
   if(!$('simStatus').textContent.includes('HL1'))return
   $('simB').value='1:1';$('simB').onchange()
   if(!$('simStatus').textContent.includes('напрямую'))return
   $('simReset').click()
   $('doorTab').click()
   if(before===snapshot()&&!$('caseForm').offsetHeight)document.body.dataset.sim='passed'
 `)
 assert.ok(html.includes('data-sim="passed"'))
})
test('program tab saves an independent controller and runs wired logic',options,t=>{
 const html=editor(t)(`
   $('homeNew').click()
   tabs[2].click()
   $('editDevice').click()
   $('programTab').click()
   if(!$('programCode').offsetHeight||$('pad').offsetHeight)return
   $('programCode').value=''
   $('logicExample').click()
   $('logicInputs').firstChild.click()
   if(!$('logicOutputs').firstChild.classList.contains('active'))return
   if(Model.logic(kosMaster).outputs.get('DO1').common!==19)return
   $('commitEdit').click()
   if(!myDevices()[0]?.program||kosMaster.program!==Model.kosExample)return
   replaceDoc(${JSON.stringify(require('../examples/logic.schemart.json'))})
   $('simTab').click()
   $('simMode').selectedIndex=1
   $('simA').value='0:0';$('simB').value='3:1';$('simMode').onchange()
   if($('simStatus').textContent.includes('HL1'))return
   $('tray').firstChild.click()
   if(!$('simStatus').textContent.includes('HL1'))return
   $('plcLive').querySelectorAll('button')[1].click()
   if($('simStatus').textContent.includes('HL1')||!$('plcLive').textContent.includes('DO2=1'))return
   document.body.dataset.logic='passed'
 `)
 assert.ok(html.includes('data-logic="passed"'))
})
test('SFB template, test controls and timed output contacts',options,t=>{
 const html=editor(t)(`
   $('homeNew').click()
   tabs[2].click()
   $('deviceRows').querySelectorAll('button')[1].click()
   $('editDevice').click();$('programTab').click()
   if($('programCode').value!=='SFB(5, 3)')return
   $('cancelEdit').click()
   replaceDoc(${JSON.stringify(require('../examples/softstarter.schemart.json'))})
   $('simTab').click()
   const button=id=>$('sfbLive').querySelector('[data-action='+id+']')
   button('power').click();button('start').click()
   if(!$('sfbLive').textContent.includes('Разгон'))return
   button('fault').click()
   if(!$('sfbLive').textContent.includes('6–7 замкнуто'))return
   const states=new Map(),active=new Set(['SA1']),forced=new Map()
   const tick=ms=>traceCabinet(doc,active,'0:0','3:1',forced,[],states,ms).lit
   if(!tick(0).has('HL1')||!tick(5000).has('HL1')||states.get(4).phase!=='Работа')return
   active.clear()
   if(!tick(5000).has('HL1')||tick(8000).has('HL1'))return
   forced.set('fault:4',true)
   if(tick(9000).has('HL2')&&!tick(9000).has('HL1'))document.body.dataset.sfb='passed'
 `)
 assert.ok(html.includes('data-sfb="passed"'))
})
test('SFB detects missing phases through XT-M and powers only a wired alarm lamp',options,t=>{
 const html=editor(t)(`
   $('homeNew').click()
   replaceDoc(${JSON.stringify(require('../examples/softstarter.schemart.json'))})
   const check=d=>traceCabinet(d,new Set(['SA1']),'0:0','3:1').lit
   if(!check(doc).has('HL1')||check(doc).has('HL2'))return
   for(let i=0;i<3;i++){
     for(const [a,b] of [[6,4],[4,7],[7,8]]){
       const d=structuredClone(doc)
       d.wires=d.wires.filter(w=>!(w[0]===a&&w[2]===b&&w[1]===16+i))
       if(!check(d).has('HL2')||check(d).has('HL1'))return
       d.wires=d.wires.filter(w=>w[2]!==5)
       if(check(d).has('HL2'))return
     }
   }
   $('simTab').click()
   $('simMode').selectedIndex=1
   $('simA').value='0:0';$('simB').value='3:1';$('simMode').onchange()
   $('tray').firstChild.click()
   const v=$('sfbLive').querySelector('[data-action=breakV]')
   v.click()
   if(!$('simStatus').textContent.includes('HL2')||!$('sfbLive').textContent.includes('6–7 замкнуто'))return
   v.click()
   if($('simStatus').textContent.includes('HL1'))document.body.dataset.phases='passed'
 `)
 assert.ok(html.includes('data-phases="passed"'))
})
test('KOS01 editor time steps and wired starter follow sensor signals',options,t=>{
 const html=editor(t)(`
   $('homeNew').click()
   tabs[2].click();$('editDevice').click();$('programTab').click()
   $('kosStart').click()
   for(let i=0;i<6;i++)$('kosStep').click()
   if(!$('logicMessage').textContent.includes('Наполнение'))return
   $('logicInputs').children[2].click()
   if(!$('logicMessage').textContent.includes('Останов УПП'))return
   for(let i=0;i<3;i++)$('kosStep').click()
   if(!$('cycleRows').textContent.includes('бак полон')||!$('cycleRows').textContent.includes('Впуск и дренаж'))return
   $('cancelEdit').click()
   replaceDoc(${JSON.stringify(require('../examples/kos01.schemart.json'))})
   const states=new Map(),active=new Set(['SA1','SP1'])
   const tick=ms=>traceCabinet(doc,active,'0:0','3:1',new Map(),[],states,ms).lit
   if(!tick(0).has('HL4')||!tick(3000).has('HL1')||!tick(6000).has('HL6'))return
   active.add('SL1')
   if(!tick(7000).has('HL5')||tick(11000).has('HL5'))return
   active.delete('SL1');active.add('SP2')
   if(tick(12000).has('HL7'))document.body.dataset.kos='passed'
 `)
 assert.ok(html.includes('data-kos="passed"'))
})
test('wired cycle: starter coast-down and inlet close together',options,t=>{
 const html=editor(t)(`
   $('homeNew').click()
   replaceDoc(${JSON.stringify(require('../examples/cycle.schemart.json'))})
   const states=new Map(),active=new Set(['SA1','SD1','SP1'])
   const tick=ms=>traceCabinet(doc,active,'0:0','3:1',new Map(),[],states,ms).lit
   if(!tick(0).has('HL4')||!tick(4000).has('HL1')||!tick(7000).has('HL6'))return
   active.add('SL1')
   if(!tick(8000).has('HL3')||states.get(4).phase!=='Замедление')return
   if(tick(11000).size===0&&states.get(4).phase==='Останов')document.body.dataset.cycle='passed'
 `)
 assert.ok(html.includes('data-cycle="passed"'))
})

test('MV110 template places twelve terminals and DIN face, breakers follow pole count',options,t=>{
 const html=editor(t)(`
   $('homeNew').click();tabs[2].click()
   $('deviceSearch').value='МВ110';$('deviceSearch').oninput()
   if(!$('devicePreview').querySelector('img'))return
   $('placeDevice').click()
   const pt=new DOMPoint(210,210).matrixTransform(sheet.getScreenCTM())
   sheet.onpointerdown({button:0,clientX:pt.x,clientY:pt.y,target:sheet})
   const p=Model.validate(doc).parts.at(-1)
   if(p.anchors.length!==12||p.right[0]!=='7 · AI2-1'||p.right[5]!=='12 · AI1-3'||mountFace(p,doc).size[0]!==63||p.labels.name[0]!==p.x)return
   for(const poles of [1,2,3]){
     const svg=cabinetFace({t:poles===1?0:12,poles,breakerType:'C25'},18*poles,90,'black')
     if(!svg.includes('C25')||svg.split('<circle').length-1!==6*poles)return
   }
   document.body.dataset.mv='ok'
 `)
 assert.match(html,/data-mv="ok"/)
})

test('BP30 by article, six anchors, DIN footprint and BOM',options,t=>{
 const html=editor(t)(`
   $('homeNew').click();tabs[2].click()
   $('deviceSearch').value='70379';$('deviceSearch').oninput()
   if(!$('devicePreview').querySelector('img')||!$('devicePreview').textContent.includes('70379'))return
   $('placeDevice').click()
   const pt=new DOMPoint(210,210).matrixTransform(sheet.getScreenCTM())
   sheet.onpointerdown({button:0,clientX:pt.x,clientY:pt.y,target:sheet})
   const p=Model.validate(doc).parts.at(-1)
   if(p.name!=='G1'||p.anchors.length!==6||Model.pins(p).join()!=='0,1,2,3,16,17'||mountFace(p,doc).size.join()!=='54,90,58')return
   if(isBp30({...p,note:p.note+'С'}))return
   doc.layout.push({name:p.name,row:0,x:0,width:54,height:90})
   Model.validate(doc);tabs[1].click()
   if(!$('board').querySelector('image[width="54"][height="90"]'))return
   tabs[3].click()
   if(panel.textContent.includes('70379'))document.body.dataset.psu='ok'
 `)
 assert.match(html,/data-psu="ok"/)
})

test('cabinet moves library starter off DIN, shortens rails, detaches and undoes',options,t=>{
 const html=editor(t)(`
   $('homeNew').click()
   const part={...oniStarter,name:'A3',id:1,note:'УПП ONI SFB'}
   localStorage.setItem(deviceKey,JSON.stringify([{...part,facade:{...kosFace,size:[105.4,200,105]}}]))
   const enclosure={width:400,height:500,depth:220,pw:360,ph:440,rails:[70,220,370].map(y=>({x:10,y,length:340}))}
   replaceDoc({...empty(),enclosure,parts:[part],layout:[{name:'A3',row:2,x:260,width:40,height:90}]})
   window.confirm=()=>true
   tabs[1].click()
   if(!$('board').querySelector('image')||$('available').children.length)return
   $('installed').firstChild.click()
   if($('position').elements.target.value!=='panel'||+$('position').elements.w.value!==106)return
   $('panelRight').click()
   if(doc.layout[0].surface!=='panel'||doc.enclosure.rails[1].length!==229||!doc.parts[0].facade)return
   $('undo').click()
   if(doc.layout[0].row!==2||doc.enclosure.rails[1].length!==340)return
   $('rows').children[2].querySelector('[name=len]').value=190
   window.confirm=()=>false
   $('caseForm').requestSubmit()
   if(!doc.layout.length)return
   window.confirm=()=>true
   $('caseForm').requestSubmit()
   if(doc.layout.length||$('installed').children.length||!$('available').firstChild)return
   $('available').firstChild.click();$('panelRight').click()
   $('installed').firstChild.click();$('detach').click()
   if($('available').children.length===1&&!doc.layout.length)document.body.dataset.starter='ok'
 `)
 assert.ok(html.includes('data-starter="ok"'))
})

test('lettering uses actual bounds and quick edit for adjacent terminal signs',options,t=>{
 const html=editor(t)(`
   $('homeNew').click()
   replaceDoc({...empty(),parts:['+','-','', 'Длинный текст'].map((name,id)=>({
     id,name,t:14,x:200+id*26,y:200,note:id===2?'−':'',r:id===2?1:0,size:50
   }))})
   const rect=i=>$('drawing').querySelector('[data-part="'+i+'"] rect')
   if(rect(0).width.baseVal.value>24||rect(1).width.baseVal.value>24||
      rect(2).height.baseVal.value>20||rect(3).width.baseVal.value<70)return
   sheet.ondblclick({target:rect(1)})
   const form=$('lettering').firstChild
   form.elements.first.value='−';form.elements.second.value='24 В';form.requestSubmit()
   if(doc.parts[1].name!=='−'||rect(1).height.baseVal.value<30)return
   $('undo').click()
   if(doc.parts[1].name!=='-'||doc.parts[1].note)return
   render(true)
   if(!$('drawing').querySelector('rect'))document.body.dataset.shorttext='ok'
 `)
 assert.ok(html.includes('data-shorttext="ok"'))
})

test('offset library shapes use visible geometry for click, rotation and marquee',options,t=>{
 const html=editor(t)(`
   $('homeNew').click()
   const p={id:1,t:11,x:300,y:200,r:0,name:'R1',note:'Резистор',blue:true,hideBase:true,
     left:['1'],right:['2'],anchors:[[0,-89,-6],[16,-56,-6]],
     art:[['rect',-84,-10,-61,-2],['line',-89,-6,-84,-6],['line',-61,-6,-56,-6]]}
   replaceDoc({...empty(),parts:[p]})
   const box=()=>$('drawing').querySelector('[data-part="1"]').getBBox()
   if(box().width>38||box().x+box().width>-50)return
   const at=(x,y)=>{const a=new DOMPoint(x,y).matrixTransform(sheet.getScreenCTM());return {button:0,clientX:a.x,clientY:a.y,target:sheet}}
   sheet.setPointerCapture=()=>{}
   sheet.onpointerdown(at(205,183));sheet.onpointermove(at(249,205));sheet.onpointerup(at(249,205))
   if(selected!==1)return
   $('rotate').click()
   if(box().height>38||box().width>13||box().y+box().height>-50)return
   render(true)
   if(box().height===33)document.body.dataset.offset='ok'
 `)
 assert.ok(html.includes('data-offset="ok"'))
})

test('cursor preview tracks offset symbol and pin locations, zoom, escape and placement',options,t=>{
 const html=editor(t)(`
   $('homeNew').click()
   const at=(x,y)=>{const a=new DOMPoint(x,y).matrixTransform(sheet.getScreenCTM());return {button:0,clientX:a.x,clientY:a.y,target:sheet}}
   const saved=snapshot()
   placeDevice({...mv110,art:[['rect',-100,-50,-60,-30]],anchors:[[0,-100,-40],[16,-60,-40]],left:['1'],right:['2']})
   sheet.onpointermove(at(300,200))
   const preview=()=> $('placementPreview')
   if(!preview()||snapshot()!==saved||preview().querySelectorAll('circle').length!==2)return
   zoomBy(1.15,at(300,200))
   sheet.onpointermove(at(320,220))
   const b=preview().firstChild.getBoundingClientRect()
   sheet.onpointerdown(at(320,220))
   const r=$('drawing').querySelector('[data-part] rect:nth-of-type(2)').getBoundingClientRect()
   if(preview()||Math.abs(b.left-r.left)>.1||Math.abs(b.top-r.top)>.1)return
   const old=snapshot()
   placeDevice(kosMaster);sheet.onpointermove(at(300,250))
   if(!preview())return
   document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))
   if(!preview()&&snapshot()===old)document.body.dataset.cursor='ok'
 `)
 assert.ok(html.includes('data-cursor="ok"'))
})

test('shared devices open offline without changing the personal library',options,t=>{
 const html=editor(t)(`
   $('homeNew').click();tabs[2].click();$('sources').lastChild.click()
   const rows=$('deviceRows').querySelectorAll('button')
   if(rows.length!==4||myDevices().length)return
   for(const p of sharedDevices)Model.validate({...empty(),parts:[p]})
   rows[2].click()
   if($('devicePreview').querySelector('img')&&rows[3].textContent.includes('Резистор'))document.body.dataset.shared='ok'
 `)
 assert.ok(html.includes('data-shared="ok"'))
})

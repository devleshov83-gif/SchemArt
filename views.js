const panel=$('panel')
const tabs=[...document.querySelectorAll('#tabs button:not(#drafts,#doorTab,#simTab)'),$('doorTab'),$('simTab')]
tabs.forEach((b,i)=>b.onclick=()=>{tab=i;pick=null;reset()})
function renderPanel(){
 $('undo').parentElement.hidden=tab===5
 $('settings').hidden=!!tab
 tabs.forEach((b,i)=>b.classList.toggle('active',i===tab))
 document.querySelector('main').hidden=!!tab
 panel.hidden=!tab
 document.querySelector('footer').hidden=!!tab
 for(const id of ['wireTool','busTool','selectBtn','edit','rotate','removeBtn','zoom','fit','plus'])$(id).hidden=!!tab
 if(!tab){panel.replaceChildren();return}
 panel.innerHTML='<article></article>'
 const area=panel.firstChild
 ;[null,cabinet,catalog,bom,cabinet,cabinet][tab](area)
}
function commitBatch(commands){
 try{
   const next=Model.apply(doc,{version:1,commands})
   record();doc=next;pick=null;reset()
 }catch(e){alert(e.message)}
}
// Front views are scaled illustrations. Mounting dimensions come from layout.
function cabinetFace(part,w,h,edge){
 const t=part.t
 if([6,7,8,15,20].includes(t)){
   const r=Math.min(w,h)/2
   const color=part.led?ledColors[part.led.color][1]:part.mushroom?'#dc3436':t===6?'#17966b':t===7?'#bf4343':'#dee6ed'
   return `<g transform="translate(${w/2} ${h/2}) scale(${r/50})">
    <circle r="48" stroke="${edge}" stroke-width="4" fill="${part.mushroom?'#ffcd32':'url(#metal)'}"/>
    <circle r="39" stroke="#283746" stroke-width="4" fill="${color}"/>
    <circle r="36" fill="url(#gloss)"/>
    ${t===15?'<g transform="rotate(32)"><rect x="-12" y="-44" width="24" height="88" rx="6" fill="#213749"/><path d="M0 -37V-14" stroke="white" stroke-width="5"/></g>':''}</g>`
 }
 const poles=t===12?part.poles||3:1
 const screw=(x,y)=>`<g transform="translate(${x} ${y})"><circle r="5" fill="#455362"/><circle r="3.7" fill="#b9c4ca"/><path d="M-2 2L2 -2" stroke="#455362" stroke-width="1.5"/></g>`
 const row=(n,y)=>Array.from({length:n},(_,i)=>screw((i+.5)*100/n,y)).join('')
 let detail=''
 if(t===0||t===12){
   const pitch=w/poles,unit=Math.min(pitch,h/5)
   const mark=part.breakerType||part.model||part.note||''
   const rating=mark.match(/[BCDВСД]\s*\d+(?:[.,]\d+)?/i)?.[0]||mark
   const terminals=Array.from({length:poles},(_,i)=>{
     const x=pitch*(i+.5)
     return `<g transform="translate(${x} 0)">
       <rect x="${-pitch/2+.18}" y=".3" width="${pitch-.36}" height="${h-.6}" rx=".8" fill="url(#metal)" stroke="#8895a0" stroke-width=".32"/>
       ${[h*.1,h*.9].map(y=>`<g transform="translate(0 ${y}) scale(${unit/20})">
       <circle r="5.7" fill="#273644"/>${screw(0,0)}<path d="M-2 -2L2 2" stroke="#455362" stroke-width="1.3"/></g>`).join('')}
       <rect x="${-pitch*.45}" y="${h*.2}" width="${pitch*.9}" height="${h*.6}" rx=".7" fill="#fafafa" stroke="#adb7bd" stroke-width=".35"/>
       <rect x="${-pitch*.42}" y="${h*.22}" width="${pitch*.84}" height="${h*.035}" fill="#f3b325"/>
       <rect x="${-pitch*.3}" y="${h*.425}" width="${pitch*.6}" height="${h*.28}" rx="1" fill="#24323d"/>
       <rect x="${-pitch*.12}" y="${h*.36}" width="${pitch*.24}" height="${h*.036}" fill="#52616d"/>

       </g>`
   }).join('')
   const font=Math.min(unit*.25,w*1.35/Math.max(1,rating.length))
   return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
     ${terminals}
     <rect x="${w*.08}" y="${h*.265}" width="${w*.84}" height="${h*.085}" fill="#fafafa"/><text x="${w/2}" y="${h*.33}" text-anchor="middle" fill="#152b3c" font-weight="bold" font-size="${font}">${escapeText(rating)}</text>
     <rect x="${pitch*.12}" y="${h*.51}" width="${w-pitch*.24}" height="${h*.135}" rx="1" fill="#263441" stroke="#12212f" stroke-width=".45"/>
     ${[.53,.55,.57].map(y=>`<path d="M${pitch*.18} ${h*y}H${w-pitch*.18}" stroke="#697884" stroke-width=".65"/>`).join('')}
     <rect x=".3" y=".3" width="${w-.6}" height="${h-.6}" rx=".9" fill="none" stroke="${edge}" stroke-width=".6"/></svg>`
 }else if(t===11&&/космастер|кос-мастер|controller|плк/i.test([part.note,part.model,part.name].join(' '))){
   detail=`<path d="M0 8H100M0 92H100" stroke="#387762" stroke-width="15"/>${row(8,8)}${row(8,92)}
    <rect x="6" y="49" width="53" height="28" rx="3" fill="#293d44"/><rect x="10" y="53" width="45" height="20" fill="#a2b560"/>
    <path d="M14 60H45M14 65H32" stroke="#596f3f" stroke-width="2"/>
    ${[68,79,90].map(x=>`<circle cx="${x}" cy="68" r="4" fill="#344b55"/><circle cx="${x}" cy="54" r="2" fill="#20ae73"/>`).join('')}`
 }else if(t===9){
   detail=`${screw(50,15)}${screw(50,85)}<path d="M0 28H100M0 63H100" stroke="#74858e" stroke-width="4"/>`
 }else if([2,3,4].includes(t)){
   detail=`${row(2,10)}${row(2,90)}<rect x="10" y="21" width="80" height="58" rx="4" fill="#a6c5dc" stroke="#415669"/>
    <rect x="22" y="53" width="56" height="17" fill="#976346"/><circle cx="70" cy="28" r="4" fill="#39a26e"/>`
 }else{
   detail=`${row(3,10)}${row(3,90)}<rect x="9" y="52" width="82" height="24" rx="3" fill="#435b6c"/>
    <path d="M17 59H83M17 65H83M17 71H83" stroke="#8297a4" stroke-width="2"/>`
 }
 return `<svg width="${w}" height="${h}" viewBox="0 0 100 100" preserveAspectRatio="none">
 <rect x="1" y="1" width="98" height="98" rx="3" stroke="${edge}" stroke-width="2" fill="url(#metal)"/>${detail}</svg>`
}
// The emulator accepts three distinct source phases and three separate paths
// to one motor. Phase order and actual voltages are outside this model.
function starterFaults(project,drive,trace,pin,forced){
 const errors=[],sources=new Map(),motors=[]
 const names=['A','B','C']
 function mark(key,name){
   const index=names.indexOf(name)
   if(index>=0)sources.set(key,index)
   else if(/^L[123]$/.test(name))sources.set(key,+name[1]-1)
 }
 for(const [a,i,,,info] of project.wires)if(info?.bus)mark(pin(a,i),info.bus)
 for(const p of project.parts){
   if(p.t===13&&p.poles!==2)motors.push(p)
   if(p.t===9||p.t===10)mark(pin(p.id,0),p.name.toUpperCase())
   if(p.t===11&&p.id!==drive.id&&!p.left.length){
     p.right.forEach((s,i)=>mark(pin(p.id,16+i),s.trim().toUpperCase()))
   }
 }
 const nets={}
 for(const label of 'RSTUVW'){
   const n=Model.pins(drive).find(i=>(i<16?drive.left[i]:drive.right[i-16]).toUpperCase()===label)
   nets[label]=n===undefined||forced.get('break'+label+':'+drive.id)?new Set():trace(pin(drive.id,n))
 }
 const used=new Set()
 for(const label of 'RST'){
   const phases=new Set()
   for(const node of nets[label])if(sources.has(node))phases.add(sources.get(node))
   if(!phases.size)errors.push('Нет фазы на '+label)
   else for(const phase of phases){
     if(phases.size>1||used.has(phase)){errors.push('Фазы не разделены · '+label);break}
     used.add(phase)
   }
 }
 const motorIds=new Set(),ends=new Set()
 for(const label of 'UVW'){
   const found=[]
   for(const motor of motors)for(let i=0;i<3;i++){
     const end=pin(motor.id,i)
     if(nets[label].has(end))found.push([motor.id,end])
   }
   if(!found.length)errors.push('Обрыв до двигателя · '+label)
   else if(found.length!==1||ends.has(found[0][1]))errors.push('Проверьте вывод двигателя · '+label)
   else {motorIds.add(found[0][0]);ends.add(found[0][1])}
 }
 if(motorIds.size>1)errors.push('Выходы ведут к разным двигателям')
 return errors
}
// Two reference nets, ideal contacts and parallel loads. No analog or PLC model.
function traceCabinet(project,active,source,back,forced=new Map(),reports=[],starters=new Map(),now=performance.now()){
 const graph=new Map()
 const pin=(id,n)=>id+':'+n
 function link(a,b){
   if(!graph.has(a))graph.set(a,[])
   if(!graph.has(b))graph.set(b,[])
   graph.get(a).push(b);graph.get(b).push(a)
 }
 for(const [a,i,b,j] of project.wires)link(pin(a,i),pin(b,j))
 // Pass through the paired terminals of the motor terminal strip.
 for(const p of project.parts)if(p.t===11&&/^XT/i.test(p.name)){
   p.left.forEach((label,i)=>{
     if(!/^(U|V|W|L[123]|A|B|C)$/i.test(label))return
     const j=p.right.indexOf(label)
     if(j>=0&&p.right.lastIndexOf(label)===j&&p.left.indexOf(label)===p.left.lastIndexOf(label))
       link(pin(p.id,i),pin(p.id,16+j))
   })
 }
 for(const p of project.parts){
   const on=active.has(p.name)
   if(p.t===12&&on){
     for(let i=0;i<(p.poles||3);i++)link(pin(p.id,i),pin(p.id,i+3))
   }
   if([1,9].includes(p.t)||([0,2,6,15,17,18,19].includes(p.t)&&on)||([3,7].includes(p.t)&&!on))
     link(pin(p.id,0),pin(p.id,1))
 }
 function trace(first){
   const seen=new Set([first])
   for(const node of seen)for(const next of graph.get(node)||[])seen.add(next)
   return seen
 }
 // Sample inputs before closing any programmed output contacts.
 for(const p of project.parts){
   if(!p.program||Model.starter(p))continue
   const logic=Model.logic(p),values={}
   const supply=Model.pins(p).find(n=>(n<16?p.left[n]:p.right[n-16]).toUpperCase()==='24V')
   for(const [name,{n,common}] of logic.inputs){
     const net=trace(pin(p.id,n))
     values[name]=forced.get(pin(p.id,n))??((common!==undefined&&net.has(pin(p.id,common)))||
       (supply!==undefined&&net.has(pin(p.id,supply))))
   }
   if(logic.kos){
     const key='kos:'+p.id
     const power=!!(source&&back&&!trace(source).has(back)&&trace(source).has(pin(p.id,logic.kos.L))&&trace(back).has(pin(p.id,logic.kos.N)))
     const state=Model.advanceKos(logic.kos,starters.get(key),values,power,now)
     starters.set(key,state)
     reports.push({p,logic,values,result:state.result,state})
   }else reports.push({p,logic,values,result:logic.run(values)})
 }
 for(const {p,logic,result} of reports)for(const [name,{n,common}] of logic.outputs){
   if(result[name]&&common!==undefined)link(pin(p.id,n),pin(p.id,common))
 }
 // Read the command after PLC output contacts have been applied.
 const supplyNet=source&&trace(source),returnNet=back&&trace(back)
 const pending=[]
 for(const p of project.parts){
   const config=Model.starter(p)
   if(!config)continue
   const at=k=>pin(p.id,config.terminals[k])
   const power=!!(supplyNet&&returnNet&&!supplyNet.has(back)&&supplyNet.has(at(1))&&returnNet.has(at(2)))
   const start=trace(at(1)).has(at(3))
   const errors=power?starterFaults(project,p,trace,pin,forced):[]
   const state=Model.advanceStarter(config,starters.get(p.id),power,start,errors.length>0||forced.get('fault:'+p.id)===true,now)
   state.errors=errors
   starters.set(p.id,state)
   if(state.run)pending.push([at(4),at(5)])
   if(state.alarm)pending.push([at(6),at(7)])
 }
 for(const pair of pending)link(...pair)
 const lit=new Set()
 if(!source||!back)return {lit,message:'Выберите два вывода источника'}
 const a=trace(source),b=trace(back)
 if(a.has(back))return {lit,message:'Выбранные выводы соединены напрямую'}
 for(const p of project.parts){
   if(![4,5,8,16,20].includes(p.t))continue
   const x=pin(p.id,0),y=pin(p.id,1)
   if((a.has(x)&&b.has(y))||(b.has(x)&&a.has(y)))lit.add(p.name)
 }
 return {lit,message:lit.size?'Активны · '+[...lit].join(', '):'Активных нагрузок нет'}
}
function cabinetSimulator(board,draw){
 const tray=$('tray'), control=$('mount')
 $('cabSearch').hidden=true
 tray.previousElementSibling.previousElementSibling.textContent='Отладка'
 control.innerHTML=`<label>Режим<select id="simMode"><option>Ручная проверка</option><option>По схеме</option></select></label>
 <div id="simNets" hidden><label>Источник<select id="simA"></select></label><label>Возврат<select id="simB"></select></label></div>
 <button id="allLamps">Все лампы</button><button id="simReset">Сбросить</button>
 <p id="simStatus" aria-live="polite"></p><div id="sfbLive"></div><div id="plcLive"></div>`
 tray.before(control)
 const controls=new Map(),initial=new Set(),lamps=new Set()
 for(const p of doc.parts){
   if([0,2,3,6,7,12,15,17,18,19].includes(p.t))controls.set(p.name,p)
   if([8,20].includes(p.t))lamps.add(p.name)
   if(p.closed)initial.add(p.name)
 }
 const options=document.createDocumentFragment()
 options.append(new Option('Выберите вывод',''))
 for(const p of doc.parts){
   if(!p.name||p.t===14||Model.isGround(p.t))continue
   for(const n of Model.pins(p)){
     const label=p.t===11?((n<16?p.left[n]:p.right[n-16])||String(n+1))+' ['+(n+1)+']':n+1
     options.append(new Option(p.name+' · '+label,p.id+':'+n))
   }
 }
 $('simA').append(options.cloneNode(true));$('simB').append(options)
 const forced=new Map(),starters=new Map(),drives=doc.parts.filter(p=>Model.starter(p))
 let timer
 let active=new Set(initial),manual=new Set()
 function change(name){
   const state=controls.has(name)?active:manual
   if(state===manual&&(!lamps.has(name)||$('simMode').selectedIndex))return
   if(!state.delete(name))state.add(name)
   update()
 }
 const buttons=new Map()
 for(const name of [...controls.keys(),...lamps]){
   const b=document.createElement('button')
   tray.append(b);buttons.set(name,b);b.onclick=()=>change(name)
 }
 function update(){
   clearTimeout(timer)
   const wired=$('simMode').selectedIndex===1
   $('simNets').hidden=!wired;$('allLamps').hidden=wired
   const reports=[]
   const {lit,message}=wired?traceCabinet(doc,active,$('simA').value,$('simB').value,forced,reports,starters):
     {lit:manual,message:'Щелчок меняет состояние до следующего щелчка.'}
   $('simStatus').textContent=message
   const sfbPanel=$('sfbLive')
   if(sfbPanel.dataset.mode!==String(wired)){sfbPanel.replaceChildren();sfbPanel.dataset.mode=String(wired)}
   let ticking=false
   for(const p of drives){
     const config=Model.starter(p),key='fault:'+p.id
     const fault=forced.get(key)===true
     if(!wired)starters.set(p.id,Model.advanceStarter(config,starters.get(p.id),
       forced.has('power:'+p.id),forced.has('start:'+p.id),fault,performance.now()))
     const state=starters.get(p.id)
     const block=sfbPanel.querySelector('#drive'+p.id)||document.createElement('div')
     block.id='drive'+p.id
     if(!block.firstChild)block.innerHTML='<h3></h3><strong></strong><progress max="1" style="width:100%"></progress><small></small><p class="phaseStatus"></p>'
     block.querySelector('h3').textContent=p.name+' · УПП'
     block.querySelector('strong').textContent=state.phase+' · цикл '+Math.round(state.level*100)+' %'
     block.querySelector('progress').value=state.level
     block.querySelector('small').textContent='4–5 '+(state.run?'замкнуто':'разомкнуто')+' · 6–7 '+(state.alarm?'замкнуто':'разомкнуто')
     const diagnostic=block.querySelector('.phaseStatus')
     diagnostic.textContent=state.errors?.join(' · ')||''
     diagnostic.style.color='#9e341c'
     const buttons=block.querySelector('div')||document.createElement('div')
     const actions=wired?[...('RSTUVW')].map(n=>['break'+n,'Обрыв '+n]):[['power','Питание'],['start','Пуск']]
     actions.push(['fault','Авария'])
     for(const [id,label] of actions){
       const b=buttons.querySelector('[data-action='+id+']')||document.createElement('button'),k=id+':'+p.id
       b.dataset.action=id
       b.textContent=label;b.classList.toggle('active',forced.has(k))
       if(id==='start'&&forced.has(k))b.textContent='Стоп'
       if(id==='fault'&&fault)b.textContent='Снять аварию'
       b.onclick=()=>{if(!forced.delete(k))forced.set(k,true);update()}
       if(!b.isConnected)buttons.append(b)
     }
     if(!block.isConnected){block.append(buttons);sfbPanel.append(block)}
     if(state.phase==='Разгон'||state.phase==='Замедление')ticking=true
   }
   if(ticking||reports.some(r=>r.state?.ticking))timer=setTimeout(()=>{if(board.isConnected)update()},200)
   const live=$('plcLive')
   if(!wired)live.replaceChildren()
   for(const {p,logic,values,result,state} of reports){
     const block=live.querySelector('#controller'+p.id)||document.createElement('div')
     block.id='controller'+p.id
     const h=block.querySelector('h3')||document.createElement('h3')
     h.textContent=p.name+' · '+p.note+(state?' · '+state.phase:'')
     if(!h.isConnected)block.append(h)
     for(const [name,{n}] of logic.inputs){
       const key=p.id+':'+n,b=block.querySelector('[data-pin="'+n+'"]')||document.createElement('button')
       b.dataset.pin=n
       b.textContent=(logic.kos?.cycle&&Model.cycleLabels[name]?Model.cycleLabels[name]+' · ':'')+name+' '+Number(values[name])+(forced.has(key)?' (руч.)':'')
       b.title='Авто → 1 → 0 → Авто'
       b.classList.toggle('active',values[name])
       b.onclick=()=>{
         if(forced.get(key)===false)forced.delete(key)
         else forced.set(key,!forced.has(key))
         update()
       }
       if(!b.isConnected)block.append(b)
     }
     const out=block.querySelector('p')||document.createElement('p')
     out.textContent=Object.entries(result).map(([name,value])=>name+'='+Number(value)).join(' · ')
     if(!out.isConnected)block.append(out)
     if(!block.isConnected)live.append(block)
   }
   draw()
   for(const [name,b] of buttons){
     const isLamp=lamps.has(name),p=controls.get(name),on=(isLamp?lit:active).has(name)
     const label=[6,7].includes(p?.t)?(on?'нажата':'отпущена'):(on?'вкл':'выкл')
     const note=(p||doc.parts.find(v=>v.name===name))?.note
     b.textContent=name+(note?' · '+note:'')+' · '+label
     b.disabled=wired&&isLamp
     b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))
   }
   for(const el of board.querySelectorAll('[data-device]')){
     const name=doc.layout[+el.dataset.device].name
     const lens=el.querySelector('image,g')||el
     if(lamps.has(name))lens.style.filter=lit.has(name)?'brightness(1.3) drop-shadow(0 0 5px #ffe699)':'brightness(.55)'
     else {
       if(active.has(name))lens.style.filter='drop-shadow(0 0 4px #009c80)'
       if(controls.get(name)?.t===15&&!active.has(name))el.querySelector('g[transform="rotate(32)"]')?.setAttribute('transform','rotate(-32)')
     }
   }
 }
 board.onclick=e=>{
   const el=e.target.closest('[data-device]')
   if(el)change(doc.layout[+el.dataset.device].name)
 }
 for(const id of ['simMode','simA','simB'])$(id).onchange=update
 $('allLamps').onclick=()=>{manual=manual.size===lamps.size?new Set():new Set(lamps);update()}
 $('simMode').onchange=()=>{starters.clear();forced.clear();update()}
 $('simReset').onclick=()=>{starters.clear();forced.clear();active=new Set(initial);manual.clear();update()}
 update()
}
function panelStarter(p){
 return p.t===11&&(/УПП|\bSFB\b/i.test([p.note,p.model,p.program].join(' ')))
}
// Найдём только однозначное совпадение. Фасады проекта имеют приоритет.
function libraryFace(p,library){
 if(p.t!==11)return
 const norm=s=>s?.trim().toUpperCase().replace(/\s+/g,' ')
 const exact=library.filter(v=>[norm(p.note),norm(p.model)].includes(norm(v.note)))
 if(exact.length===1)return exact[0].facade
 const code=s=>s.match(/\bSFB-[A-Z0-9-]+/i)?.[0].toUpperCase()
 const model=code([p.note,p.model].join(' '))
 const matches=model?library.filter(v=>code(v.note)===model):[]
 if(matches.length===1)return matches[0].facade
}
// Меняем длину только тех реек, которые заходят под корпус справа.
// Не смещаем прочее оборудование и не меняем исходный документ до подтверждения.
function rightPanelPlan(project,pos){
 const next=structuredClone(project)
 const c=next.enclosure=Model.enclosure(next)
 const items=Model.devices(next)
 const x=c.pw-pos.width-10
 const limit=c.ph-pos.height
 if(x<0||limit<0)throw Error('На панели недостаточно места справа. Проверьте габариты.')
 next.layout=next.layout.filter(v=>v.name!==pos.name)
 const blockers=[...(c.ducts||[]),...next.layout.map(v=>Model.footprint(items.get(v.name),v,c)).filter(b=>b.surface==='panel')]
 const ends=c.rails.map((r,i)=>Math.max(1,...next.layout.filter(v=>!v.surface&&v.row===i).map(v=>v.x+(v.width??items.get(v.name).width))))
 const center=Math.round(limit/2)
 for(let offset=0;offset<=center;offset++){
   for(const y of [center-offset,center+offset]){
     if(y<0||y>limit)continue
     if(blockers.some(b=>b.x<x+pos.width&&b.x+b.width>x&&b.y<y+pos.height&&b.y+b.height>y))continue
     const cuts=[]
     for(const [i,r] of c.rails.entries()){
       if(r.y+17.5<=y||r.y-17.5>=y+pos.height||r.x>=x+pos.width||r.x+r.length<=x)continue
       cuts.push({i,length:x-5-r.x})
     }
     if(cuts.some(k=>k.length<ends[k.i]))continue
     for(const k of cuts)c.rails[k.i].length=k.length
     next.layout.push({...pos,surface:'panel',x,y})
     return {next:Model.validate(next),cuts}
   }
 }
 throw Error('Справа нет свободного места. Переместите мешающие устройства или кабель-каналы.')
}
function cabinet(area){
 const doorView=tab===4||tab===5,simulation=tab===5
 const c=Model.enclosure(doc), items=Model.devices(doc)
 const placed=new Map(doc.layout.map(p=>[p.name,p]))
 const library=myDevices().filter(v=>v.facade)
 const faces=new Map()
 for(const p of doc.parts){
   if(p.t===11&&!p.facade&&!doc.models.find(m=>m.id===p.model)?.facade){
     const face=libraryFace(p,library)
     if(face)faces.set(p.name,face)
   }
 }
 const cabinetImage=p=>faces.get(p.name)||mountFace(p,doc)
 if(!items.has(pick))pick=null
 const input=(key,title,value,min=1)=>`<label>${title}<input type="number" name="${key}" required min="${min}" max="5000" value="${value}"></label>`
 area.className='cab'
 area.innerHTML=`<h2>Шкаф · ${c.width} × ${c.height} × ${c.depth} мм</h2>
 <form id="caseForm">
 ${input('width','Ширина',c.width)}${input('height','Высота',c.height)}${input('depth','Глубина',c.depth)}
 ${input('pw','Ширина панели',c.pw)}${input('ph','Высота панели',c.ph)}
 <button type="button" id="fitCab">Вписать панель и рейки</button><button class="primary">Применить размеры</button><button type="button" id="osmos">Подставить ОО-6</button>
 <details id="rails"><summary>DIN-рейки TH35 · ${c.rails.length} · Настроить</summary>
 <p>Координаты от левого верхнего угла панели. X — начало рейки, Y — её ось. Все размеры в мм.</p>
 <div id="rows"></div><button type="button" id="moreRail">+ Рейка</button>
 <button type="button" id="lessRail">Убрать последнюю</button><button>Применить рейки</button></details>
 <details id="ducts"><summary>Кабель-каналы · ${c.ducts?.length||0} · Настроить</summary>
 <p>X и Y от верхнего левого угла панели. Размеры прямоугольника в мм.</p>
 <div id="channels"></div><button type="button" id="horizontal">+ Горизонтальный</button>
 <button type="button" id="vertical">+ Вертикальный</button><button>Применить каналы</button></details></form>
 <div class="cabGrid"><div><h3>Устройства · ${placed.size} из ${items.size}</h3>
 <input id="cabSearch" placeholder="Поиск по схеме">${simulation?'<div id="tray"></div>':`
 <h4>Не установлены · ${items.size-placed.size}</h4><div class="cabList" id="available"></div>
 <h4>Установлены · ${placed.size}</h4><div class="cabList" id="installed"></div>`}
 <div id="mount"></div></div><div style="overflow:auto">
 <p>Выберите устройство и щёлкните по рейке, панели или дверце. Установленные устройства можно перетаскивать.</p>
 <label><input id="markDoor" type="checkbox" style="display:inline"> Разметка отверстий дверцы</label>
 <svg id="board"></svg><div id="drillList"></div>
 <p>Эскиз · Габариты по умолчанию условные. Проверьте размеры устройств по паспортам. Глубина, зазоры и зоны петель не проверяются.</p></div></div>`
 if(doorView){
   area.querySelector('h2').textContent=(simulation?'Эмулятор':'Дверца')+' · '+c.width+' × '+c.height+' мм'
   $('caseForm').hidden=true
 }
 $('markDoor').parentElement.hidden=tab!==4
 area.querySelector('.cabGrid p').textContent=simulation?
   'Управляйте кнопками и лампами на дверце или в списке слева. Состояния временные.':
   doorView?'Выберите устройство и щёлкните на дверце. Размер корпуса задаётся во вкладке «Шкаф».':
   'Выберите устройство и щёлкните по рейке или панели. Для размещения на двери откройте «Дверца».'
 if(simulation)area.querySelector('.cabGrid p:last-child').textContent='Упрощённая проверка связности. Контакты реле переключаются вручную. В режиме «По схеме» для KOS01 проверяются L и N. DI активен при связи с COM своей группы или 24V устройства. Щелчки по DI — 1, 0, авто. Напряжение и защитные функции не моделируются.'
 const form=$('caseForm'), rows=$('rows')
 function addRail(r){
   const i=rows.children.length
   if(i>=24)return
   rows.insertAdjacentHTML('beforeend',`<div>DIN ${i+1} ${input('rx','X',r.x,0)}${input('ry','Y',r.y,0)}${input('len','Длина',r.length)}</div>`)
 }
 function addDuct({x,y,width,height}){
   const el=document.createElement('div')
   el.innerHTML=input('cx','X',x,0)+input('cy','Y',y,0)+input('cw','Ширина',width)+input('ch','Высота',height)+'<button type="button">Удалить</button>'
   el.querySelector('button').onclick=()=>el.remove()
   $('channels').append(el)
 }
 ;(c.ducts||[]).forEach(addDuct)
 $('horizontal').onclick=()=>addDuct({x:10,y:0,width:Math.max(1,+form.elements.pw.value-20),height:25})
 $('vertical').onclick=()=>addDuct({x:0,y:10,width:20,height:Math.max(1,+form.elements.ph.value-20)})
 c.rails.forEach(addRail)
 $('moreRail').onclick=()=>addRail({x:10,y:rows.children.length?+rows.lastChild.querySelector('[name=ry]').value+100:60,length:Math.max(1,+form.elements.pw.value-20)})
 $('lessRail').onclick=()=>rows.lastChild?.remove()
 $('fitCab').onclick=()=>{
   const a=form.elements
   const w=Math.max(1,+a.width.value-40),h=Math.max(1,+a.height.value-60)
   a.pw.value=w;a.ph.value=h
   const count=rows.children.length
   rows.replaceChildren()
   for(let i=0;i<count;i++)addRail({x:10,y:Math.round((i+.5)*h/count),length:Math.max(1,w-20)})
   $('rails').open=true
 }
 $('osmos').onclick=()=>{
   for(const [k,v] of Object.entries({width:400,height:500,depth:220,pw:340,ph:430}))form.elements[k].value=v
   rows.replaceChildren()
   for(const y of [74,213,354])addRail({x:12,y,length:145})
   $('rails').open=true
 }
 form.onsubmit=e=>{
   e.preventDefault()
   const enclosure={rails:[...rows.children].map(row=>{
     const [x,y,length]=[...row.querySelectorAll('input')].map(el=>+el.value)
     return {x,y,length}
   })}
   enclosure.ducts=[...$('channels').children].map(el=>{
     const [x,y,width,height]=[...el.querySelectorAll('input')].map(v=>+v.value)
     return {x,y,width,height}
   })
   for(const k of ['width','height','depth','pw','ph'])enclosure[k]=+form.elements[k].value
   const outside=doc.layout.filter(p=>{
     if(p.surface)return false
     const rail=enclosure.rails[p.row]
     return !rail||p.x+(p.width??items.get(p.name).width)>rail.length
   })
   const layout=doc.layout.filter(p=>!outside.includes(p))
   try{Model.validate({...doc,enclosure,layout})}catch(err){$('rails').open=true;$('ducts').open=true;alert(err.message);return}
   if(outside.length&&!confirm('За границей рейки останутся '+outside.map(p=>p.name+' (DIN '+(p.row+1)+')').join(', ')+'. Снять их в список «Не установлены»? На схеме они сохранятся.'))return
   record();doc.layout=layout;doc.enclosure=enclosure;pick=null;reset()
 }
 const board=$('board'),gap=Math.max(32,c.width*.1), H=c.height, W=c.width
 const ox=(W-c.pw)/2,oy=(H-c.ph)/2,dx=W+gap
 board.setAttribute('viewBox',`${doorView?dx-5:-5} -32 ${W+10} ${H+42}`)
 const rect=(x,y,w,h,fill,stroke='#91a5b4')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}"/>`
 const text=(x,y,s,size=11)=>`<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" fill="#163345">${escapeText(s)}</text>`
 const defs='<defs><linearGradient id="metal"><stop stop-color="#b5c3cb"/><stop offset=".18" stop-color="#fafafa"/><stop offset=".84" stop-color="#e4eaee"/><stop offset="1" stop-color="#a1b0bd"/></linearGradient><radialGradient id="gloss" cx=".32" cy=".2" r=".8"><stop stop-color="white" stop-opacity=".85"/><stop offset=".6" stop-color="white" stop-opacity="0"/><stop offset="1" stop-opacity=".3"/></radialGradient></defs>'
 const base=defs+(doorView?text(dx+W/2,-12,'Дверца · вид спереди',W/26)+rect(dx,0,W,H,'#f8fafb'):text(W/2,-12,`Панель · ${c.pw} × ${c.ph} мм`,W/26)+
 rect(0,0,W,H,'#ccd6dd')+rect(ox,oy,c.pw,c.ph,'#f1f5f8')+
 (c.ducts||[]).map((v,i)=>{
   const x=ox+v.x,y=oy+v.y,w=v.width,h=v.height
   const line=w>h?'M'+x+' '+(y+h/2)+'h'+w:'M'+(x+w/2)+' '+y+'v'+h
   return '<g data-duct="'+i+'"><title>Канал '+(i+1)+' · '+w+' × '+h+' мм</title>'+
     rect(x,y,w,h,'#cad4dc')+'<path d="'+line+'" stroke="#8c9da9" stroke-width="'+Math.min(w,h)*.82+'" stroke-dasharray="3 5"/>'+rect(x,y,w,h,'#ffffff77')+'</g>'
 }).join('')+
 c.rails.map((r,i)=>{
   const x=ox+r.x,y=oy+r.y
   const used=doc.layout.filter(p=>p.row===i).reduce((n,p)=>n+Model.footprint(items.get(p.name),p,c).width,0)
   return `<g data-row="${i}"><title>DIN ${i+1} · свободно суммарно ${r.length-used} мм</title>`+
     rect(x,y-17.5,r.length,35,'#c3d0d9')+rect(x,y-12,r.length,24,'#e1e9ee')+
     `<path d="M${x} ${y}h${r.length}" stroke="#a2b3bf" stroke-width="6" stroke-dasharray="14 10"/></g>`
 }).join(''))
 function draw(){
   const marking=$('markDoor').checked
   const holes=[]
   board.innerHTML=base+doc.layout.map((p,i)=>{
     const b=Model.footprint(items.get(p.name),p,c),w=b.width,h=b.height,door=b.surface==='door'
     if(door!==doorView)return ''
     const part=doc.parts.find(v=>v.name===p.name&&v.t!==14),lamp=part.t===20||part.t===8
     const edge=p.name===pick?'#00a985':'#475f70'
     const round=lamp||[6,7,15].includes(part.t)
     const imported=cabinetImage(part)
     let face=imported?`<image width="${w}" height="${h}" href="${faceUrl(imported)}"/>`:cabinetFace(part,w,h,edge)
     if(door&&marking){
       holes.push('<tr><td>'+escapeText(p.name)+'</td><td>'+(p.x+w/2)+'</td><td>'+(p.y+h/2)+'</td><td>'+(p.hole||'Не задан')+'</td></tr>')
       const r=(p.hole||0)/2
       face=rect(0,0,w,h,'transparent','none')+'<g transform="translate('+w/2+' '+h/2+')" stroke="#21618b" fill="none">'+
         (r?'<circle data-hole="'+i+'" r="'+r+'"/>':'')+'<path stroke-width=".6" d="M-'+(r+3)+' 0H'+(r+3)+'M0 -'+(r+3)+'V'+(r+3)+'"/></g>'
     }
     const plaque=door&&!marking&&round&&part.note&&part.note.length<=18
     if(plaque){
       const lines=part.note.toUpperCase().split(/ (.+)/).filter(Boolean)
       const width=Math.max(38,w)
       face+=rect((w-width)/2,-25,width,24,'#252c30')+rect((w-width)/2+2,-23,width-4,19,'#fff')
       lines.forEach((s,k)=>{face+=text(w/2,lines.length===1?-11:-15+8*k,s,Math.min(7,(width-6)*1.32/s.length))})
     }
     if(pick===p.name)face+=rect(0,0,w,h,'none','#00a985')
     return `<g data-device="${i}" transform="translate(${b.x+(door?dx:ox)} ${b.y+(door?0:oy)})"><title>${escapeText(p.name)} · ${w} × ${h} мм</title>${face}${text(w/2,plaque?h+9:(imported||round||part.t===0||part.t===12||door&&marking)?-2:h*.44,p.name,Math.min(11,h*.16,w*1.24/p.name.length))}</g>`
   }).join('')
   $('drillList').innerHTML=marking?'<h3>Центры от верхнего левого угла дверцы · мм</h3><table><tr><th>Поз.</th><th>X</th><th>Y</th><th>Ø</th></tr>'+holes.join('')+'</table>':''
 }
 if(simulation){cabinetSimulator(board,draw);return}
 $('markDoor').onchange=draw
 const location=p=>!p?'Не размещено':p.surface==='door'?'Дверца':p.surface==='panel'?'Панель':'DIN '+(p.row+1)
 for(const item of items.values()){
   const b=document.createElement('button')
   b.innerHTML=`<strong>${escapeText(item.name)}</strong> · ${escapeText(item.note||(item.t===12?'Автомат '+(doc.parts.find(p=>p.name===item.name&&p.t===12)?.poles||3)+'P':symbols[item.t][0]))}<small>${location(placed.get(item.name))}</small>`
   b.onclick=()=>choose(item.name)
   b.dataset.name=item.name
   $(placed.has(item.name)?'installed':'available').append(b)
 }
 $('cabSearch').oninput=e=>{
   for(const b of area.querySelectorAll('.cabList button'))b.hidden=!b.textContent.toLowerCase().includes(e.target.value.toLowerCase())
 }
 function choose(name){
   pick=name
   draw()
   for(const b of area.querySelectorAll('.cabList button'))b.classList.toggle('active',b.dataset.name===pick)
   if(!pick)return
   const item=items.get(name),p=placed.get(name),part=doc.parts.find(v=>v.name===name&&v.t!==14)
   const front=[6,7,8,15,20].includes(item.t)
   const facade=cabinetImage(part)
   const width=p?.width??(p?item.width:undefined)??(facade?Math.ceil(facade.size[0]):item.width)??(front?30:item.t===12?18*(part.poles||3):40)
   const height=p?.height??(p?60:facade?Math.ceil(facade.size[1]):front?width:90)
   $('mount').innerHTML=`<h3>${escapeText(name)} · мм</h3><form id="position">
   <label>Крепление<select name="target"><option value="door">Дверца</option><option value="panel">Монтажная панель</option>
   ${c.rails.map((r,i)=>`<option value="${i}">DIN ${i+1} · ${r.length} мм</option>`).join('')}</select></label>
   ${input('w','Ширина',width)}${input('h','Высота',height)}
   ${input('x','X',p?.x??0,0)}${input('y','Y',p?.y??0,0)}
   <label>Ø отверстия, мм<input name="hole" type="number" step="any" min="0" placeholder="Без отверстия" value="${p?.hole??(!p&&part.t===20?22:"")}"></label>
   <button class="primary">${p?'Переместить':'Установить'}</button>
   ${p?'<button type="button" id="detach">Снять</button>':''}</form>
   <p>X и Y от верхнего левого угла поверхности. На рейке X от её начала.</p>`
   const button=document.createElement('button')
   button.textContent='Импорт STEP…'
   button.onclick=()=>importStep(name,face=>setProjectFace(name,false,face))
   $('mount').append(button)
   if(facade){
     const info=document.createElement('p')
     info.textContent=(facade===bp30Face?'Габариты · ':'STEP · ')+facade.size.join(' × ')+' мм'
     $('mount').append(info)
     const fit=document.createElement('button')
     fit.textContent=facade===bp30Face?'Размеры по паспорту':'Размеры из STEP'
     fit.onclick=()=>{a.w.value=Math.ceil(facade.size[0]);a.h.value=Math.ceil(facade.size[1])}
     $('mount').append(fit)
   }
   const f=$('position'),a=f.elements
   const starter=panelStarter(part)
   let chosenFace=faces.get(name)
   if(part.t===11&&library.length){
     const select=document.createElement('select')
     select.id='cabFace'
     select.add(new Option('Фасад из библиотеки…',''))
     library.forEach((v,i)=>select.add(new Option(v.note,i)))
     select.onchange=()=>{
       chosenFace=select.value===''?faces.get(name):library[+select.value].facade
       const face=chosenFace||facade
       a.w.value=face?Math.ceil(face.size[0]):width
       a.h.value=face?Math.ceil(face.size[1]):height
     }
     f.prepend(select)
   }
   function prepare(){
     const next=structuredClone(doc)
     if(chosenFace){
       next.parts.find(v=>v.id===part.id).facade=chosenFace
       if(new Blob([JSON.stringify(next,null,2)]).size>5000000)throw Error('Размер проекта превысит 5 МБ')
     }
     return next
   }
   if(!doorView&&item.t===11){
     const right=document.createElement('button')
     right.type='button';right.id='panelRight';right.textContent='На панель справа'
     right.onclick=()=>{
       try{
         const {next,cuts}=rightPanelPlan(prepare(),{name,width:+a.w.value,height:+a.h.value})
         const pos=next.layout.at(-1)
         const changes=cuts.map(k=>'DIN '+(k.i+1)+' — '+k.length+' мм').join(', ')
         if(!confirm('Установить '+name+' на панель (X '+pos.x+', Y '+pos.y+' мм, '+pos.width+' × '+pos.height+' мм)?'+(changes?' Укоротить '+changes+'?':'')))return
         record();doc=next;pick=null;reset()
       }catch(err){alert(err.message)}
     }
     f.prepend(right)
   }
   if(starter&&facade&&p&&!p.surface){
     a.w.value=Math.ceil(facade.size[0]);a.h.value=Math.ceil(facade.size[1])
   }
   if(chosenFace){
     a.w.value=Math.ceil(chosenFace.size[0]);a.h.value=Math.ceil(chosenFace.size[1])
     const hint=document.createElement('small')
     hint.textContent='Фасад из библиотеки. При установке копия сохранится в проекте.'
     f.prepend(hint)
   }
   if(p&&doorView!==(p.surface==='door')){a.x.value=0;a.y.value=0}
   a.target.value=doorView?'door':starter?'panel':p&&p.surface!=='door'?(p.surface??p.row):c.rails.length?'0':'panel'
   for(const option of a.target.options)option.disabled=(option.value==='door')!==doorView
   a.target.onchange=()=>{a.hole.parentNode.hidden=a.hole.disabled=a.target.value!=="door";a.y.parentNode.hidden=a.y.disabled=!isNaN(+a.target.value)}
   a.target.onchange()
   f.onsubmit=e=>{
     e.preventDefault()
     const target=a.target.value
     try{
       const next=Model.apply(prepare(),{version:1,commands:[{op:'place',value:{name,width:+a.w.value,height:+a.h.value,x:+a.x.value,
       ...(target==="door"&&+a.hole.value?{hole:+a.hole.value}:{}),
       ...(isNaN(+target)?{surface:target,y:+a.y.value}:{row:+target})}}]})
       record();doc=next;pick=null;reset()
     }catch(err){alert(err.message)}
   }
   if(p)$('detach').onclick=()=>{record();doc.layout=doc.layout.filter(v=>v.name!==name);pick=null;reset()}
 }
 choose(pick)
 const point=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(board.getScreenCTM().inverse())
 let moving
 board.onpointerdown=e=>{
   if(e.button!==0)return
   const el=e.target.closest('[data-device]')
   if(el){
     const p=doc.layout[+el.dataset.device]
     if(pick!==p.name)choose(p.name)
     const g=board.querySelector('[data-device="'+el.dataset.device+'"]')
     moving={g,start:point(e),origin:g.getAttribute('transform')}
     board.setPointerCapture(e.pointerId)
   }
 }
 board.onpointermove=e=>{
   if(!moving)return
   const pt=point(e),{g,start,origin}=moving
   g.setAttribute('transform',origin+` translate(${pt.x-start.x} ${pt.y-start.y})`)
 }
 board.onpointercancel=()=>{moving=null;draw()}
 board.onpointerup=e=>{
   if(!pick||e.button!==0)return
   const pt=point(e),a=$('position').elements
   let x=pt.x,y=pt.y
   if(moving){
     const {start}=moving
     moving=null
     const b=Model.footprint(items.get(pick),placed.get(pick),c)
     const wasDoor=b.surface==='door'
     draw()
     if(Math.hypot(x-start.x,y-start.y)<2)return
     x=b.x+(wasDoor?dx:ox)+b.width/2+x-start.x
     y=b.y+(wasDoor?0:oy)+b.height/2+y-start.y
   }
   const door=doorView
   x-=door?dx:ox;y-=door?0:oy
   if(x<0||y<0||x>(door?W:c.pw)||y>(door?H:c.ph))return
   const row=door||a.target.value==='panel'?-1:c.rails.findIndex(r=>x>=r.x&&x<=r.x+r.length&&Math.abs(y-r.y)<=17.5)
   const rail=c.rails[row]
   a.target.value=rail?row:door?'door':'panel'
   a.target.onchange()
   a.x.value=Math.max(0,Math.min((rail?.length??(door?W:c.pw))-a.w.value,Math.round(x-(rail?.x||0)-a.w.value/2)))
   a.y.value=Math.max(0,Math.min((door?H:c.ph)-a.h.value,Math.round(y-a.h.value/2)))
   $('position').requestSubmit()
 }
}
function catalog(area){
 area.innerHTML=`<h2>Модели проекта</h2><p>Создайте модель на основе готового символа. На схеме выберите элемент и откройте «Свойства», чтобы назначить модель. Ширину возьмите из паспорта устройства.</p>
 <form><label>Модель или артикул<input id="modelId" required maxlength="48"></label>
 <label>Символ<select id="type">${symbols.map(([name],i)=>i===10||i===14||Model.isGround(i)?'':`<option value="${i}">${name}</option>`).join('')}</select></label>
 <label>Ширина, мм<input id="widthMm" type="number" min="1" max="400" required></label><button>Добавить</button></form>
 <table><tr><th>Модель</th><th>Символ</th><th>Ширина</th><th>Фасад</th></tr>${doc.models.map(m=>`<tr><td>${escapeText(m.id)}</td><td>${symbols[m.t][0]}</td><td>${m.width} мм</td><td><button data-import-step>${m.facade?"Заменить":"Импорт"} STEP…</button></td></tr>`).join('')}</table>
 <p>Передать библиотеку можно через JSON. В другом проекте нажмите «Открыть» и выберите файл библиотеки.</p><button id="librarySave">Скачать библиотеку</button>`
 $('librarySave').disabled=!doc.models.length
 area.querySelectorAll('[data-import-step]').forEach((b,i)=>{
   const m=doc.models[i]
   b.onclick=()=>importStep(m.id,face=>setProjectFace(m.id,true,face))
 })
 deviceLibrary(area)
 $('librarySave').onclick=()=>download(JSON.stringify({version:1,commands:doc.models.map(value=>({op:'model',value}))},null,2),'library.json','application/json')
 area.querySelector('form').onsubmit=e=>{
   e.preventDefault()
   commitBatch([{op:'model',value:{id:$('modelId').value.trim(),t:+$('type').value,width:+$('widthMm').value}}])
 }
}
function bom(area){
 const items=[...Model.devices(doc).values()]
 area.innerHTML=`<h2>Спецификация · ${items.length} шт.</h2><table>
 <tr><th>Поз.</th><th>Устройство</th><th>Модель</th><th>Символов</th><th>Размещение</th></tr>
 ${items.map(i=>{
   const l=doc.layout.find(l=>l.name===i.name)
   const p=doc.parts.find(p=>p.name===i.name&&p.t===i.t)
   const variant=i.t===20?symbols[20][0]+' · '+ledColors[p.led.color][0]+' · '+ledRating(p.led):i.t===12?'Автомат '+(p.poles||3)+'P':i.t===0?'Автомат 1P':i.t===13&&p.poles?'Насос '+p.poles+' + PE':symbols[i.t][0]
   return `<tr><td>${escapeText(i.name)}</td><td>${variant}${p?.breakerType?" · "+escapeText(p.breakerType):""}${i.t===4&&!i.coil?' (нет катушки)':''}</td><td>${escapeText(i.model||i.note||'Базовая')+(isBp30(p)?' · арт. 70379':'')}</td><td>${i.count}</td><td>${l?l.surface?(l.surface==='door'?'Дверца':'Панель')+' · '+l.x+', '+l.y+' мм':'DIN '+(l.row+1)+' · '+l.x+' мм':'—'}</td></tr>`
 }).join('')}</table><p>Каждая строка соответствует одному устройству. Узлы соединений исключены. Катушки и контакты с одинаковым обозначением объединены.</p>`
}

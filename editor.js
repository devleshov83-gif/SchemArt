function rubberBand(svg,x,y,u,v){
 svg.querySelector('[data-box]')?.remove()
 const r=document.createElementNS(svg.namespaceURI,'rect')
 for(const [k,val] of Object.entries({'data-box':'',x:Math.min(x,u),y:Math.min(y,v),width:Math.abs(x-u),height:Math.abs(y-v),stroke:'#087b70',fill:'#14b89225','stroke-dasharray':'5 3','vector-effect':'non-scaling-stroke','pointer-events':'none'}))r.setAttribute(k,val)
 svg.append(r)
}
const groupArt=new Set(),groupPins=new Set()
'use strict'
const pad=$('pad'),pen=$('pen')
let activePin=null
let strokes=[],shapePins=[],preview,chosen=-1,gesture,undoArt=[],redoStack=[]
function artwork(p,editing=false){
 return (p.art||[]).map(([kind,x,y,u,v,s],i)=>{
   const data=editing?'data-i="'+i+'"':''
   const color=editing&&(i===chosen||groupArt.has(i))?'#d76112':p.blue?'#087fff':'#142e41'
   if(kind==='text')return `<text ${data} transform="translate(${x} ${y}) rotate(${v})" dominant-baseline="central" font-size="${u}" fill="${editing&&(chosen===i||groupArt.has(i))?color:'#142e41'}">${escapeText(s)}</text>`
   const attrs=`${data} stroke="${color}" stroke-width="2" fill="none"`
   if(kind==='line')return `<path stroke-linecap="round" d="M${x} ${y}L${u} ${v}" ${attrs}/>`
   if(kind==='rect')return `<rect x="${Math.min(x,u)}" y="${Math.min(y,v)}" width="${Math.abs(u-x)}" height="${Math.abs(v-y)}" ${attrs}/>`
   return `<ellipse cx="${(x+u)/2}" cy="${(y+v)/2}" rx="${Math.abs(u-x)/2}" ry="${Math.abs(v-y)/2}" ${attrs}/>`
 }).join('')
}
function stateArt(){return JSON.stringify([strokes,shapePins,$('hideBase').checked,preview.left,preview.right])}
function remember(before){
 if(before===stateArt())return
 undoArt.push(before);if(undoArt.length>80)undoArt.shift()
 redoStack=[]
}
function restoreArt(from,to){
 if(!from.length)return
 to.push(stateArt())
 const [a,b,c,l,r]=JSON.parse(from.pop())
 strokes=a;shapePins=b;if(preview.t===11){preview.left=l;preview.right=r;syncPorts()}$('hideBase').checked=c;choose(-1)
}
function choose(i,keep=false){
 if(!keep){groupArt.clear();groupPins.clear()}
 activePin=null
 chosen=i
 for(const b of $('penBar').children)b.classList.toggle('active',b.dataset.mode===pen.value)
 const a=strokes[i]
 $('textTools').hidden=pen.value!=='text'&&a?.[0]!=='text'
 if(a?.[0]==='text'){
   $('caption').value=a[5];$('fontSize').value=a[3];$('angle').selectedIndex=a[4]/90
 }
 drawPreview()
}
function drawPreview(){
 const p={...preview,x:0,y:0,r:0,anchors:shapePins,art:[],hideBase:$('hideBase').checked}
 const r=pad.viewBox.baseVal.width/120
 const a=strokes[chosen]
 const grips=a&&a[0]!=='text'?[1,3].map(k=>`<circle data-grip="${k}" cx="${a[k]}" cy="${a[k+1]}" r="${r}" fill="#d76112"/>`).join(''):''
 pad.innerHTML=symbolBody(p,false,true)+artwork({...p,art:strokes,blue:$('blue').checked},true)+Model.pins(p).map(n=>{
   const [x,y]=rawPin(p,n)
   const title=p.t===11?(n<16?p.left:p.right)[n%16]:String(n)
   return `<circle data-anchor="${n}" cx="${x}" cy="${y}" r="${r}" fill="${n===activePin||groupPins.has(n)?'#d76112':'#087b70'}"><title>${escapeText(title)}</title></circle>`
 }).join('')+grips
 $('backShape').disabled=!undoArt.length
 $('redoArt').disabled=!redoStack.length
 $('copyArt').disabled=!a&&!groupArt.size
 $('delArt').disabled=$('copyArt').disabled&&!(activePin!==null&&p.t===11)
}
function fitPad(){
 const points=[...shapePins.map(a=>a.slice(1)),...strokes.flatMap(a=>a[0]==='text'?[a.slice(1,3)]:[a.slice(1,3),a.slice(3)])]
 const w=Math.max(130,...points.map(a=>Math.abs(a[0])))+18
 const h=Math.max(85,preview.t===11&&!$('hideBase').checked?Math.max(preview.left.length,preview.right.length)*15+35:0,...points.map(a=>Math.abs(a[1])))+18
 pad.setAttribute('viewBox',[-w,-h,w*2,h*2].join(' '))
 drawPreview()
}
function beginShape(p){
 preview=structuredClone(p);syncPorts();strokes=structuredClone(p.art||[]);shapePins=structuredClone(p.anchors||[])
 gesture=null;undoArt=[];redoStack=[];chosen=-1
 $('props').classList.remove('wide');$('widePad').textContent='Развернуть'
 $('factor').value=p.size??100
 $('hideBase').checked=!!p.hideBase
 $('blue').checked=!!p.blue
 $('blue').onchange=()=>drawPreview()
 $('pinTool').hidden=$('pinOption').hidden=p.t!==11;pen.value='move';$('textTools').hidden=true
 choose(-1);fitPad()
}
const clampArt=x=>Math.max(-300,Math.min(300,Math.round(x)))
function localPoint(e){
 const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(pad.getScreenCTM().inverse())
 return [pt.x,pt.y]
}
function typeShape(x,y){
 return ['text',x,y,Math.max(3,Math.min(80,Math.round(+$('fontSize').value||12))),$('angle').selectedIndex*90,$('caption').value||'Текст']
}
function modify(fn){
 const old=stateArt();fn();remember(old);drawPreview()
}
function pinCaption(n){
 const [x,y]=rawPin({...preview,x:0,y:0,anchors:shapePins},n)
 const name=preview[n<16?'left':'right'][n%16]
 return strokes.findLast(a=>a[0]==='text'&&a[5]===name&&a[1]===x&&Math.abs(a[2]-y)===10&&a[3]===10&&a[4]===0)
}
function removePin(n){
 const side=n<16?'left':'right',end=n<16?16:32
 if(Model.pins(preview).length===1)return alert('Оставьте хотя бы один вывод')
 const connected=(id,k)=>id===selected&&k>=n&&k<end
 if(!editingTemplate&&doc.wires.some(([a,b,c,d])=>connected(a,b)||connected(c,d)))
   return alert('Удаление затронет подключённые выводы. Сначала отсоедините их.')
 modify(()=>{
   const caption=pinCaption(n)
   if(caption)strokes.splice(strokes.indexOf(caption),1)
   preview[side].splice(n%16,1)
   shapePins=shapePins.filter(a=>a[0]!==n)
   for(const a of shapePins)if(a[0]>n&&a[0]<end)a[0]--
   syncPorts();choose(-1)
 })
}
function initDrawing(){
 pad.setAttribute('tabindex','0')
 pad.onselectstart=e=>e.preventDefault()
 $('startPin').onclick=()=>{pen.value='pin';choose(-1)}
 $('createShortcut').onclick=()=>{$('recovery').close();tab=2;reset();createDevice()}
 for(const side of ['left','right'])$(side+'Pins').onchange=e=>{
   const raw=e.target.value.trim()
   const names=raw?raw.split(',').map(s=>s.trim()):[]
   if(names.length>16)return
   modify(()=>{
     preview[side]=names
     shapePins=shapePins.filter(a=>Model.pins(preview).includes(a[0]))
     syncPorts()
   })
 }

 $('widePad').onclick=()=>{$('widePad').textContent=$('props').classList.toggle('wide')?'Свойства':'Развернуть'}
 $('applyArt').onclick=()=>{$('props').classList.remove('wide');$('props').querySelector('form').requestSubmit()}
 $('fitPad').onclick=fitPad
 pen.onchange=()=>{choose(-1);if(pen.value==='text')$('caption').focus()}
 $('hideBase').onchange=()=>{
   const b=$('hideBase');b.checked=!b.checked;modify(()=>b.checked=!b.checked)
 }
 $('backShape').onclick=()=>restoreArt(undoArt,redoStack)
 $('redoArt').onclick=()=>restoreArt(redoStack,undoArt)
 $('original').onclick=()=>modify(()=>{strokes=[];shapePins=[];$('hideBase').checked=editingTemplate;choose(-1)})
 $('delArt').onclick=()=>activePin!==null&&preview.t===11?removePin(activePin):modify(()=>{if(groupArt.size)strokes=strokes.filter((_,i)=>!groupArt.has(i));else if(chosen>=0)strokes.splice(chosen,1);choose(-1)})
 $('copyArt').onclick=()=>modify(()=>{
   if(groupArt.size){
     const copies=[...groupArt].map(i=>[...strokes[i]])
     if(strokes.length+copies.length>200)return alert('Лимит 200 фигур')
     groupArt.clear()
     for(const a of copies){
       for(let i=1;i<=(a[0]==='text'?2:4);i++)a[i]=clampArt(a[i]+6)
       groupArt.add(strokes.push(a)-1)
     }
     return
   }
   if(chosen<0||strokes.length>=200)return
   const a=[...strokes[chosen]]
   for(let i=1;i<=(a[0]==='text'?2:4);i++)a[i]=clampArt(a[i]+6)
   strokes.push(a);choose(strokes.length-1)
 })
 for(const key of ['caption','fontSize','angle'])$(key).oninput=()=>{
   const a=strokes[chosen]
   if(a?.[0]==='text')modify(()=>strokes[chosen]=typeShape(a[1],a[2]))
 }
 $('props').onkeydown=e=>{
   if(e.target.matches('input,select,textarea')){
     if(e.key==='Enter'&&e.target.id==='caption'){e.preventDefault();e.target.blur()}
     return
   }
   if(e.ctrlKey&&e.code==='KeyA'){
     e.preventDefault();choose(-1)
     strokes.forEach((_,i)=>groupArt.add(i))
     shapePins.forEach(([n])=>groupPins.add(n))
     drawPreview();return
   }
   if(e.key==='Delete')$('delArt').click()
   if(e.ctrlKey&&e.code==='KeyZ'){e.preventDefault();$(e.shiftKey?'redoArt':'backShape').click()}
 }
 pad.onwheel=e=>{
   e.preventDefault()
   const [x,y]=localPoint(e),b=pad.viewBox.baseVal,k=e.deltaY>0?1.2:1/1.2
   if(b.width*k<30||b.width*k>1600)return
   pad.setAttribute('viewBox',[x+(b.x-x)*k,y+(b.y-y)*k,b.width*k,b.height*k].join(' '))
   drawPreview()
 }
 pad.oncontextmenu=e=>e.preventDefault()
 pad.onpointerdown=e=>{
   if(gesture||e.button>2)return
   const [x,y]=localPoint(e).map(clampArt),d=e.target.dataset
   e.preventDefault?.()
   pad.focus({preventScroll:true})
   window.getSelection()?.removeAllRanges()
   pad.setPointerCapture(e.pointerId)
   gesture={x,y,before:stateArt()}
   if(e.button!==0){gesture.pan=localPoint(e);return}
   if(pen.value==='pin'&&preview.t===11){
     addPort(x,y);choose(-1);return
   }
   if(pen.value==='move'){
     if(d.anchor!==undefined){
       choose(-1)
       activePin=gesture.pin=+d.anchor
       if(preview.t===11){
         gesture.caption=pinCaption(activePin)
         if(gesture.caption)gesture.offset=gesture.caption[2]-rawPin({...preview,x:0,y:0,anchors:shapePins},activePin)[1]
       }
       drawPreview();return}
     if(d.grip)gesture.grip=+d.grip
     else if(d.i===undefined){
       choose(-1);gesture.box=localPoint(e);return
     }else if(groupArt.has(+d.i)){
       gesture.terminals=shapePins.filter(a=>groupPins.has(a[0])).map(a=>[...a])
       gesture.members=[...groupArt].map(i=>[i,...strokes[i].slice(1,5)])
       return
     }else choose(+d.i)
     if(chosen>=0)gesture.start=[...strokes[chosen]]
   }else{
     if(strokes.length>=200){gesture=null;return alert('Лимит 200 фигур')}
     const text=pen.value==='text'
     strokes.push(text?typeShape(x,y):[pen.value,x,y,x,y])
     gesture.create=true
     if(!text)gesture.grip=3
     pen.value='move';choose(strokes.length-1)
   }
 }
 pad.onpointermove=e=>{
   if(!gesture)return
   const g=gesture,[x,y]=localPoint(e).map(clampArt)
   if(g.pan){
     const b=pad.viewBox.baseVal
     const pt=localPoint(e)
     b.x+=g.pan[0]-pt[0];b.y+=g.pan[1]-pt[1];return
   }
   if(g.box){
     const [a,b]=g.box,[u,v]=localPoint(e)
     groupArt.clear();groupPins.clear()
     for(const [id,x,y] of shapePins)if(x>=Math.min(a,u)&&x<=Math.max(a,u)&&y>=Math.min(b,v)&&y<=Math.max(b,v))groupPins.add(id)
     for(const el of pad.querySelectorAll('[data-i]')){
       const box=el.getBBox(),m=el.transform.baseVal.consolidate()?.matrix
       const pt=new DOMPoint(box.x+box.width/2,box.y+box.height/2).matrixTransform(m||new DOMMatrix())
       if(pt.x>=Math.min(a,u)&&pt.x<=Math.max(a,u)&&pt.y>=Math.min(b,v)&&pt.y<=Math.max(b,v))groupArt.add(+el.dataset.i)
     }
     drawPreview();rubberBand(pad,a,b,u,v);return
   }
   if(g.members){
     for(const [id,a,b] of g.terminals){const pin=shapePins.find(q=>q[0]===id);if(pin)pin.splice(1,2,clampArt(a+x-g.x),clampArt(b+y-g.y))}
     for(const [i,...coords] of g.members){
       const a=strokes[i]
       for(let j=1;j<=(a[0]==='text'?2:4);j++)a[j]=clampArt(coords[j-1]+(j%2?x-g.x:y-g.y))
     }
   }else if(g.pin!==undefined){
     if(g.caption)g.caption.splice(1,2,x,clampArt(y+g.offset))
     shapePins=shapePins.filter(a=>a[0]!==g.pin);shapePins.push([g.pin,x,y])
   }else if(g.grip)strokes[chosen].splice(g.grip,2,x,y)
   else if(g.start){
     const a=g.start,dim=a[0]==='text'?2:4
     for(let i=1;i<=dim;i++)strokes[chosen][i]=clampArt(a[i]+(i%2?x-g.x:y-g.y))
   }
   drawPreview()
 }
 pad.onpointerup=()=>{
   if(!gesture)return
   if(gesture.box&&groupArt.size===1&&!groupPins.size)choose([...groupArt][0])
   const a=strokes[chosen]
   if(gesture.create&&gesture.grip&&a[1]===a[3]&&a[2]===a[4]){strokes.pop();chosen=-1}
   remember(gesture.before);gesture=null;drawPreview()
 }
 pad.onlostpointercapture=pad.onpointercancel=()=>{if(gesture)remember(gesture.before);gesture=null;drawPreview()}
}

function initEditor(){
 $('penBar').onclick=e=>{
   const mode=e.target.dataset.mode
   if(mode){pen.value=mode;pen.onchange()}
 }

 for(const key of ['size','step']){
   const input=$(key)
   try{const old=localStorage.getItem('schemart.'+key);if([...input.options].some(o=>o.value===old))input.value=old}catch{}
   input.onchange=()=>{
     try{localStorage.setItem('schemart.'+key,input.value)}catch{}
     if(key==='size'&&selected!==null){record();part(selected).size=parseInt(input.value);render()}
     view()
   }
 }
 sheet.ondblclick=e=>{
   if(drawingMode)return
   if(wire!==null&&e.target.closest('[data-wire]'))return openWireProps()
   const group=e.target.closest('[data-part]')
   if(group){selected=+group.dataset.part;groupIds.clear()}
   if(selected!==null){
     wire=start=null
     const p=part(selected)
     if(p.t===14&&!p.hideBase&&!p.art?.length){
       groupIds.add(selected);render();editLettering(p)
     }else{render();$('edit').click()}
   }
 }
 $('cancelEdit').onclick=()=>$('props').close()
 initDrawing()
}

function editLettering(p){
 const dialog=document.createElement('dialog')
 dialog.id='lettering'
 dialog.innerHTML=`<form method="dialog"><h3>Надпись</h3>
 <label>Первая строка<input name="first" maxlength="16" autocomplete="off"></label>
 <label>Вторая строка<input name="second" maxlength="32" autocomplete="off"></label>
 <div class="actions"><button class="primary">Применить</button><button type="button">Отмена</button></div></form>`
 const form=dialog.firstChild,{first,second}=form.elements
 first.value=p.name;second.value=p.note
 form.querySelector('[type=button]').onclick=()=>dialog.close()
 form.onsubmit=e=>{
   const name=first.value.trim(),note=second.value.trim()
   if(!name&&!note){e.preventDefault();first.focus();return}
   if(name!==p.name||note!==p.note){record();p.name=name;p.note=note;render()}
 }
 dialog.onclose=()=>dialog.remove()
 document.body.append(dialog);dialog.showModal()
 const field=!p.name&&p.note?second:first
 field.focus();field.select()
}
let editingTemplate=false,pendingDevice=null
const deviceKey='schemart.symbols.v1'
function myDevices(){
 try{return JSON.parse(localStorage.getItem(deviceKey)||'[]').filter(p=>{
   try{Model.validate({...empty(),parts:[p]});if(p.art?.length&&p.anchors?.length&&!p.keepBase)p.hideBase=true;delete p.keepBase;return p.t===11}catch{return false}
 })}catch{return []}
}
function saveDevice(p){
 p.keepBase=!p.hideBase
 p.note=p.note.trim()
 if(!p.note)throw Error('Укажите название устройства')
 delete p.model
 Model.validate({...empty(),parts:[p]})
 const list=myDevices(),i=list.findIndex(q=>q.note===p.note)
 if(i>=0&&!confirm('Обновить «'+p.note+'» в библиотеке? Ранее размещённые экземпляры сохранят свой рисунок.'))throw Error('Укажите другое название для копии')
 if(i<0)list.push(p);else list[i]=p
 localStorage.setItem(deviceKey,JSON.stringify(list))
 renderPanel()
}
function placeDevice(p){
 tab=0;reset();pendingDevice=p;tool=11;render()
 $('hint').textContent='Щёлкните на листе для размещения · '+p.note
}
function createDevice(){
 openSymbol({id:1,t:11,name:'A1',note:'',left:[],right:[],x:0,y:0,r:0,hideBase:true,blue:true},true)
 $('note').focus()
}
function deviceLibrary(area){
 const top=document.createElement('div')
 top.id='deviceBrowser'
 top.innerHTML=`<div class="actions"><h2>Библиотека устройств</h2><input id="deviceSearch" placeholder="Поиск по названию"><button class="primary" id="newDevice">＋ Создать устройство</button></div>
 <div class="catalogGrid">
 <div id="sources"><h3>Источник</h3></div>
 <div id="deviceRows"></div>
 <div id="devicePreview"><strong></strong><svg text-anchor="middle" font-family="Arial" fill="#142e41"><g></g></svg><small></small>
 <div class="actions"><button id="stepDevice">Импорт STEP…</button><button id="editDevice">Изменить</button><button class="primary" id="placeDevice">На схему</button></div></div>
 </div><p>Двойной щелчок по строке открывает редактор. На схему добавляется отдельная копия. Распиновку шаблона сверяйте с паспортом.</p>`
 area.prepend(top)
 $('newDevice').onclick=createDevice
 const rows=$('deviceRows'),pane=$('devicePreview'),svg=pane.querySelector('svg'),g=svg.firstElementChild
 let source=0
 const templates=[kosMaster,oniStarter,mv110,bp30]
 const local=myDevices()
 const entries=[...local,...templates,...sharedDevices]
 const category=p=>templates.includes(p)?2:sharedDevices.includes(p)?3:1
 const sources=['Все устройства','Моя библиотека','Шаблоны','Общая библиотека']
 const origin=p=>category(p)===2?'Шаблон':sources[category(p)]
 function select(p,row){
   for(const el of rows.children)el.classList.toggle('active',el===row)
   pane.hidden=false
   pane.querySelector('strong').textContent=p.note
   pane.querySelector('small').textContent=origin(p)+' · Выводов '+Model.pins(p).length
   g.innerHTML=symbolBody(p,false,true)
   const box=g.getBBox()
   svg.setAttribute('viewBox',[box.x-8,box.y-8,box.width+16,box.height+16].join(' '))
   pane.querySelector('img')?.remove()
   const face=mountFace(p,doc)
   if(face){
     const img=document.createElement('img')
     img.src=faceUrl(face)
     img.alt='Фасад · '+p.note
     svg.after(img)
     pane.querySelector('small').textContent+=(face===bp30Face?' · арт. 70379 · ':' · STEP ')+face.size.join(' × ')+' мм'
   }
   $('stepDevice').onclick=()=>importStep(p.note,facade=>saveDevice({...structuredClone(p),facade}))
   $('editDevice').onclick=()=>openSymbol(structuredClone(p),true)
   $('placeDevice').onclick=()=>placeDevice(p)
 }
 function fill(){
   rows.replaceChildren()
   const query=$('deviceSearch').value.toLowerCase().trim()
   const header=document.createElement('div')
   header.innerHTML='<strong>Наименование</strong><span>Выводы</span>'
   rows.append(header)
   pane.hidden=true
   for(const p of entries){
     if(source&&source!==category(p)||!source&&category(p)===3&&local.some(v=>v.note===p.note)||!(p.note+(p===bp30?' 70379':'')).toLowerCase().includes(query))continue
     const row=document.createElement('button')
     row.innerHTML='<span></span><small></small>'
     row.firstChild.textContent=p.note
     row.lastChild.textContent=Model.pins(p).length
     row.title=origin(p)
     row.onclick=()=>select(p,row)
     row.ondblclick=()=>openSymbol(structuredClone(p),true)
     rows.append(row)
     if(pane.hidden)select(p,row)
   }
   if(pane.hidden)rows.append('Нет подходящих устройств')
 }
 for(const [i,name] of sources.entries()){
   const b=document.createElement('button')
   b.textContent=name;b.classList.toggle('active',i===0)
   b.onclick=()=>{
     source=i
     for(const el of $('sources').children)el.classList.toggle('active',el===b)
     fill()
   }
   $('sources').append(b)
 }
 $('deviceSearch').oninput=fill
 fill()
}
function syncPorts(){
 if(preview.t!==11)return
 for(const side of ['left','right'])$(side+'Pins').value=preview[side].join(', ')
 $('pinList').replaceChildren()
 for(const n of Model.pins(preview)){
   const b=document.createElement('button')
   const side=n<16?'left':'right'
   b.type='button';b.textContent=preview[side][n%16]
   b.onclick=()=>{
     const s=prompt('Имя вывода',b.textContent)?.trim()
     if(!s||s.includes(',')||s.length>12)return
     modify(()=>{
       const pos=rawPin({...preview,x:0,y:0,anchors:shapePins},n)
       const text=strokes.find(a=>a[0]==='text'&&a[5]===b.textContent&&a[1]===pos[0]&&Math.abs(a[2]-pos[1])<=20)
       if(text)text[5]=s
       preview[side][n%16]=s;syncPorts()
     })
   }
   $('pinList').append(b)
 }
}
function addPort(x,y){
 const name=$('pinName').value.trim()
 if(!name||name.includes(','))return alert('Укажите имя вывода без запятых')
 const side=preview.left.length<16?'left':'right'
 if(preview[side].length>=16)return alert('Доступно до 32 выводов')
 const n=preview[side].length+(side==='left'?0:16)
 preview[side].push(name)
 shapePins.push([n,x,y])
 if($('hideBase').checked&&strokes.length<200)strokes.push(['text',x,clampArt(y+(y<0?10:-10)),10,0,name])
 $('pinName').value=name.replace(/\d+$/,v=>String(Number(v)+1))
 syncPorts()
}


const kosMaster={"id":1,"t":11,"name":"A1","note":"ОВЕН КосМастер-230.00","x":0,"y":0,"r":0,"size":100,"blue":true,"hideBase":true,"left":["L","N","AI2-R","COM","COM","CI2","COM","DI1","DI2","DI3","DI4","COM","DI5","DI6","DI7","DI8"],"right":["24V","0V","DO1","COM","DO2","DO3","COM","DO4","DO5","COM","DO6","DO7","COM","DO8"],"art":[["rect",-254,-92,254,92],["rect",-249,-92,-209,-60],["text",-239,-76,16,0,"L"],["line",-229,-92,-229,-60],["text",-219,-76,16,0,"N"],["rect",-162,-92,-122,-60],["text",-152,-76,10,90,"AI2-R"],["line",-152,-60,-152,-50],["line",-142,-92,-142,-60],["text",-132,-76,10,90,"COM"],["line",-132,-60,-132,-50],["line",-152,-50,-132,-50],["rect",-77,-92,-37,-60],["text",-67,-76,10,90,"COM"],["line",-67,-60,-67,-50],["line",-57,-92,-57,-60],["text",-47,-76,10,0,"CI2"],["line",-47,-60,-47,-50],["line",-67,-50,-47,-50],["rect",-4,-92,96,-60],["text",6,-76,10,90,"COM"],["line",6,-60,6,-50],["line",16,-92,16,-60],["text",26,-76,10,0,"DI1"],["line",26,-60,26,-50],["line",36,-92,36,-60],["text",46,-76,10,0,"DI2"],["line",46,-60,46,-50],["line",56,-92,56,-60],["text",66,-76,10,0,"DI3"],["line",66,-60,66,-50],["line",76,-92,76,-60],["text",86,-76,10,0,"DI4"],["line",86,-60,86,-50],["line",6,-50,86,-50],["rect",116,-92,216,-60],["text",126,-76,10,90,"COM"],["line",126,-60,126,-50],["line",136,-92,136,-60],["text",146,-76,10,0,"DI5"],["line",146,-60,146,-50],["line",156,-92,156,-60],["text",166,-76,10,0,"DI6"],["line",166,-60,166,-50],["line",176,-92,176,-60],["text",186,-76,10,0,"DI7"],["line",186,-60,186,-50],["line",196,-92,196,-60],["text",206,-76,10,0,"DI8"],["line",206,-60,206,-50],["line",126,-50,206,-50],["text",-229,-50,16,0,"220V"],["rect",-248,60,-208,92],["line",-228,60,-228,92],["text",-238,76,9,0,"24V"],["text",-218,76,9,0,"0V"],["rect",-34,36,26,92],["line",-4,36,-4,60],["line",-34,60,26,60],["line",-34,76,26,76],["text",-19,48,12,0,"DO1"],["text",11,48,12,0,"DO2"],["line",-14,76,-14,92],["line",6,76,6,92],["line",-24,68,-24,76],["line",-4,68,-4,76],["line",16,68,16,76],["line",-10,68,2,68],["line",-24,68,-18,68],["line",-18,68,-11,64],["line",16,68,10,68],["line",10,68,3,64],["rect",38,36,98,92],["line",68,36,68,60],["line",38,60,98,60],["line",38,76,98,76],["text",53,48,12,0,"DO3"],["text",83,48,12,0,"DO4"],["line",58,76,58,92],["line",78,76,78,92],["line",48,68,48,76],["line",68,68,68,76],["line",88,68,88,76],["line",62,68,74,68],["line",48,68,54,68],["line",54,68,61,64],["line",88,68,82,68],["line",82,68,75,64],["rect",110,36,170,92],["line",140,36,140,60],["line",110,60,170,60],["line",110,76,170,76],["text",125,48,12,0,"DO5"],["text",155,48,12,0,"DO6"],["line",130,76,130,92],["line",150,76,150,92],["line",120,68,120,76],["line",140,68,140,76],["line",160,68,160,76],["line",134,68,146,68],["line",120,68,126,68],["line",126,68,133,64],["line",160,68,154,68],["line",154,68,147,64],["rect",182,36,242,92],["line",212,36,212,60],["line",182,60,242,60],["line",182,76,242,76],["text",197,48,12,0,"DO7"],["text",227,48,12,0,"DO8"],["line",202,76,202,92],["line",222,76,222,92],["line",192,68,192,76],["line",212,68,212,76],["line",232,68,232,76],["line",206,68,218,68],["line",192,68,198,68],["line",198,68,205,64],["line",232,68,226,68],["line",226,68,219,64]],"anchors":[[0,-239,-92],[1,-219,-92],[2,-152,-92],[3,-132,-92],[4,-67,-92],[5,-47,-92],[6,6,-92],[7,26,-92],[8,46,-92],[9,66,-92],[10,86,-92],[11,126,-92],[12,146,-92],[13,166,-92],[14,186,-92],[15,206,-92],[16,-238,92],[17,-218,92],[18,-24,92],[19,-4,92],[20,16,92],[21,48,92],[22,68,92],[23,88,92],[24,120,92],[25,140,92],[26,160,92],[27,192,92],[28,212,92],[29,232,92]]}

kosMaster.program=Model.kosExample
function programEditor(p){
 const tab=$('programTab'),code=$('programCode'),box=$('programBox')
 tab.hidden=p.t!==11
 code.value=p.program??(Model.starter(p)?'SFB(5, 3)':'')
 let values={},time=0,memory,lastCode,lastEvent
 function clearCycle(){
   time=0;memory=null;lastEvent=null;$('cycleRows').replaceChildren()
 }
 function logCycle(state){
   const outputs=Object.keys(state.result).filter(key=>state.result[key]).join(' · ')||'все выключены'
   const event=state.phase.replace(/ · \d+ с$/,'')+' — '+outputs
   if(lastEvent===event)return
   lastEvent=event
   const line=document.createElement('div')
   line.textContent=(time/1000)+' с · '+event
   const rows=$('cycleRows')
   rows.prepend(line)
   if(rows.childElementCount>100)rows.lastChild.remove()
 }
 function test(){
   if(lastCode!==code.value){clearCycle();lastCode=code.value}
   const kos=code.value.trim().startsWith('KOS01')
   $('cycleHelp').hidden=!code.value.trim().startsWith('KOS01-CYCLE')
   $('oldHelp').hidden=!$('cycleHelp').hidden
   $('cycleLog').hidden=$('kosTools').hidden=!kos
   const drive=/^SFB\b/i.test(code.value.trim())
   $('diHelp').hidden=$('comHelp').hidden=drive||kos;$('sfbHelp').hidden=!drive
   $('logicInputs').replaceChildren();$('logicOutputs').replaceChildren()
   try{
     const ports=side=>$(side+'Pins').value.split(',').map(s=>s.trim()).filter(Boolean)
     const device={t:11,left:ports('left'),right:ports('right')}
     const sfb=Model.starter(device,code.value)
     if(sfb){
       $('logicMessage').textContent='Разгон '+sfb.up+' с · замедление '+sfb.down+' с'
       for(const key of ['Питание','Пуск','Авария']){
         const b=document.createElement('button')
         b.type='button';b.textContent=key;b.classList.toggle('active',!!values[key])
         b.onclick=()=>{values[key]=!values[key];test()}
         $('logicInputs').append(b)
       }
       const state=Model.advanceStarter(sfb,null,!!values.Питание,!!values.Пуск,!!values.Авария,0)
       $('logicOutputs').textContent='4–5 Работа · '+(state.run?'замкнуто':'разомкнуто')+' / 6–7 Авария · '+(state.alarm?'замкнуто':'разомкнуто')+'. Временной цикл — во вкладке «Эмулятор».'
       return
     }
     const logic=Model.logic(device,code.value)
     if(logic.kos){memory=Model.advanceKos(logic.kos,memory,values,true,time);logCycle(memory)}
     const result=logic.kos?memory.result:logic.run(values)
     for(const [name,{n,common}] of [...logic.inputs,...logic.outputs]){
       const input=logic.inputs.has(name)
       const b=document.createElement(input?'button':'span')
       if(input){b.type='button';b.onclick=()=>{values[name]=!values[name];test()}}
       const on=input?values[name]:result[name]
       if(logic.kos?.cycle&&Model.cycleLabels[name])b.textContent=Model.cycleLabels[name]+' · '+name+' = '+Number(!!on)
       else b.textContent=name+' ['+(n+1)+'] · '+(on?'1':'0')+(common===undefined?' · без COM':' · COM ['+(common+1)+']')
       b.className=on?'active':''
       $(input?'logicInputs':'logicOutputs').append(b)
     }
     $('logicMessage').textContent=logic.kos?time/1000+' с · '+memory.phase:code.value.trim()?'Проверено · '+logic.inputs.size+' входов, '+logic.outputs.size+' выходов':'Программа не задана'
   }catch(e){$('logicMessage').textContent=e.message}
 }
 function toggle(show){
   $('studio').classList.toggle('coding',show)
   tab.classList.toggle('active',show)
   $('drawingTab').classList.toggle('active',!show)
   $('pinTools').hidden=show||p.t!==11
   box.hidden=!show
   if(show)test()
 }
 $('drawingTab').onclick=()=>toggle(false)
 tab.onclick=()=>toggle(true)
 $('logicTest').onclick=test
 $('logicLoad').hidden=editingTemplate
 $('logicLoad').onclick=()=>{
   const saved=myDevices().find(v=>v.note===$('note').value.trim())
   if(!saved?.program){$('logicMessage').textContent='Нет программы в библиотеке для этого названия';return}
   if(code.value.trim()&&!confirm('Заменить программу из библиотеки?'))return
   code.value=saved.program;test()
 }
 code.oninput=test
 $('kosExample').onclick=()=>{
   if(code.value.trim()&&!confirm('Заменить программу профилем ОО-6?'))return
   code.value=Model.kosExample;values={};clearCycle();test()
 }
 $('kosStart').onclick=()=>{
   const ports=side=>$(side+'Pins').value.split(',').map(s=>s.trim()).filter(Boolean)
   try{
     const c=Model.logic({t:11,left:ports('left'),right:ports('right')},code.value).kos
     values={DI1:!!c.DI1,DI4:!!c.DI4,DI3:!c.DI3,DI5:!c.DI5,DI7:!!c.DI7,DI8:!!c.DI8}
     clearCycle()
   }catch{ /* test displays the parser error */ }
   test()
 }
 $('kosStep').onclick=()=>{time+=1000;test()}
 $('kosReset').onclick=()=>{values={};clearCycle();test()}
 $('starterExample').onclick=()=>{
   if(code.value.trim()&&!confirm('Заменить программу эмуляцией УПП?'))return
   code.value='SFB(5, 3)';test()
 }
 $('logicExample').onclick=()=>{
   if(code.value.trim()&&!confirm('Заменить программу учебным примером?'))return
   code.value='// Учебный пример\nDO1 = DI1 && !DI2\nDO2 = DI2'
   test()
 }
 toggle(false)
}

// ОВЕН МВ110-224.2А, руководство, таблица Б.1. Обе группы сверху.
const mv110=(()=>{
 const names=['L/+','N/−','+24V','0V','A','B','AI2-1','AI1-1','AI2-2','AI1-2','AI2-3','AI1-3']
 const pins=names.map((s,i)=>(i+1)+' · '+s)
 const art=[['rect',-222,-72,222,72]],anchors=[]
 names.forEach((s,i)=>{
   const x=-198+i*36
   anchors.push([i<6?i:i+10,x,-72])
   art.push(['rect',x-18,-72,x+18,-28],['text',x,-61,11,0,String(i+1)],
     ['line',x-18,-51,x+18,-51],['text',x,-40,10,0,s])
 })
 ;['Питание','Выход','RS-485','Аналоговые входы'].forEach((s,i)=>{
   const x=i===3?108:-180+72*i
   art.push(['text',x,-14,11,0,s])
 })
 return {id:1,t:11,name:'A1',note:'ОВЕН МВ110-224.2А',x:0,y:0,r:0,blue:true,
   hideBase:true,showCaption:true,labels:{name:[0,20,0],note:[0,45,0]},
   left:pins.slice(0,6),right:pins.slice(6),art,anchors}
})()
// ОВЕН БП30Б-Д3-24, РЭ 2228, рис. 3.1 и 5.1
const bp30=(()=>{
 const art=[['rect',-100,-90,100,90],['text',0,-44,12,0,'24 В DC · 1,25 А'],
   ['text',0,42,12,0,'Сеть 90–264 В AC']]
 const anchors=[]
 for(const [id,x,y,s] of [[0,-75,-90,'+'],[1,-45,-90,'+'],[2,-15,-90,'−'],[3,15,-90,'−'],
   [16,45,90,'~'],[17,75,90,'~']]){
   const dy=y<0?30:-30
   anchors.push([id,x,y])
   art.push(['rect',x-15,y,x+15,y+dy],['text',x,y+dy/2,16,0,s])
 }
 return {id:1,t:11,name:'G1',note:'ОВЕН БП30Б-Д3-24',x:0,y:0,r:0,blue:true,
   hideBase:true,showCaption:true,labels:{name:[0,-14,0],note:[0,11,0]},
   left:['+24 В (1)','+24 В (2)','0 В (1)','0 В (2)'],right:['Сеть 1','Сеть 2'],art,anchors}
})()
const oniStarter={id:1,t:11,name:'UZ1',note:'ONI SFB-33-11-A-10',x:0,y:0,r:0,
 left:['R','S','T','1 · L','2 · N','3 · Пуск','8 · A','9 · B'],
 right:['U','V','W','PE','4 · Работа','5 · Работа','6 · Авария','7 · Авария'],
 program:'SFB(5, 3)'}

'use strict'
const pinTargets=[]
let pinScale=0
function nearestPin(x,y){
 let best=null,limit=10/scale
 for(const t of pinTargets){
   const dx=t.pos[0]-x,dy=t.pos[1]-y
   if(Math.abs(dx)>limit||Math.abs(dy)>limit)continue
   const d=Math.hypot(dx,dy)
   if(d<=limit){limit=d;best=t}
 }
 return best
}
function showSnap(target){
 sheet.querySelector('#snapRing')?.remove()
 if(!target?.pin)return
 const [x,y]=target.pos
 sheet.insertAdjacentHTML('beforeend','<circle id="snapRing" pointer-events="none" cx="'+x+'" cy="'+y+'" r="'+8/scale+'" stroke="#009b71" stroke-width="2" vector-effect="non-scaling-stroke" fill="#24da9833"/>')
}
let drawingMode='',route=null
const samePoint=(a,b)=>a[0]===b[0]&&a[1]===b[1]
function wirePoints(w,lookup=part){
 const [a,b,c,d,manual]=w,p=lookup(a),q=lookup(c)
 const from=terminal(p,b),to=terminal(q,d)
 if(manual?.points)return [from,...manual.points,to]
 if(a===c){
   const gap=30*(p.size??100)/100
   if(from[1]===to[1]){
     const y=from[1]+(from[1]>p.y?gap:-gap)
     return [from,[from[0],y],[to[0],y],to]
   }
   if(from[0]===to[0]){
     const x=from[0]+(from[0]>p.x?gap:-gap)
     return [from,[x,from[1]],[x,to[1]],to]
   }
 }
 const vertical=p.t===10||q.t!==10&&p.r%2
 const elbow=vertical?[from[0],to[1]]:[to[0],from[1]]
 return samePoint(from,elbow)||samePoint(to,elbow)?[from,to]:[from,elbow,to]
}
const defaultWireColor='#087b70'
function wireLabel(pts,info){
 if(!info||info.hideLabel)return ''
 const text=[info.conductor,info.section&&String(info.section).replace('.',',')+' мм²'].filter(Boolean).join(' · ')
 if(!text)return ''
 let best=0,transform=''
 for(let i=1;i<pts.length;i++){
   const [x,y]=pts[i-1],[u,v]=pts[i],len=Math.hypot(u-x,v-y)
   if(len<=best)continue
   best=len
   let angle=Math.atan2(v-y,u-x)*180/Math.PI
   if(angle>=90)angle-=180
   if(angle< -90)angle+=180
   transform='translate('+(x+u)/2+' '+(y+v)/2+') rotate('+angle+')'
 }
 if(!best)return ''
 return '<text class="wireLabel" transform="'+transform+'" y="-6" font-size="10" text-anchor="middle" fill="#263e50" stroke="white" stroke-width="2" paint-order="stroke">'+escapeText(text)+'</text>'
}
// Match the stroke of the thinnest attached symbol. Busbars remain independent.
function terminalStroke(p){
 if(!p||p.t===10)return 3
 const base=p.hideBase||p.t===11?2:[12,13].includes(p.t)?2.4:2.8
 return Math.min(3,base*(p.size??100)/100)
}
// Pair continuations at real junctions, never at geometric crossings.
function wireRuns(project,parts){
 const ends=new Map(),edges=new Map(),lengths=new Map()
 for(const w of project.wires){
   const pts=wirePoints(w,id=>parts.get(id))
   lengths.set(w,Math.max(...pts.slice(1).map(([x,y],i)=>Math.hypot(x-pts[i][0],y-pts[i][1]))))
   for(const k of [0,2]){
     const key=w[k]+','+w[k+1]
     if(!ends.has(key))ends.set(key,[])
     const [x,y]=k?pts.at(-1):pts[0]
     const q=(k?pts.slice().reverse():pts).find(([u,v])=>x!==u||y!==v)||[x,y]
     ends.get(key).push({w,id:w[k],x,y,dx:q[0]-x,dy:q[1]-y})
   }
 }
 const dots=[]
 for(const links of ends.values()){
   const {id,x,y}=links[0],node=parts.get(id)
   if(links.length>=(node.t===10?3:2))dots.push({x,y,links})
   if(node.t!==10||links.length<2)continue
   const groups=new Map()
   for(const link of links){
     const m=link.w[4]||{}
     const key=JSON.stringify([m.conductor,m.section,(m.color||defaultWireColor).toLowerCase(),!!(m.bus||m.rail),!!m.hideLabel])
     if(!groups.has(key))groups.set(key,[])
     groups.get(key).push(link)
   }
   for(const group of groups.values()){
     if(group.length<2)continue
     const directions=new Map()
     for(const a of group){
       const angle=Math.round(Math.atan2(a.dy,a.dx)*180000/Math.PI)
       const key=(angle+360000)%360000
       directions.set(key,directions.has(key)?null:a)
     }
     for(const a of group){
       const key=(Math.round(Math.atan2(a.dy,a.dx)*180000/Math.PI)+360000)%360000
       const b=group.length===2?group.find(t=>t!==a):directions.get(key)===a&&directions.get((key+180000)%360000)
       if(!b)continue
       if(!edges.has(a.w))edges.set(a.w,[])
       edges.get(a.w).push(b.w)
     }
   }
 }
 const runs=new Map(),labels=new Set()
 for(const first of project.wires){
   if(runs.has(first))continue
   const run=new Set([first])
   let longest=first
   for(const w of run){
     runs.set(w,run)
     if(lengths.get(w)>lengths.get(longest))longest=w
     for(const next of edges.get(w)||[])run.add(next)
   }
   labels.add(longest)
 }
 return {runs,labels,dots}
}
function sectionStroke(base,section){
 if(!section)return base
 // A compressed scale keeps fine wires legible and large ones below the symbol stroke.
 return base*(0.35+0.65*section/(section+1.5))
}
function drawingWeights(project){
 const parts=new Map(project.parts.map(p=>[p.id,p]))
 const incident=new Map(),widths=new Map(),nodes=new Map()
 for(const w of project.wires){
   const bus=w[4]?.bus||w[4]?.rail
   if(bus)widths.set(w,5)
   for(const id of [w[0],w[2]]){
     if(parts.get(id).t!==10)continue
     if(bus){nodes.set(id,5);continue}
     if(!incident.has(id))incident.set(id,[])
     incident.get(id).push(w)
   }
 }
 // Traverse junctions only, never cross through a component.
 for(const first of project.wires){
   if(widths.has(first))continue
   const run=new Set([first])
   let width=3
   for(const w of run)for(const id of [w[0],w[2]]){
     width=Math.min(width,terminalStroke(parts.get(id)))
     if(!incident.has(id))continue
     for(const next of incident.get(id))run.add(next)
     incident.delete(id)
   }
   for(const w of run){
     widths.set(w,sectionStroke(width,w[4]?.section))
     for(const id of [w[0],w[2]])if(parts.get(id).t===10&&!nodes.has(id))nodes.set(id,width)
   }
 }
 const {dots,labels}=wireRuns(project,parts)
 const junctions=dots.map(({x,y,links})=>{
   const radius=1.8*Math.max(...links.map(({w})=>widths.get(w)))
   return '<circle class="junction" pointer-events="none" cx="'+x+'" cy="'+y+'" r="'+radius+'" fill="#142e41"/>'
 }).join('')
 const junctionIds=new Set(dots.map(d=>d.links[0].id))
 return {widths,labels,junctions,bodyFor(p){
   return junctionIds.has(p.id)&&p.t===10&&!p.art?.length?{...p,free:true}:p
 },scaleFor(p){
   const size=(p.size??100)/100
   return p.t===10&&!p.art?.length?Math.min(size,(nodes.get(p.id)??3)/3):size
 }}
}
function wireSvg(w,lookup,active,weights){
 const width=weights.widths.get(w)
 const pts=wirePoints(w,lookup),bus=w[4]?.bus
 const color=w[4]?.color||defaultWireColor
 let svg=active?'<path fill="none" stroke="#ef7519" stroke-width="'+(width+3/scale)+'" d="M'+pts.join('L')+'"/>':''
 svg+='<path class="wireLine" fill="none" stroke="'+color+'" stroke-width="'+width+'" d="M'+pts.join('L')+'"/>'
 if(bus){
   const [x,y]=pts[0],vertical=pts[1][0]===x
   svg+='<text fill="#142e41" font-size="16" x="'+(x-(vertical?0:16))+'" y="'+(y+(vertical?-10:5))+'">'+escapeText(bus)+'</text>'
 }
 return svg+(weights.labels.has(w)?wireLabel(pts,w[4]):'')
}
function wireMarkup(w,i,clean,weights){
 const hit='<path d="M'+wirePoints(w).join('L')+'" stroke="transparent" stroke-width="14" vector-effect="non-scaling-stroke"/>'
 return '<g data-wire="'+i+'" fill="none">'+wireSvg(w,part,!clean&&wire===i,weights)+(clean?'':hit)+'</g>'
}
function wireHandles(){
 if(wire===null||!doc.wires[wire])return ''
 const w=doc.wires[wire],pts=wirePoints(w)
 return pts.map(([x,y],i)=>{
   const end=i===0||i===pts.length-1
   let html=''
   if(!end||part(w[i?2:0]).free)
     html='<circle data-bend="'+i+'" cx="'+x+'" cy="'+y+'" r="'+5/scale+'" fill="white"><title>Тяните точку. Alt + щелчок удаляет поворот</title></circle>'
   if(i){
     const [a,b]=pts[i-1]
     if(Math.hypot(x-a,y-b)*scale>26)
       html+='<rect data-segment="'+i+'" x="'+((a+x)/2-4/scale)+'" y="'+((b+y)/2-4/scale)+'" width="'+8/scale+'" height="'+8/scale+'" fill="#ffe2bd"><title>Тяните участок, Shift — добавить точку</title></rect>'
   }
   return html
 }).join('')
}
function refreshWireUI(){
 showSnap()
 $('wireTool').classList.toggle('active',drawingMode==='wire')
 $('busTool').classList.toggle('active',drawingMode==='bus')
 $('finishWire').hidden=!route||drawingMode==='bus'
 $('autoWire').hidden=wire===null||!doc.wires[wire]?.[4]?.points||!!doc.wires[wire][4].bus
 $('selectBtn').classList.toggle('active',tool===null&&!start&&!drawingMode)
 sheet.style.cursor=drawingMode?'crosshair':''
 if(wire!==null){
   $('hint').textContent='«Свойства» — тип и сечение. Тяните квадрат для сдвига участка, Shift — добавить точку. Alt + щелчок — убрать поворот.'
   $('drawing').insertAdjacentHTML('beforeend','<g id="wireHandles" stroke="#d76412" stroke-width="'+1.5/scale+'" cursor="move">'+wireHandles()+'</g>')
 }
 if(drawingMode==='bus')$('hint').textContent='Шины A B C · Укажите начало и конец первой шины. Направление — горизонталь или вертикаль. Esc — отмена.'
 if(drawingMode==='wire')$('hint').textContent=route?'Щелчок — поворот, Shift — диагональ. ПКМ — закончить здесь. Перетаскивание ПКМ — сдвиг поля. Backspace — назад. Esc — отмена.':'Укажите начало на поле, выводе или проводе. Затем щёлкайте в местах поворотов.'
 if(route)previewWire()
}
function setMode(mode){
 reset();drawingMode=mode;render()
}
$('wireTool').onclick=()=>setMode('wire')
$('busTool').onclick=()=>setMode('bus')
$('autoWire').onclick=()=>{record()
 const w=doc.wires[wire]
 delete w[4].points
 if(!Object.keys(w[4]).length)w.pop()
 render()}
$('finishWire').onclick=()=>finishWire()
function projectToWire(index,x,y){
 const pts=wirePoints(doc.wires[index])
 let best,dist=Infinity
 for(let i=1;i<pts.length;i++){
   const [a,b]=pts[i-1],dx=pts[i][0]-a,dy=pts[i][1]-b
   const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)))
   const pos=[Math.round(a+t*dx),Math.round(b+t*dy)]
   const d=Math.hypot(x-pos[0],y-pos[1])
   if(d<dist){dist=d;best={index,i,pos}}
 }
 for(const j of [0,pts.length-1])if(samePoint(best.pos,pts[j])){
   const k=j?2:0
   return {pin:doc.wires[index].slice(k,k+2),pos:pts[j]}
 }
 return best
}
// A snapped endpoint can land on the conductor even when the pointer missed its hit area.
function snappedTarget(pos){
 let found
 for(let i=0;i<doc.wires.length;i++){
   const w=doc.wires[i],pts=wirePoints(w)
   for(let j=1;j<pts.length;j++){
     const [a,b]=pts[j-1],[u,v]=pts[j],[x,y]=pos
     if(x<Math.min(a,u)||x>Math.max(a,u)||y<Math.min(b,v)||y>Math.max(b,v))continue
     if(Math.abs((x-a)*(v-b)-(y-b)*(u-a))>1e-7)continue
     const target=samePoint(pos,pts[0])?{pos,pin:w.slice(0,2)}:
       samePoint(pos,pts.at(-1))?{pos,pin:w.slice(2,4)}:{pos,index:i,i:j}
     if(found&&!(found.pin&&target.pin&&samePoint(found.pin,target.pin)))return null
     found=target
     break
   }
 }
 return found
}
function routeTarget(e,x,y){
 const pos=[snap(x),snap(y)]
 if(drawingMode!=='bus'&&!e.altKey){
   const near=nearestPin(x,y)
   if(near)return {...near}
   const w=e.target.closest('[data-wire]')
   if(w)return projectToWire(+w.dataset.wire,x,y)
 }
 if(route&&(!e.shiftKey||drawingMode==='bus')){
   const [a,b]=route.points.at(-1)
   if(Math.abs(x-a)>=Math.abs(y-b))pos[1]=b
   else pos[0]=a
 }
 return {pos,detached:e.altKey}
}
function busSet(a,b){
 const vertical=a[0]===b[0]
 return ['A','B','C'].map((bus,i)=>{
   const offset=([x,y])=>[x+(vertical?40*i:0),y+(vertical?0:40*i)]
   return {bus,from:offset(a),to:offset(b)}
 })
}
function previewWire(target){
 sheet.querySelector('#wirePreview')?.remove()
 if(!route)return
 const pts=route.points,last=target?.pos||pts.at(-1)
 const prev=pts.at(-1)
 const elbow=target&&!target.diagonal&&(target.pin||target.index!==undefined)&&last[0]!==prev[0]&&last[1]!==prev[1]?[[last[0],prev[1]]]:[]
 const paths=drawingMode==='bus'?busSet(pts[0],last).map(s=>[s.from,s.to]):[[...pts,...elbow,last]]
 const pinWidth=t=>t?.pin?terminalStroke(part(t.pin[0])):3
 const width=drawingMode==='bus'?5:Math.min(pinWidth(route.from),pinWidth(target))
 sheet.insertAdjacentHTML('beforeend','<g id="wirePreview" pointer-events="none" fill="none" stroke="#e4731e" stroke-width="'+width+'">'+
   paths.map(p=>'<path d="M'+p.join('L')+'"/>').join('')+'<circle cx="'+last[0]+'" cy="'+last[1]+'" r="'+4/scale+'"/></g>')
}
function wireClick(e,x,y){
 const t=routeTarget(e,x,y)
 t.diagonal=e.shiftKey
 if(!route){
   route={from:t,points:[t.pos]};render();return
 }
 if(drawingMode==='bus'||t.pin||t.index!==undefined)return finishWire(t)
 if(samePoint(t.pos,route.points.at(-1)))return finishWire()
 if(route.points.length>=130)return alert('Не более 128 поворотов')
 route.detached=t.detached;route.points.push(t.pos);previewWire()
}
function finishWire(target){
 if(!route)return
 const {from,points}=route
 let end=target||{pos:points.at(-1),detached:route.detached}
 if(drawingMode!=='bus'&&!end.detached&&!end.pin&&end.index===undefined){
   const snapped=snappedTarget(end.pos)
   if(snapped)end={...end,...snapped}
 }
 if(samePoint(from.pos,end.pos))return
 if(from.index!==undefined&&from.index===end.index)return alert('Обе точки на одном проводнике')
 const next=structuredClone(doc)
 let id=Math.max(-1,...next.parts.map(p=>p.id))
 function endpoint(t){
   if(t.pin)return t.pin
   const [x,y]=t.pos,node={id:++id,x:Math.round(x),y:Math.round(y),t:10,r:0,name:'',note:''}
   next.parts.push(node)
   if(t.index===undefined)node.free=true
   else{
     const w=next.wires[t.index],pts=wirePoints(w)
     const left={points:pts.slice(1,t.i).filter(p=>!samePoint(p,t.pos))}
     if(w[4]?.bus)left.bus=w[4].bus
     const right={points:pts.slice(t.i,-1).filter(p=>!samePoint(p,t.pos))}
     for(const key of ['conductor','section','color','hideLabel'])if(w[4]?.[key]!==undefined)left[key]=right[key]=w[4][key]
     if(left.bus||w[4]?.rail)right.rail=true
     if(w[4]?.rail)left.rail=true
     next.wires[t.index]=[w[0],w[1],id,0,left]
     next.wires.push([id,0,w[2],w[3],right])
   }
   return [id,0]
 }
 if(drawingMode==='bus'){
   for(const s of busSet(from.pos,end.pos))
     next.wires.push([...endpoint({pos:s.from}),...endpoint({pos:s.to}),{points:[],bus:s.bus}])
 }else{
   const bends=points.slice(1)
   if(bends.length&&samePoint(bends.at(-1),end.pos))bends.pop()
   const last=bends.at(-1)||from.pos
   if(target&&!target.diagonal&&last[0]!==end.pos[0]&&last[1]!==end.pos[1])bends.push([end.pos[0],last[1]])
   const a=endpoint(from),b=endpoint(end)
   next.wires.push([...a,...b,...(a[0]===b[0]&&!bends.length&&!target?.diagonal?[]:[{points:bends}])])
 }
 try{Model.validate(next)}catch(err){return alert(err.message)}
 record();doc=next;reset()
}

function wireDragStart(e,x,y){
 const {bend,segment}=e.target.dataset
 if(bend===undefined&&segment===undefined)return false
 const w=doc.wires[wire],pts=wirePoints(w),i=+(bend??segment)
 const node=bend!==undefined&&(i===0||i===pts.length-1)?part(w[i?2:0]):null
 if(e.altKey&&bend!==undefined&&!node){
   record();pts.splice(i,1);w[4]={...w[4],points:pts.slice(1,-1)};render();return true
 }
 sheet.setPointerCapture(e.pointerId)
 drag={wireEdit:true,old:snapshot(),x,y,i,node,pts,segment:segment!==undefined,insert:e.shiftKey}
 return true
}
function wireDragMove(x,y){
 const {i,node,pts,segment,insert}=drag,w=doc.wires[wire]
 const dx=snap(x-drag.x),dy=snap(y-drag.y)
 const next=pts.map(p=>[...p])
 if(node){node.x=pts[i][0]+dx;node.y=pts[i][1]+dy}
 else{
   if(!segment)next[i]=[pts[i][0]+dx,pts[i][1]+dy]
   else{
     const [a,b]=pts[i-1],[u,v]=pts[i]
     if(insert||a!==u&&b!==v)next.splice(i,0,[snap(x),snap(y)])
     else{
       const p=a===u?[a+dx,b]:[a,b+dy],q=a===u?[u+dx,v]:[u,v+dy]
       next.splice(i-1,2,...(i===1?[pts[0]]:[]),p,q,...(i===pts.length-1?[pts[i]]:[]))
     }
   }
   const bends=next.slice(1,-1).filter((p,j)=>!samePoint(p,next[j])&&!samePoint(p,next.at(-1)))
   if(bends.length>128)return
   w[4]={...w[4],points:bends}
 }
 render()
}
function clearFreeEnds(){
 const used=new Set(doc.wires.flatMap(w=>[w[0],w[2]]))
 doc.parts=doc.parts.filter(p=>!p.free||used.has(p.id))
}

$('defaultWireColor').onclick=()=>$('wireColor').value=defaultWireColor
function openWireProps(){
 const info=doc.wires[wire][4]
 $('wireColor').value=info?.color||defaultWireColor
 $('showWireLabel').checked=!info?.hideLabel
 $('conductor').value=info?.conductor||''
 $('sectionMm').value=String(info?.section??'').replace('.',',')
 $('wireProps').showModal()
}
$('cancelWire').onclick=()=>$('wireProps').close()
$('wireProps').querySelector('form').onsubmit=e=>{
 const w=doc.wires[wire],info={...w[4]}
 const type=$('conductor').value.trim(),s=$('sectionMm').value.trim().replace(',','.')
 if(s&&(!/^\d+(\.\d+)?$/.test(s)||Number(s)<=0)){
   e.preventDefault();alert('Укажите положительное сечение в мм²');return
 }
 if($('wireColor').value!==defaultWireColor)info.color=$('wireColor').value
 else delete info.color
 if(type)info.conductor=type
 else delete info.conductor
 if(s)info.section=Number(s)
 else delete info.section
 if((type||s)&&!$('showWireLabel').checked)info.hideLabel=true
 else delete info.hideLabel
 record()
 const {runs}=wireRuns(doc,new Map(doc.parts.map(p=>[p.id,p])))
 for(const segment of runs.get(w)){
   const meta={...segment[4]}
   for(const key of ['color','conductor','section','hideLabel']){
     if(info[key]===undefined)delete meta[key]
     else meta[key]=info[key]
   }
   if(Object.keys(meta).length)segment[4]=meta
   else segment.length=4
 }
 render()
}

// Remove a redundant junction without changing the route of either run.
function joinAt(node,links){
 const id=node.id
 let [a,b]=links
 if(b[4]?.bus||a[0]===id&&b[2]===id)[a,b]=[b,a]
 const left=a[4]||{},right=b[4]||{}
 if((left.color||defaultWireColor).toLowerCase()!==(right.color||defaultWireColor).toLowerCase()||
    left.conductor!==right.conductor||left.section!==right.section||
    !!(left.bus||left.rail)!==!!(right.bus||right.rail)||right.bus||
    left.bus&&a[0]===id)return false
 const first=a[0]===id?a.slice(2,4):a.slice(0,2)
 const last=b[0]===id?b.slice(2,4):b.slice(0,2)
 const key=Model.wireKey([...first,...last])
 if(samePoint(first,last)||doc.wires.some(w=>Model.wireKey(w)===key))return false
 const before=wirePoints(a),after=wirePoints(b)
 if(a[0]===id)before.reverse()
 if(b[2]===id)after.reverse()
 const [x,y]=before.at(-2),[u,v]=after[1]
 const dx=node.x-x,dy=node.y-y,s=u-node.x,t=v-node.y
 const straight=Math.abs(dx*t-dy*s)<1e-7&&dx*s+dy*t>=0
 const points=before.slice(1,-1)
 if(!straight)points.push([node.x,node.y])
 points.push(...after.slice(1,-1))
 if(points.length>128)return false
 doc.wires[doc.wires.indexOf(a)]=[...first,...last,{...left,points}]
 doc.wires.splice(doc.wires.indexOf(b),1)
 doc.parts.splice(doc.parts.indexOf(node),1)
 return true
}
function cleanupJunctions(removed){
 const affected=new Set(removed.flatMap(w=>[w[0],w[2]]))
 for(const id of affected){
   const p=part(id)
   if(!p||p.t!==10||p.name||p.note||p.art?.length||p.anchors?.length)continue
   const links=doc.wires.filter(w=>w[0]===id||w[2]===id)
   if(!links.length)doc.parts.splice(doc.parts.indexOf(p),1)
   else if(links.length===1||links.length===2&&!joinAt(p,links)){
     delete p.anchors
     p.free=true
   }
 }
 clearFreeEnds()
}

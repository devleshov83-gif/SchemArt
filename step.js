// Orthographic projection in millimetres. Axes are signed, one-based.
function stepProjection(meshes,side=0,turn=0,resolution=640){
 let [u,v,z]=[[1,-2,3],[-1,-2,-3],[1,-3,-2],[-1,-3,2],[2,-3,1],[-2,-3,-1]][side]
 for(let i=0;i<turn;i++) [u,v]=[-v,u]
 const xyz=[u,v,z],lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
 const points=meshes.map(m=>{
   const a=m.attributes.position.array,b=new Float64Array(a.length)
   for(let i=0;i<a.length;i+=3)for(let k=0;k<3;k++){
     const n=xyz[k],value=Math.sign(n)*a[i+Math.abs(n)-1]
     lo[k]=Math.min(lo[k],value);hi[k]=Math.max(hi[k],value);b[i+k]=value
   }
   return b
 })
 const size=hi.map((n,k)=>n-lo[k])
 if(!size.every(Number.isFinite)||Math.min(size[0],size[1])<=0)throw Error('Пустая проекция')
 const scale=resolution/Math.max(size[0],size[1])
 const w=Math.ceil(size[0]*scale),h=Math.ceil(size[1]*scale)
 const depth=new Float64Array(w*h).fill(-Infinity),rgba=new Uint8ClampedArray(w*h*4)
 const owner=new Int32Array(w*h)
 meshes.forEach((m,mi)=>{
   const a=points[mi],indices=m.index.array,faces=m.brep_faces||[]
   let face=0
   for(let i=0;i<a.length;i++)a[i]=(a[i]-lo[i%3])*scale
   for(let i=0;i<indices.length;i+=3){
     while(face<faces.length&&faces[face].last<i/3)face++
     const rgb=faces[face]?.color||m.color||[.78,.82,.85]
     const A=indices[i]*3,B=indices[i+1]*3,C=indices[i+2]*3
     const x=a[A],y=a[A+1],d=a[A+2],bx=a[B]-x,by=a[B+1]-y,bd=a[B+2]-d,cx=a[C]-x,cy=a[C+1]-y,cd=a[C+2]-d
     const det=bx*cy-cx*by
     if(Math.abs(det)<1e-10)continue
     const nx=(by*cd-bd*cy)/det,ny=(bd*cx-bx*cd)/det
     const shade=255*(.56+.44*Math.max(0,(.94-.2*nx-.28*ny)/Math.hypot(nx,ny,1)))
     const x1=Math.min(w,Math.ceil(x+Math.max(0,bx,cx))),y1=Math.min(h,Math.ceil(y+Math.max(0,by,cy)))
     const x0=Math.max(0,Math.floor(x+Math.min(0,bx,cx)))
     for(let j=Math.max(0,Math.floor(y+Math.min(0,by,cy)));j<y1;j++)for(let k=x0;k<x1;k++){
       const s=((k+.5-x)*cy-(j+.5-y)*cx)/det,t=((j+.5-y)*bx-(k+.5-x)*by)/det
       if(s< -1e-8||t< -1e-8||s+t>1.00000001)continue
       const p=j*w+k,q=d+s*bd+t*cd
       if(q<depth[p])continue
       depth[p]=q;owner[p]=mi
       for(let ch=0;ch<3;ch++)rgba[4*p+ch]=shade*rgb[ch]
       rgba[4*p+3]=255
     }
   }
 })
 for(let p=0;p<depth.length;p++){
   if(!Number.isFinite(depth[p]))continue
   if(!p||p%w===0||p%w===w-1||p<w||p>=depth.length-w||
     [p-1,p+1,p-w,p+w].some(k=>owner[k]!==owner[p]||Math.abs(depth[k]-depth[p])>1.8)){
     for(let i=0;i<3;i++)rgba[p*4+i]*=.46
   }
 }
 return {w,h,rgba,size:size.map(x=>Math.round(x*1000)/1000)}
}
if(typeof module!=='undefined')module.exports=stepProjection

let stepRuntime
function loadStepRuntime(){
 if(!stepRuntime)stepRuntime=new Promise((resolve,reject)=>{
   const script=document.createElement('script')
   script.src='occt-local.js'
   script.onload=()=>resolve()
   script.onerror=()=>{stepRuntime=null;reject(Error('Не найден локальный модуль STEP'))}
   document.head.append(script)
 })
 return stepRuntime
}
function stepWorker(){
 let meshes
 onmessage=async({data})=>{
   try{
     if(data.bytes){
       const api=await occtimportjs({wasmBinary:data.wasm})
       const result=api.ReadStepFile(new Uint8Array(data.bytes),{linearUnit:'millimeter'})
       if(!result.success||!result.meshes?.length)throw Error('Нет читаемой геометрии STEP')
       meshes=result.meshes
     }
     const frame=stepProjection(meshes,data.side,data.turn)
     postMessage(frame,[frame.rgba.buffer])
   }catch(e){postMessage({error:e.message||'Ошибка чтения STEP'})}
 }
}
function importStep(name,apply){
 const file=document.createElement('input')
 file.type='file';file.accept='.step,.stp'
 file.onchange=async()=>{
   const src=file.files[0]
   if(!src)return
   if(src.size>32*1024*1024)return alert('Откройте STEP до 32 МБ')
   const dialog=document.createElement('dialog')
   dialog.id='stepDialog'
   dialog.innerHTML=`<h2></h2><p>Чтение STEP…</p><canvas hidden></canvas>
   <div class="actions"><select disabled aria-label="Сторона модели">
   ${['Спереди (+Z)','Сзади (−Z)','Со стороны −Y','Со стороны +Y','Справа (+X)','Слева (−X)'].map(t=>'<option>'+t+'</option>').join('')}</select>
   <button disabled>↻ 90°</button><button disabled class="primary">Применить фасад</button><button>Отмена</button></div>
   <small>Ширина и высота округляются вверх до мм. Проверьте ориентацию и габариты.</small>`
   document.body.append(dialog)
   dialog.querySelector('h2').textContent='Фасад · '+name
   const canvas=dialog.querySelector('canvas'),status=dialog.querySelector('p'),side=dialog.querySelector('select')
   const [rotate,accept,cancel]=dialog.querySelectorAll('button')
   let turn=0,worker,url,timer,face
   function cleanup(){
     clearTimeout(timer);worker?.terminate()
     if(url)URL.revokeObjectURL(url)
   }
   function fail(message){cleanup();status.textContent=message;side.disabled=rotate.disabled=accept.disabled=true}
   cancel.onclick=()=>dialog.close()
   dialog.onclose=()=>{cleanup();dialog.remove()}
   dialog.showModal()
   try{
     const [bytes]=await Promise.all([src.arrayBuffer(),loadStepRuntime()])
     if(!dialog.open)return
     url=URL.createObjectURL(new Blob([occtSource,'\n;',stepProjection.toString(),'\n;(',stepWorker.toString(),')()'],{type:'text/javascript'}))
     worker=new Worker(url)
     worker.onerror=()=>fail('Не удалось запустить обработку STEP')
     function request(extra={}){
       side.disabled=rotate.disabled=accept.disabled=true
       timer=setTimeout(()=>fail('Превышено время обработки STEP'),90000)
       worker.postMessage({side:side.selectedIndex,turn,...extra})
     }
     worker.onmessage=({data})=>{
       clearTimeout(timer)
       if(data.error)return fail(data.error)
       const {size,w,h,rgba}=data
       canvas.width=w;canvas.height=h
       canvas.getContext('2d').putImageData(new ImageData(rgba,w,h),0,0)
       canvas.hidden=false
       face={size,png:canvas.toDataURL('image/png').split(',')[1]}
       status.textContent='Ш × В × Г · '+size.join(' × ')+' мм'
       side.disabled=rotate.disabled=accept.disabled=false
       if(face.png.length>700000){accept.disabled=true;status.textContent+=' · Слишком сложная проекция'}
     }
     side.onchange=()=>{turn=0;request()}
     rotate.onclick=()=>{turn=(turn+1)%4;request()}
     accept.onclick=()=>{
       try{apply(face);dialog.close()}catch(e){status.textContent=e.message}
     }
     request({bytes,wasm:Uint8Array.from(atob(occtBinary),c=>c.charCodeAt(0))})
   }catch(e){fail(e.message)}
 }
 file.click()
}
function isBp30(p){
 return p?.t===11&&[p.note,p.model].some(s=>/^(?:ОВЕН\s+)?БП30Б-Д3-24$/i.test(s?.trim()))
}
function faceUrl(face){
 return face===bp30Face?bp30Face.url:'data:image/png;base64,'+face.png
}
function mountFace(part,project){
 return part.facade||project.models.find(m=>m.id===part.model)?.facade||
   (isBp30(part)?bp30Face:null)||
   (part.t===11&&/\bSFB-33-11-A-10(?![A-Z0-9-])/i.test([part.note,part.model].join(' '))?oniFace:null)||
   (part.t===11&&/кос[ -]?мастер/i.test(part.note+' '+(part.model||''))?kosFace:null)||
   (part.t===11&&/[мm][вb]110-224[.]2[аa](?![а-яa-z0-9])/i.test(part.note+' '+(part.model||''))?mv110Face:null)
}
function setProjectFace(name,model,face){
 const next=structuredClone(doc)
 const width=Math.ceil(face.size[0]),height=Math.ceil(face.size[1])
 if(model){
   const entry=next.models.find(m=>m.id===name)
   entry.facade=face;entry.width=width
 }else{
   for(const p of next.parts)if(p.name===name&&p.t!==14&&!Model.isGround(p.t)&&p.t!==10)p.facade=face
 }
 for(const pos of next.layout){
   const match=next.parts.find(p=>p.name===pos.name&&p.t!==14&&!Model.isGround(p.t)&&p.t!==10)
   if(model?match?.model===name&&!match.facade:pos.name===name)Object.assign(pos,{width,height})
 }
 Model.validate(next)
 if(new Blob([JSON.stringify(next,null,2)]).size>5000000)throw Error('Размер проекта превысит 5 МБ')
 record();doc=next;reset()
}

'use strict'
const menu=$('fileMenu')
menu.addEventListener('click',e=>{if(e.target.closest('button'))menu.open=false})
document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))menu.open=false})
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu.open=false})
$('recent').onclick=()=>showDrafts()
$('saveMenu').onclick=()=>$('save').click()
$('save').onclick=()=>saveProject(false)
$('saveAs').onclick=()=>saveProject(true)

async function saveProject(as){
 const target=draft,data=snapshot(),ext='schemart.json'
 if(!as&&(!nativeInvoke||target.handle==null)){
   if(saveDraft())draftButton.textContent='Проекты · Сохранено локально · Для файла выберите «Сохранить как…»'
   return
 }
 if(!nativeInvoke)return download(data,ext,'application/json')
 try{
   const handle=await nativeInvoke('save_file',{title:doc.title,ext,data,handle:as?null:target.handle??null})
   if(handle!=null){
     target.handle=handle
     if(target===draft&&data===snapshot()){
       saveDraft()
       draftButton.textContent='Проекты · Сохранено в файл'
     }
   }
 }catch(err){alert('Ошибка сохранения. '+err)}
}

// Measure independently of the live canvas, including rotated text and user artwork.
function projectImage(project,process){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 const parts=new Map(project.parts.map(p=>[p.id,p]))
 const weights=drawingWeights(project)
 const wires=project.wires.map(w=>wireSvg(w,id=>parts.get(id),false,weights))
 const bodies=project.parts.map(p=>'<g color="#142e41" transform="translate('+p.x+' '+p.y+') scale('+weights.scaleFor(p)+')">'+symbolBody(weights.bodyFor(p),false,true,true)+'</g>')
 svg.innerHTML='<g font-family="Arial,sans-serif" fill="#142e41" text-anchor="middle" stroke-linecap="round">'+wires.join('')+bodies.join('')+project.parts.map(p=>captionSvg(p)).join('')+weights.junctions+'</g>'
 const holder=document.createElement('div')
 holder.style.cssText='position:fixed;left:-10000px;top:0;visibility:hidden'
 holder.append(svg);document.body.append(holder)
 try{
   const {x,y,width,height}=svg.firstChild.getBBox()
   svg.setAttribute('viewBox',[x-20,y-20,width+40,height+40].join(' '))
   return process?process(svg):svg
 }finally{holder.remove()}
}

function binary64(bytes){
 let s=''
 for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768))
 return btoa(s)
}

// Single-page PDF with a high-resolution JPEG and byte offsets for the xref table.
function pdfImage(canvas){
 const {width:w,height:h}=canvas
 const jpg=atob(canvas.toDataURL('image/jpeg',.98).split(',')[1])
 const k=842/Math.max(w,h),size=(w*k).toFixed(3)+' 0 0 '+(h*k).toFixed(3)
 const paint='q '+size+' 0 0 cm /Image1 Do Q\n'
 const objects=[
   '<< /Type /Catalog /Pages 2 0 R >>',
   '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
   '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+(w*k).toFixed(3)+' '+(h*k).toFixed(3)+'] /Resources << /XObject << /Image1 4 0 R >> >> /Contents 5 0 R >>',
   '<< /Type /XObject /Subtype /Image /Width '+w+' /Height '+h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n'+jpg+'\nendstream',
   '<< /Length '+paint.length+' >>\nstream\n'+paint+'endstream'
 ]
 let out='%PDF-1.4\n%âãÏÓ\n',xref='xref\n0 6\n0000000000 65535 f \n'
 objects.forEach((s,i)=>{
   xref+=String(out.length).padStart(10,'0')+' 00000 n \n'
   out+=(i+1)+' 0 obj\n'+s+'\nendobj\n'
 })
 out+=xref+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+out.length+'\n%%EOF\n'
 return Uint8Array.from(out,c=>c.charCodeAt(0))
}

async function raster(svg,ext){
 const box=svg.viewBox.baseVal,scale=4096/Math.max(box.width,box.height)
 const canvas=document.createElement('canvas')
 canvas.width=Math.ceil(box.width*scale);canvas.height=Math.ceil(box.height*scale)
 svg.setAttribute('width',canvas.width);svg.setAttribute('height',canvas.height)
 const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}))
 try{
   const img=new Image()
   img.src=url;await img.decode()
   const ctx=canvas.getContext('2d')
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0)
   if(ext==='pdf')return pdfImage(canvas)
   const blob=await new Promise(resolve=>canvas.toBlob(resolve))
   return new Uint8Array(await blob.arrayBuffer())
 }finally{URL.revokeObjectURL(url)}
}

async function exportDrawing(ext){
 const title=doc.title
 try{
   const binary=ext==='pdf'||ext==='png'
   const data=ext==='dxf'?projectImage(doc,dxfDrawing):binary?await raster(projectImage(doc),ext):
     new XMLSerializer().serializeToString(projectImage(doc))
   if(nativeInvoke)await nativeInvoke('save_file',{title,ext,data:binary?binary64(data):data})
   else download(data,ext,{svg:'image/svg+xml',pdf:'application/pdf',png:'image/png',dxf:'image/vnd.dxf'}[ext],title)
 }catch(err){alert('Не удалось экспортировать схему. '+err)}
}
for(const ext of ['pdf','png','dxf','svg'])$(ext==='svg'?'exportBtn':ext+'Btn').onclick=()=>exportDrawing(ext)

// SchemArt paths start each subpath with absolute M. Keep corners exact,
// approximating curved subpaths and ellipses with short segments.
function dxfDrawing(svg){
 const lines=[]
 const put=(...items)=>lines.push(...items)
 const num=x=>Number(x.toFixed(5)).toString()
 const inv=svg.getScreenCTM().inverse()
 put(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1021',0,'ENDSEC',0,'SECTION',2,'ENTITIES')
 for(const el of svg.querySelectorAll('path,rect,circle,ellipse,text')){
   const m=inv.multiply(el.getScreenCTM())
   const point=(x,y)=>new DOMPoint(x,y).matrixTransform(m)
   const val=k=>Number(el.getAttribute(k))
   const color=el.classList.contains('ledLens')?[420,parseInt(el.getAttribute('fill').slice(1),16)]:el.classList.contains('wireLine')?[420,parseInt(el.getAttribute('stroke').slice(1),16)]:[]
   const start=type=>put(0,type,100,'AcDbEntity',8,'0',...color,100,'AcDb'+type[0]+type.slice(1).toLowerCase())
   function segment(a,b){
     const p=point(a.x,a.y),q=point(b.x,b.y)
     if(Math.hypot(p.x-q.x,p.y-q.y)<.00001)return
     start('LINE');put(10,num(p.x),20,num(-p.y),30,0,11,num(q.x),21,num(-q.y),31,0)
   }
   if(el.localName==='text'){
     const s=el.textContent.replace(/[\r\n]/g,' ')
     if(!s.trim())continue
     const b=el.getBBox(),p=point(b.x+b.width/2,b.y+b.height/2)
     start('TEXT')
     put(10,num(p.x),20,num(-p.y),30,0,40,num(val('font-size')*.74*Math.hypot(m.a,m.b)),1,s,
       50,num(-Math.atan2(m.b,m.a)*180/Math.PI),72,1,11,num(p.x),21,num(-p.y),31,0,100,'AcDbText',73,2)
   }else if(el.localName==='rect'){
     if(!el.hasAttribute('stroke'))continue
     const x=val('x'),y=val('y'),u=x+val('width'),v=y+val('height')
     const corners=[{x,y},{x:u,y},{x:u,y:v},{x,y:v}]
     corners.forEach((p,i)=>segment(p,corners[(i+1)%4]))
   }else if(el.localName==='circle'){
     const p=point(val('cx'),val('cy'))
     start('CIRCLE');put(10,num(p.x),20,num(-p.y),30,0,40,num(val('r')*Math.hypot(m.a,m.b)))
   }else if(el.localName==='ellipse'){
     sample(el,64)
   }else for(const sub of el.getAttribute('d').split('M').slice(1)){
     if(/[Aa]/.test(sub)){
       const path=el.cloneNode()
       path.setAttribute('d','M'+sub)
       sample(path,Math.max(48,Math.ceil(path.getTotalLength())))
       continue
     }
     const tokens=sub.match(/[LHVZlhvz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)
     const first={x:+tokens.shift(),y:+tokens.shift()}
     let p=first,cmd='L'
     while(tokens.length){
       if(isNaN(tokens[0]))cmd=tokens.shift()
       const rel=cmd===cmd.toLowerCase(),kind=cmd.toUpperCase()
       const q=kind==='Z'?first:{
         x:kind==='V'?p.x:+tokens.shift()+(rel?p.x:0),
         y:kind==='H'?p.y:+tokens.shift()+(rel?p.y:0)}
       segment(p,q);p=q
       if(kind==='Z')break
     }
   }
   function sample(path,count){
     const len=path.getTotalLength()
     let p=path.getPointAtLength(0)
     for(let i=1;i<=count;i++){
       const q=path.getPointAtLength(len*i/count)
       segment(p,q);p=q
     }
   }
 }
 put(0,'ENDSEC',0,'EOF')
 return lines.join('\r\n')+'\r\n'
}

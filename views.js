const DEMO={
  "version": 1,
  "commands": [
    {"op":"model","value":{"id":"Демо-реле 18","t":4,"width":18}},
    {"op":"symbol","value":{"id":100,"t":4,"name":"K2","model":"Демо-реле 18","note":"Катушка","x":430,"y":110,"r":0}},
    {"op":"symbol","value":{"id":101,"t":2,"name":"K2","model":"Демо-реле 18","note":"Контакт","x":650,"y":110,"r":0}},
    {"op":"place","value":{"name":"K2","row":0,"x":40}}
  ]
}
const panel=$('panel')
const tabs=[...$('tabs').children]
tabs.forEach((b,i)=>b.onclick=()=>{tab=i;pick=null;reset()})
function renderPanel(){
 tabs.forEach((b,i)=>b.classList.toggle('active',i===tab))
 document.querySelector('main').hidden=!tab?false:true
 panel.hidden=!tab
 document.querySelector('footer').hidden=!!tab
 for(const id of ['selectBtn','edit','rotate','removeBtn','zoom','fit','plus','exportBtn'])$(id).hidden=!!tab
 if(!tab)return
 panel.innerHTML='<article></article>'
 const area=panel.firstChild
 ;[null,cabinet,catalog,bom,assistantView][tab](area)
}
function commitBatch(commands){
 try{
   const next=Model.apply(doc,{version:1,commands})
   record();doc=next;pick=null;reset()
 }catch(e){alert(e.message)}
}
function cabinet(area){
 const items=[...Model.devices(doc).values()]
 const free=items.filter(i=>!doc.layout.some(l=>l.name===i.name))
 if(!items.some(i=>i.name===pick))pick=null
 area.innerHTML='<h2>Монтажная панель</h2><p>Три DIN-рейки по 400 мм. Выберите устройство, затем нажмите на рейку. Для переноса выберите установленное устройство. Габариты базовых моделей условные.</p><div id="tray"></div><div style="overflow:auto"><svg viewBox="0 0 920 500" id="board"></svg></div>'
 const tray=$('tray')
 tray.textContent='Осталось разместить · '+free.length+'  '
 function choose(name){pick=pick===name?null:name;renderPanel()}
 for(const item of free){
   const b=document.createElement('button')
   b.textContent=item.name+' · '+item.width+' мм'
   b.classList.toggle('active',item.name===pick)
   b.onclick=()=>choose(item.name)
   tray.append(b)
 }
 if(pick && !free.some(i=>i.name===pick)){
   const b=document.createElement('button')
   b.textContent='Снять '+pick
   b.onclick=()=>{record();doc.layout=doc.layout.filter(l=>l.name!==pick);pick=null;render()}
   tray.append(b)
 }
 const board=$('board')
 board.innerHTML=`<defs><pattern id="holes" width="48" height="70" patternUnits="userSpaceOnUse"><rect x="7" y="29" width="28" height="12" rx="6" fill="#eaf0f3" stroke="#718291"/></pattern></defs>
 <rect width="920" height="500" fill="#e7edf1" rx="10"/>`+
 [0,1,2].map(row=>`<g transform="translate(60 ${60+row*155})" data-row="${row}" style="cursor:crosshair">
 <text x="-40" y="40" fill="#445b71">0${row+1}</text>
 <rect width="800" height="70" fill="#aebbc4" stroke="#657380"/>
 <rect width="800" y="10" height="50" fill="url(#holes)" stroke="#657380"/>
 </g>`).join('')+
 doc.layout.map((pos,k)=>{
   const item=items.find(i=>i.name===pos.name), w=item.width*2
   return `<g data-device="${k}" transform="translate(${60+2*pos.x} ${35+155*pos.row})">
   <title>${escapeText(pos.name)} · ${item.width} мм</title>
   <rect width="${w}" height="120" rx="2" fill="#fff" stroke="${pick===pos.name?'#00a67d':'#536677'}" stroke-width="${pick===pos.name?3:1}"/>
   <rect y="27" width="${w}" height="6" fill="${item.t===4?'#0c9585':'#397bbe'}"/>
   <rect x="${w*.16}" y="64" width="${w*.68}" height="24" rx="2" fill="#284254"/>
   <text x="${w/2}" y="53" font-size="${Math.min(14,w*1.35/pos.name.length)}" text-anchor="middle">${escapeText(pos.name)}</text>
   ${[13,105].map(y=>`<circle cx="${w/2}" cy="${y}" r="${Math.min(6,w*.34)}" fill="#95a7b3"/>`).join('')}</g>`
 }).join('')
 board.onclick=e=>{
   const device=e.target.closest('[data-device]'),rail=e.target.closest('[data-row]')
   if(device)return choose(doc.layout[+device.dataset.device].name)
   if(!rail||!pick)return
   const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(rail.getScreenCTM().inverse())
   const x=Math.max(0,Math.min(400-items.find(i=>i.name===pick).width,Math.floor(pt.x/2)))
   commitBatch([{op:'place',value:{name:pick,row:+rail.dataset.row,x}}])
 }
}
function catalog(area){
 area.innerHTML=`<h2>Модели проекта</h2><p>Создайте модель на основе готового символа. На схеме выберите элемент и откройте «Свойства», чтобы назначить модель. Ширину возьмите из паспорта устройства.</p>
 <form><label>Модель или артикул<input id="modelId" required maxlength="48"></label>
 <label>Символ<select id="type">${symbols.slice(0,10).map(([name],i)=>`<option value="${i}">${name}</option>`).join('')}</select></label>
 <label>Ширина, мм<input id="widthMm" type="number" min="1" max="400" required></label><button>Добавить</button></form>
 <table><tr><th>Модель</th><th>Символ</th><th>Ширина</th></tr>${doc.models.map(m=>`<tr><td>${escapeText(m.id)}</td><td>${symbols[m.t][0]}</td><td>${m.width} мм</td></tr>`).join('')}</table>
 <p>Передать библиотеку можно через JSON. В другом проекте вставьте файл во вкладке «ИИ · JSON».</p><button id="librarySave">Скачать библиотеку</button>`
 $('librarySave').disabled=!doc.models.length
 $('librarySave').onclick=()=>download(JSON.stringify({version:1,commands:doc.models.map(value=>({op:'model',value}))},null,2),'library.json','application/json')
 area.querySelector('form').onsubmit=e=>{
   e.preventDefault()
   commitBatch([{op:'model',value:{id:$('modelId').value.trim(),t:+$('type').value,width:+$('widthMm').value}}])
 }
}
function bom(area){
 const items=[...Model.devices(doc).values()]
 area.innerHTML=`<h2>Спецификация · ${items.length} шт.</h2><table>
 <tr><th>Поз.</th><th>Устройство</th><th>Модель</th><th>Символов</th><th>Рейка</th></tr>
 ${items.map(i=>{
   const l=doc.layout.find(l=>l.name===i.name)
   return `<tr><td>${escapeText(i.name)}</td><td>${symbols[i.t][0]}${i.t===4&&!i.coil?' (нет катушки)':''}</td><td>${escapeText(i.model||'Базовая')}</td><td>${i.count}</td><td>${l?l.row+1+' · '+l.x+' мм':'—'}</td></tr>`
 }).join('')}</table><p>Каждая строка соответствует одному устройству. Узлы соединений исключены. Катушки и контакты с одинаковым обозначением объединены.</p>`
}
let draft=JSON.stringify(DEMO,null,2)
function assistantView(area){
 area.innerHTML=`<h2>Импорт команд ИИ</h2><p>Вставьте пакет JSON от внешнего помощника или содержимое файла библиотеки. Проверка выполняется на компьютере. Проект не отправляется в сеть.</p>
 <textarea id="batch" aria-label="Команды JSON" spellcheck="false"></textarea>
 <button id="previewBatch">Проверить</button><button id="applyBatch" disabled>Применить</button>
 <pre id="changes"></pre>`
 const input=$('batch'),apply=$('applyBatch'),out=$('changes')
 input.value=draft
 input.oninput=()=>{draft=input.value;apply.disabled=true;out.textContent=''}
 $('previewBatch').onclick=()=>{
   apply.disabled=true
   try{
     const batch=JSON.parse(input.value), next=Model.apply(doc,batch)
     out.className=''
     out.textContent='Устройств после применения · '+Model.devices(next).size+'\n'+batch.commands.map(c=>({model:'Добавить модель',symbol:'Добавить символ',wire:'Соединить',place:'Разместить или переместить'})[c.op]+' '+JSON.stringify(c.value)).join('\n')
     apply.disabled=false
     apply.onclick=()=>{record();doc=next;tab=1;pick=null;reset()}
   }catch(e){out.className='danger';out.textContent=e.message}
 }
}

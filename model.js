// Shared by the browser and the offline validator.
const Model = (() => {
  function check(condition, message) {
    if (!condition) throw Error(message)
  }
  const int = (n, min, max) => Number.isInteger(n) && n >= min && n <= max
  const label = (s, max) => typeof s === 'string' && s.length <= max && !!s.trim() && s === s.trim()
  const isGround = t => t===21 || t===22
  const family = t => [2,3,4].includes(t) ? 4 : t
  // Keep right-hand pin numbers stable when editing the left column.
  function pins(p) {
    if(p.t===11)return [...p.left.map((_,i)=>i),...p.right.map((_,i)=>16+i)]
    if(p.t===12)return p.poles===2?[0,1,3,4]:[0,1,2,3,4,5]
    if(p.t===13)return p.poles===2?[0,1,3]:[0,1,2,3]
    if(p.t===14)return []
    return p.t===10||isGround(p.t)?[0]:[0,1]
  }
  function checkFacade(face){
    if(face===undefined)return
    check(face && Array.isArray(face.size)&&face.size.length===3&&
      face.size.every((n,i)=>Number.isFinite(n)&&n>=0&&n<=5000&&(i===2||n>0))&&
      typeof face.png==='string'&&face.png.length<=700000&&/^iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(face.png),
      'Неверные данные фасада STEP')
  }
  // A bounded Boolean language. Project text is never evaluated as JavaScript.
  function starter(p,code=p.program){
    if(p.t!==11)return null
    const auto=code===undefined&&/\bSFB-33-11-A-10\b/i.test(p.note||p.model||'')
    if(!auto&&!/^SFB\b/i.test(code?.trim()||''))return null
    const m=/^SFB\(\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(auto?'SFB(5, 3)':code.trim())
    check(m&&int(+m[1],1,30)&&int(+m[2],0,30),'SFB(разгон 1–30, останов 0–30) · секунды')
    const terminals={}
    for(const n of pins(p)){
      const label=n<16?p.left[n]:p.right[n-16]
      const num=/^([1-7])(?:\D|$)/.exec(label)?.[1]
      if(num)terminals[num]=terminals[num]===undefined?n:null
    }
    const valid=[1,2,3,4,5,6,7].every(k=>Number.isInteger(terminals[k]))
    if(auto&&!valid)return null
    check(valid,'УПП нужны уникальные выводы с номерами 1–7 в начале подписи')
    return {up:+m[1],down:+m[2],terminals}
  }
  function advanceStarter(config,state,power,start,fault,now){
    const elapsed=state?Math.max(0,now-state.time)/1000:0
    let level=state?.level||0
    if(state?.phase==='Разгон')level=Math.min(1,level+elapsed/config.up)
    if(state?.phase==='Замедление')level=config.down?Math.max(0,level-elapsed/config.down):0
    if(!power||fault||(!start&&!config.down))level=0
    const phase=!power?'Нет питания':fault?'Авария':start?(level>=1?'Работа':'Разгон'):level>0?'Замедление':'Останов'
    return {time:now,level,phase,run:power&&!fault&&(start||level>0),alarm:power&&fault}
  }
  const legacyKos=`KOS01
// Учебный профиль ОО-6 · время в секундах
ОжиданиеДавления = 3
ЗадержкаВД = 3
ЗакрытиеСброса = 3
ЗадержкаДозатора = 3
ПромывкаПриОстанове = 4
КлапанDO4 = 1
// Уровни сигналов, при которых условие выполнено
DI1 = 1 // давление в норме
DI3 = 1 // бак полон
DI5 = 1 // превышение давления
DI7 = 1 // разрешение насосов
DI8 = 1 // команда пуска`
  const cycleLabels={DI1:'Давление насоса',DI3:'Бак полон',DI4:'Вода есть',DI5:'Превышение давления',DI7:'Разрешение',DI8:'Пуск',DO1:'Впуск',DO2:'Дренаж',DO6:'УПП',DO7:'Дозатор',DO8:'Авария'}
  const kosExample=`KOS01-CYCLE
// Учебные сигналы · назначение клемм не подтверждено
Дренаж = 4
ПроверкаСХ = 3
ОжиданиеДавления = 3
ЗадержкаДозатора = 3
ЗакрытиеВпуска = 3
DI4 = 1 // вода есть
DI1 = 1 // насос набрал давление
DI3 = 1 // бак полон
DI5 = 1 // аварийный максимум
DI7 = 1 // разрешение насосов
DI8 = 1 // пуск`
  function kosConfig(source,inputs,outputs,p){
    const cycle=source.trim().startsWith('KOS01-CYCLE')
    const params=Object.create(null)
    const defaults=(cycle?kosExample:legacyKos).split('\n').slice(1)
    function parse(raw,index,init){
      const line=raw.split('//')[0].trim()
      if(!line)return
      const m=/^([а-яА-ЯёЁA-Z0-9]+)\s*=\s*(\d+)$/.exec(line)
      const msg='Строка '+(index+2)+' · '
      check(m&&(init||Object.hasOwn(params,m[1])),msg+'проверьте имя и значение параметра')
      const key=m[1],v=Number(m[2])
      check(int(v,0,/^DI|^Клапан/.test(key)?1:10000),msg+'недопустимое значение '+key)
      if(!init){check(!seen.has(key),msg+'повтор '+key);seen.add(key)}
      params[key]=v
    }
    const seen=new Set()
    defaults.forEach((s,i)=>parse(s,i,true))
    source.trim().split('\n').slice(1).forEach((s,i)=>parse(s,i,false))
    params.cycle=cycle
    for(const k of ['DI1','DI3','DI5','DI7','DI8',...(cycle?['DI4']:[])])check(inputs.has(k),'Нет входа '+k)
    for(const k of ['DO1','DO2','DO6','DO7','DO8',...(params.КлапанDO4?['DO4']:[])])
      check(outputs.get(k)?.common!==undefined,'Нужен '+k+' с соседним COM')
    const find=name=>pins(p).find(n=>(n<16?p.left[n]:p.right[n-16]).toUpperCase()===name)
    params.L=find('L');params.N=find('N')
    check(params.L!==undefined&&params.N!==undefined,'Нужны выводы питания L и N')
    return params
  }
  function advanceCycle(c,prev,v,powered,now){
    const active=k=>Number(!!v[k])===c[k]
    const result=Object.fromEntries(Array.from({length:8},(_,i)=>['DO'+(i+1),false]))
    const state={result,phase:'Стоп',ticking:false}
    const run=active('DI8'),full=active('DI3')
    function alarm(reason){
      state.alarm=reason;state.phase='Авария · '+reason
      for(const key in result)result[key]=key==='DO8'
      state.ticking=false
      return state
    }
    function timed(label,until){
      state.ticking=true
      state.phase=label+' · '+Math.ceil((until-now)/1000)+' с'
      return state
    }
    if(!powered){state.phase='Нет питания';return state}
    if(prev?.alarm&&run)return alarm(prev.alarm)
    if(!active('DI7')){state.phase='Нет разрешения DI7';return state}
    if(active('DI5')&&(run||prev?.result.DO6))return alarm('превышение давления')
    if(prev?.stop!==undefined||!run||full){
      if(prev?.stop!==undefined||prev?.result.DO6){
        const stop=prev.stop??now
        const close=stop+c.ЗакрытиеВпуска*1000
        if(now<close){
          state.stop=stop
          result.DO1=true
          return timed('Останов УПП · впуск открыт',close)
        }
      }
      if(!run||full){state.phase=run?'Ожидание · бак полон':'Стоп';return state}
    }
    result.DO1=true
    const begin=prev?.begin??now
    state.begin=begin
    const checkAt=begin+c.Дренаж*1000
    if(now<checkAt){
      result.DO2=true
      return timed('Впуск и дренаж',checkAt)
    }
    if(!active('DI4')){
      if(prev?.result.DO6)return alarm('сухой ход')
      const deadline=checkAt+c.ПроверкаСХ*1000
      if(now>=deadline)return alarm('сухой ход')
      return timed('Проверка сухого хода',deadline)
    }
    const start=prev?.started??now
    state.started=start
    result.DO6=true
    if(!active('DI1')){
      state.low=prev?.low??now
      const deadline=state.low+c.ОжиданиеДавления*1000
      if(now>=deadline)return alarm('нет давления насоса')
      return timed('Проверка давления насоса',deadline)
    }
    result.DO7=now>=start+c.ЗадержкаДозатора*1000
    state.phase='Наполнение'
    state.ticking=!result.DO7
    return state
  }
  function advanceKos(c,prev,v,powered,now){
    if(c.cycle)return advanceCycle(c,prev,v,powered,now)
    const active=k=>Number(!!v[k])===c[k]
    const run=active('DI8'),permit=active('DI7'),full=active('DI3')
    const result=Object.fromEntries(Array.from({length:8},(_,i)=>['DO'+(i+1),false]))
    const state={result,phase:'Стоп',ticking:false}
    function alarm(reason){
      state.alarm=reason;state.phase='Авария · '+reason;result.DO8=true
      return state
    }
    if(!powered){state.phase='Нет питания';return state}
    if(prev?.alarm&&run)return alarm(prev.alarm)
    if(!permit&&(run||prev?.washing!==undefined||prev?.result.DO6)){state.phase='Нет разрешения DI7';return state}
    if(active('DI5')&&(run||prev?.washing!==undefined||prev?.result.DO6))return alarm('давление выше максимума')
    if(prev?.washing!==undefined||!run||full){
      const elapsed=(now-(prev?.washing??now))/1000
      if((prev?.washing!==undefined||prev?.result.DO6)&&elapsed<c.ПромывкаПриОстанове){
        state.washing=prev.washing??now
        state.phase='Промывка · '+Math.ceil(c.ПромывкаПриОстанове-elapsed)+' с'
        state.ticking=true
        result.DO4=!!c.КлапанDO4
        result.DO1=result.DO2=!result.DO4
        return state
      }
      if(!run||full){state.phase=run?'Ожидание · бак полон':'Стоп';return state}
    }
    if(!active('DI1')){
      const since=prev?.waiting??now
      const remaining=c.ОжиданиеДавления-(now-since)/1000
      if(remaining<=0)return alarm('нет давления на входе')
      state.waiting=since
      state.phase='Ожидание давления · '+Math.ceil(remaining)+' с'
      state.ticking=result.DO1=result.DO2=true
      return state
    }
    state.start=prev?.start??now
    const elapsed=(now-state.start)/1000
    result.DO1=true
    result.DO2=elapsed<c.ЗакрытиеСброса
    result.DO6=elapsed>=c.ЗадержкаВД
    result.DO7=elapsed>=c.ЗадержкаВД+c.ЗадержкаДозатора
    state.ticking=result.DO2||!result.DO7
    state.phase=!result.DO6?'Запуск ВД · '+Math.ceil(c.ЗадержкаВД-elapsed)+' с':
      result.DO2?'Запуск · сброс открыт':'Наполнение'
    return state
  }
  function logic(p,source=p.program??''){
    check(typeof source==='string'&&source.length<=4096,'Программа — до 4096 символов')
    const inputs=new Map(),outputs=new Map(),rules=new Map()
    const labelAt=n=>(n<16?p.left:p.right)[n%16]?.trim().toUpperCase()
    for(const n of pins(p)){
      const name=labelAt(n)
      if(!/^D[IO]\d+$/.test(name))continue
      const group=name.startsWith('DI')?inputs:outputs
      check(!group.has(name),'Повтор вывода '+name)
      let common
      if(group===inputs){
        for(let j=n-1;j>=16*Math.floor(n/16);j--)if(labelAt(j)==='COM'){common=j;break}
      }else{
        const near=[n-1,n+1].filter(j=>Math.floor(j/16)===Math.floor(n/16)&&labelAt(j)==='COM')
        if(near.length===1)common=near[0]
      }
      group.set(name,{n,common})
    }
    if(/^KOS01(?:-CYCLE)?(?:\r?\n|$)/.test(source.trim()))return {inputs,outputs,kos:kosConfig(source,inputs,outputs,p)}
    source.split('\n').forEach((raw,i)=>{
      const line=raw.split('//')[0].trim().toUpperCase()
      if(!line)return
      const need=(ok,msg)=>check(ok,'Строка '+(i+1)+' · '+msg)
      const match=/^(DO\d+)\s*=\s*(.+?)\s*;?$/.exec(line)
      need(match,'Ожидается DO1 = DI1')
      const [,out,expr]=match
      need(outputs.has(out),'Нет выхода '+out)
      need(!rules.has(out),'Повтор '+out)
      const tokens=expr.match(/DI\d+|&&|\|\||\S/g)||[]
      need(tokens.length<=100,'Слишком длинное выражение')
      let k=0
      function unary(){
        const t=tokens[k++]
        if(t==='!'){const x=unary();return values=>!x(values)}
        if(t==='('){
          const x=or()
          need(tokens[k++]===')','Пропущена )')
          return x
        }
        if(t==='0'||t==='1')return ()=>t==='1'
        need(inputs.has(t),t?'Неизвестный вход или символ '+t:'Ожидается вход')
        return values=>!!values[t]
      }
      function and(){
        let x=unary()
        while(tokens[k]==='&&'){k++;const a=x,b=unary();x=v=>a(v)&&b(v)}
        return x
      }
      function or(){
        let x=and()
        while(tokens[k]==='||'){k++;const a=x,b=and();x=v=>a(v)||b(v)}
        return x
      }
      rules.set(out,or())
      need(k===tokens.length,'Лишний символ '+tokens[k])
    })
    return {inputs,outputs,run:values=>Object.fromEntries([...outputs.keys()].map(name=>[name,rules.get(name)?.(values)??false]))}
  }
  function component(m) {
    checkFacade(m?.facade)
    check(m && label(m.id, 48) && int(m.t, 0, 20) && ![10,14].includes(m.t) && int(m.width, 1, 400),
      'Укажите модель, тип и ширину от 1 до 400 мм')
  }
  function devices(d) {
    const items = new Map()
    for (const p of d.parts) {
      if (p.t === 10 || p.t === 14 || isGround(p.t)) continue
      const old = items.get(p.name)
      if (old) {
        check(family(old.t) === 4 && family(p.t) === 4 && old.model === p.model &&
          !(p.t === 4 && old.coil), 'Конфликт обозначения или модели ' + p.name)
        if (p.t === 4) old.coil = true
        old.count++
      } else {
        const m = d.models.find(m => m.id === p.model)
        items.set(p.name, {name:p.name, t:family(p.t), model:p.model, coil:p.t===4,
          count:1, note:p.note, width:m?.width ?? [18,18,18,18,18,45,22,22,22,6][p.t]})
      }
    }
    return items
  }
  function wireKey([a,b,c,d]) {
    return String(a<c||a===c&&b<d?[a,b,c,d]:[c,d,a,b])
  }
  function validate(d) {
    check(d?.version === 1 && label(d.title,60) && Array.isArray(d.parts) && d.parts.length<=2000 &&
      Array.isArray(d.wires) && d.wires.length<=5000 && Array.isArray(d.models) && d.models.length<=500 &&
      Array.isArray(d.layout), 'Неверный формат проекта v1')
    const models = new Map(), ids = new Map()
    for (const m of d.models) {
      component(m)
      check(!models.has(m.id), 'Повтор модели ' + m.id)
      models.set(m.id,m)
    }
    for (const p of d.parts) {
      check(p && int(p.id,0,1e9) && !ids.has(p.id) && int(p.t,0,22) &&
        Number.isSafeInteger(p.x) && Number.isSafeInteger(p.y) && int(p.r,0,3) &&
        typeof p.note==='string' && p.note.length<=32 && typeof p.name==='string' &&
        p.name.length<=16 && (p.t===10 || p.t===14 || isGround(p.t) || label(p.name,16)), 'Ошибка символа или повтор ID')
      check((p.size===undefined||int(p.size,10,400)) &&
        (p.hideBase===undefined||typeof p.hideBase==='boolean') &&
        (p.art===undefined||Array.isArray(p.art)&&p.art.length<=200&&p.art.every(a=>
          Array.isArray(a)&&(a[0]==='text'
            ? a.length===6&&int(a[1],-300,300)&&int(a[2],-300,300)&&int(a[3],3,80)&&
              [0,90,180,270].includes(a[4])&&typeof a[5]==='string'&&a[5].length<=64
            : a.length===5&&['line','rect','ellipse'].includes(a[0])&&
              a.slice(1).every(v=>int(v,-300,300))))) &&
        (p.blue===undefined||typeof p.blue==='boolean'),'Ошибка графики элемента')
      if(p.labels!==undefined)check(p.labels&&typeof p.labels==='object'&&!Array.isArray(p.labels)&&
        Object.entries(p.labels).every(([key,a])=>['name','note'].includes(key)&&Array.isArray(a)&&a.length===3&&
          a.slice(0,2).every(x=>Number.isFinite(x)&&Math.abs(x)<=Number.MAX_SAFE_INTEGER)&&int(a[2],0,3)),
        'Ошибка положения подписи')
      checkFacade(p.facade)
      if(p.showCaption!==undefined)check(typeof p.showCaption==='boolean','Ошибка видимости подписи')
      if(p.t===20||p.led!==undefined)check(p.t===20&&p.led&&
        ['yellow','red','green','blue','white','orange'].includes(p.led.color)&&
        [6,12,24,36,48,110,127,220,230,380,400].includes(p.led.voltage)&&
        ['AC','DC','AC/DC'].includes(p.led.current),'Проверьте параметры сигнальной лампы')
      if(p.closed!==undefined)check([15,17,18,19].includes(p.t)&&typeof p.closed==='boolean','Ошибка состояния контакта')
      if(p.poles!==undefined)check([12,13].includes(p.t)&&[2,3].includes(p.poles),'Ошибка исполнения устройства')
      if(p.breakerType!==undefined)check([0,12].includes(p.t)&&label(p.breakerType,48),'Ошибка типа автомата')
      if(p.free!==undefined)check(p.t===10&&p.free===true&&!p.anchors,'Ошибка конца проводника')
      if(p.mushroom!==undefined)check(p.t===7&&typeof p.mushroom==='boolean','Неверный тип кнопки')
      if(p.t===11){
        for(const side of [p.left,p.right])
          check(Array.isArray(side)&&side.length<=16&&side.every(s=>label(s,12)&&!s.includes(',')),
            'На стороне устройства до 16 выводов по 12 знаков')
        check(p.left.length+p.right.length>0,'Укажите выводы устройства')
      }
      check(p.model===undefined || (models.has(p.model) && family(models.get(p.model).t)===family(p.t)),
        'Несовместимая модель ' + p.name)
      ids.set(p.id,pins(p))
      if(p.program!==undefined){check(p.t===11,'Программа только для устройства');check(typeof p.program==='string','Неверная программа');if(!starter(p))logic(p)}
      if(p.anchors!==undefined)check(Array.isArray(p.anchors)&&p.anchors.length<=32&&
        p.anchors.every(a=>Array.isArray(a)&&a.length===3&&ids.get(p.id).includes(a[0])&&
          int(a[1],-300,300)&&int(a[2],-300,300))&&
        new Set(p.anchors.map(a=>a[0])).size===p.anchors.length,'Проверьте расположение выводов')
    }
    const pin = (id,n) => ids.get(id)?.includes(n)
    const seen = new Set()
    for (const w of d.wires) {
      check(Array.isArray(w) && (w.length===4||w.length===5) && (w[0]!==w[2]||w[1]!==w[3]) && pin(w[0],w[1]) && pin(w[2],w[3]),
        'Ошибка выводов провода')
      if(w.length===5){
        const r=w[4]
        check(r&&typeof r==='object'&&!Array.isArray(r)&&
          (r.color===undefined||typeof r.color==='string'&&/^#[a-f0-9]{6}$/i.test(r.color))&&
          (r.hideLabel===undefined||r.hideLabel===true)&&
          (r.conductor===undefined||label(r.conductor,48))&&
          (r.section===undefined||Number.isFinite(r.section)&&r.section>0)&&
          ((r.points===undefined&&(r.conductor||r.section||r.color))||Array.isArray(r.points)&&r.points.length<=128&&r.points.every(p=>Array.isArray(p)&&
          p.length===2&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=Number.MAX_SAFE_INTEGER)))&&
          (r.bus===undefined||['A','B','C'].includes(r.bus))&&
          (r.rail===undefined||r.rail===true),'Ошибка маршрута провода')
      }
      const key = wireKey(w)
      check(!seen.has(key),'Повтор провода')
      seen.add(key)
    }
    validateCabinet(d)
    return d
  }
  function enclosure(d) {
    return d.enclosure===undefined ? {width:480,height:540,depth:220,pw:440,ph:480,
      rails:[80,240,400].map(y=>({x:20,y,length:400}))} : d.enclosure
  }
  function footprint(item,pos,c) {
    const rail=pos.surface===undefined?c.rails[pos.row]:null
    const width=pos.width??item.width, height=pos.height??60
    return {x:pos.x+(rail?.x||0),y:rail?rail.y-height/2:pos.y,width,height,
      surface:pos.surface||'panel',row:pos.row}
  }
  function validateCabinet(d){
    const c=enclosure(d), pending=devices(d), boxes=[]
    check(c && [c.width,c.height,c.depth,c.pw,c.ph].every(v=>int(v,1,5000)) &&
      c.pw<=c.width && c.ph<=c.height && Array.isArray(c.rails) && c.rails.length<=24,
      'Проверьте размеры корпуса и панели')
    function add(b,name){
      const door=b.surface==='door'
      check(b.x>=0 && b.y>=0 && b.x+b.width<=(door?c.width:c.pw) &&
        b.y+b.height<=(door?c.height:c.ph),'Выход за границы · '+name)
      for(const a of boxes){
        if(a.surface!==b.surface || (a.row!==undefined && a.row===b.row && (a.rail||b.rail)))continue
        check(a.x+a.width<=b.x || b.x+b.width<=a.x || a.y+a.height<=b.y || b.y+b.height<=a.y,
          'Пересечение · '+a.name+' и '+name)
      }
      boxes.push({...b,name})
    }
    c.rails.forEach((r,row)=>{
      check(r && int(r.x,0,c.pw) && int(r.y,0,c.ph) && int(r.length,1,c.pw),'Проверьте рейку '+(row+1))
      add({surface:'panel',rail:true,row,x:r.x,y:r.y-17.5,width:r.length,height:35},'DIN '+(row+1))
    })
    const ducts=c.ducts===undefined?[]:c.ducts
    check(Array.isArray(ducts)&&ducts.length<=64,'Допускается до 64 кабель-каналов')
    ducts.forEach((v,i)=>{
      check(v && int(v.x,0,c.pw) && int(v.y,0,c.ph) && int(v.width,1,c.pw) && int(v.height,1,c.ph),
        'Проверьте кабель-канал '+(i+1))
      add({surface:'panel',x:v.x,y:v.y,width:v.width,height:v.height},'Канал '+(i+1))
    })
    for(const pos of d.layout){
      const item=pending.get(pos.name), rail=pos.surface===undefined
      check(item && int(pos.x,0,5000) && (rail ? int(pos.row,0,c.rails.length-1) && pos.y===undefined :
        ['door','panel'].includes(pos.surface) && pos.row===undefined && int(pos.y,0,5000)),
        'Ошибка размещения '+pos.name)
      const b=footprint(item,pos,c)
      check(int(b.width,1,5000)&&int(b.height,1,5000)&&(!rail||pos.x+b.width<=c.rails[pos.row].length),
        'Проверьте размер и положение '+pos.name)
      check(pos.hole===undefined || (pos.surface==='door' && Number.isFinite(pos.hole) &&
        pos.hole>0 && pos.hole<=Math.min(b.width,b.height)), 'Проверьте диаметр отверстия '+pos.name)
      add(b,pos.name)
      pending.delete(pos.name)
    }
  }
  function apply(current, batch) {
    check(batch?.version===1 && Array.isArray(batch.commands) && int(batch.commands.length,1,500),
      'Ожидается пакет команд v1')
    const d = structuredClone(current)
    for (const c of batch.commands) {
      switch (c.op) {
        case 'model': d.models.push(c.value); break
        case 'symbol': d.parts.push(c.value); break
        case 'wire': d.wires.push(c.value); break
        case 'place':
          d.layout = d.layout.filter(l=>l.name!==c.value.name)
          d.layout.push(c.value)
          break
        default: throw Error('Неизвестная команда')
      }
    }
    return validate(d)
  }
  return {cycleLabels,kosExample,advanceKos,starter,advanceStarter,logic,enclosure,footprint,devices,validate,apply,family,pins,wireKey,isGround}
})()
if (typeof module !== 'undefined') module.exports = Model

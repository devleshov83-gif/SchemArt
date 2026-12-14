// Shared by the browser and the offline validator.
const Model = (() => {
  function check(condition, message) {
    if (!condition) throw Error(message)
  }
  const int = (n, min, max) => Number.isInteger(n) && n >= min && n <= max
  const label = (s, max) => typeof s === 'string' && s.length <= max && !!s.trim() && s === s.trim()
  const family = t => [2,3,4].includes(t) ? 4 : t
  function component(m) {
    check(m && label(m.id, 48) && int(m.t, 0, 9) && int(m.width, 1, 400),
      'Укажите модель, тип и ширину от 1 до 400 мм')
  }
  function devices(d) {
    const items = new Map()
    for (const p of d.parts) {
      if (p.t === 10) continue
      const old = items.get(p.name)
      if (old) {
        check(family(old.t) === 4 && family(p.t) === 4 && old.model === p.model &&
          !(p.t === 4 && old.coil), 'Конфликт обозначения или модели ' + p.name)
        if (p.t === 4) old.coil = true
        old.count++
      } else {
        const m = d.models.find(m => m.id === p.model)
        items.set(p.name, {name:p.name, t:family(p.t), model:p.model, coil:p.t===4,
          count:1, width:m?.width ?? [18,18,18,18,18,45,22,22,22,6][p.t]})
      }
    }
    return items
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
      check(p && int(p.id,0,1e9) && !ids.has(p.id) && int(p.t,0,10) &&
        int(p.x,0,1000) && int(p.y,0,700) && int(p.r,0,3) &&
        typeof p.note==='string' && p.note.length<=32 && typeof p.name==='string' &&
        p.name.length<=16 && (p.t===10 || label(p.name,16)), 'Ошибка символа или повтор ID')
      check(p.model===undefined || (models.has(p.model) && family(models.get(p.model).t)===family(p.t)),
        'Несовместимая модель ' + p.name)
      ids.set(p.id,p.t)
    }
    const pin = (id,n) => ids.has(id) && int(n,0,ids.get(id)===10?0:1)
    const seen = new Set()
    for (const w of d.wires) {
      check(Array.isArray(w) && w.length===4 && w[0]!==w[2] && pin(w[0],w[1]) && pin(w[2],w[3]),
        'Ошибка выводов провода')
      const key = String(w[0]<w[2]?w:[w[2],w[3],w[0],w[1]])
      check(!seen.has(key),'Повтор провода')
      seen.add(key)
    }
    const pending = devices(d), ends=[0,0,0]
    for (const pos of [...d.layout].sort((a,b)=>a.x-b.x)) {
      const item = pending.get(pos.name)
      check(item && int(pos.row,0,2) && int(pos.x,0,400-item.width),'Ошибка размещения ' + pos.name)
      check(pos.x >= ends[pos.row], 'Пересечение устройств на рейке ' + (pos.row+1))
      ends[pos.row] = pos.x + item.width
      pending.delete(pos.name)
    }
    return d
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
  return {devices,validate,apply,family}
})()
if (typeof module !== 'undefined') module.exports = Model

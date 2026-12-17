'use strict'
// A history entry keeps its draft handle, so undo across files cannot mix projects.
let draft = {}
const draftPrefix = 'schemart.draft.v1.'
const draftButton = $('drafts')

function listDrafts() {
  const entries = []
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(draftPrefix)) continue
    try {
      const data = JSON.parse(localStorage.getItem(key))
      const project = Model.validate(data.project)
      if (!Number.isFinite(data.time) || !data.revision) throw Error()
      entries.push({key,handle:data.handle,time:data.time, revision:data.revision, project})
    } catch {
      entries.push({key, time:0})
    }
  }
  return entries.sort((a,b)=>b.time-a.time)
}

function draftError() {
  draftButton.classList.add('error')
  draftButton.textContent = 'Проекты · Автосохранение недоступно · Сохраните файл'
}

function saveDraft() {
  try {
    const time = Date.now(), revision = crypto.randomUUID()
    let key = draft.key
    // Fork when another window has saved a newer revision.
    if (!key || JSON.parse(localStorage.getItem(key))?.revision !== draft.revision)
      key = draftPrefix + revision
    localStorage.setItem(key, JSON.stringify({time, revision, handle:draft.handle, project:Model.validate(doc)}))
    Object.assign(draft,{key,revision})
    draftButton.classList.remove('error')
    draftButton.textContent = 'Проекты · сохранено в ' + new Date(time).toLocaleTimeString('ru-RU')
    return true
  } catch {
    draftError()
  }
}

function showDrafts() {
  const list = $('draftList')
  list.replaceChildren()
  if (!$('recovery').open) $('recovery').showModal()
  try {
    const entries = listDrafts()
    if (!entries.length) list.textContent = 'Пока нет черновиков.'
    for (const entry of entries) {
      const row = document.createElement('div')
      const label = document.createElement('span')
      label.textContent = entry.project?.title ?? 'Повреждённый черновик'
      row.append(label)
      if (entry.project) {
        const thumb = projectImage(entry.project)
        thumb.onclick = () => restore.click()
        row.prepend(thumb)
        const date = document.createElement('small')
        date.textContent = new Date(entry.time).toLocaleString('ru-RU')+' · Элементов '+entry.project.parts.filter(p=>!p.free).length+' · Проводов '+entry.project.wires.length
        label.append(date)
        const restore = document.createElement('button')
        restore.textContent = 'Открыть'
        restore.onclick = () => {
          $('recovery').close()
          tab=0;pick=null
          replaceDoc(entry.project,{key:entry.key,revision:entry.revision,handle:entry.handle})
        }
        row.append(restore)
      }
      const remove = document.createElement('button')
      remove.textContent = 'Удалить'
      remove.onclick = () => {
        if (!confirm('Удалить этот локальный черновик?')) return
        try {
          const current = localStorage.getItem(entry.key)
          if (entry.project && JSON.parse(current)?.revision !== entry.revision)
            alert('Черновик изменён в другом окне. Список обновлён.')
          else localStorage.removeItem(entry.key)
          if (!draftButton.classList.contains('error')) draftButton.textContent = 'Черновики'
          showDrafts()
        } catch { draftError() }
      }
      row.append(remove)
      list.append(row)
    }
  } catch {
    list.textContent = 'Локальное хранилище недоступно. Сохраните проект в файл.'
    draftError()
  }
}

function initDrafts() {
  draftButton.onclick = showDrafts
  $('closeDrafts').onclick = () => $('recovery').close()
  draftButton.textContent='Проекты'
  for(const [id,action] of [['homeNew','blank'],['homeOpen','load']]){
    $(id).onclick=()=>{$('recovery').close();$(action).click()}
  }
  $('homeExample').onclick=()=>{
    $('recovery').close();tab=0;replaceDoc(structuredClone({...empty(),...example}),{})
  }
  showDrafts()
}

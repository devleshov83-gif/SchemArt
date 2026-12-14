// External agents can work on files while SchemArt is closed.
const fs = require('node:fs')
const model = require('../model.js')
function read(path) {
  if (fs.statSync(path).size > 5000000) throw Error('Файл больше 5 МБ')
  return JSON.parse(fs.readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
}
function run(args) {
  const [action, source, batch, output] = args
  if (action === 'check' && args.length === 2) {
    const project = model.validate(read(source))
    console.log('Устройств —', model.devices(project).size)
    return
  }
  if (action !== 'apply' || args.length !== 4)
    throw Error('node tools/project.js check project.json | apply project.json batch.json result.json')
  const project = model.apply(model.validate(read(source)), read(batch))
  const json = JSON.stringify(project,null,2)+'\n'
  if (Buffer.byteLength(json) > 5000000) throw Error('Результат больше 5 МБ')
  fs.writeFileSync(output,json,{flag:'wx'})
  console.log('Создан файл',output)
}
try { run(process.argv.slice(2)) } catch (error) {
  console.error(error.message)
  process.exitCode = 1
}

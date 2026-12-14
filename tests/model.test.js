const test = require('node:test')
const assert = require('node:assert/strict')
const model = require('../model.js')
const batch = require('../examples/relay.json')
const empty = {version:1,title:'Тест',models:[],parts:[],wires:[],layout:[]}
const project = model.apply(empty,batch)
test('two symbols share one device and one placement',()=>{
  assert.equal(model.devices(project).size,1)
  assert.equal(model.devices(project).get('K2').count,2)
  assert.equal(empty.parts.length,0)
  assert.deepEqual(model.validate(JSON.parse(JSON.stringify(project))),project)
})
for (const [name,mutate] of Object.entries({
  duplicate:d=>d.parts.push(d.parts[0]),
  secondCoil:d=>d.parts[1].t=4,
  missingModel:d=>d.models=[],
  missingPin:d=>d.wires.push([100,2,101,0]),
  overflow:d=>d.layout[0].x=390,
  overlap:d=>{
    d.parts.push({...d.parts[0],id:99,name:'K3'})
    d.layout.push({name:'K3',row:0,x:45})
  }
})) test(name,()=>{const d=structuredClone(project);mutate(d);assert.throws(()=>model.validate(d))})
test('invalid batch leaves original untouched',()=>{
  const old=JSON.stringify(project)
  assert.throws(()=>model.apply(project,{version:1,commands:[{op:'wire',value:[100,0,101,1]},{op:'bad'}]}))
  assert.equal(JSON.stringify(project),old)
})
test('external agent writes a new editable file and refuses to overwrite',t=>{
  const fs=require('node:fs'),path=require('node:path')
  const {spawnSync}=require('node:child_process')
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'schemart-'))
  const out=path.join(dir,'Шкаф 02.schemart.json')
  t.after(()=>{fs.rmSync(dir,{recursive:true,force:true})})
  const cli=(...args)=>spawnSync(process.execPath,['tools/project.js',...args],{cwd:path.join(__dirname,'..')})
  const build=()=>cli('apply','examples/start.schemart.json','examples/relay.json',out)
  assert.equal(build().status,0)
  assert.equal(cli('check',out).status,0)
  const d=JSON.parse(fs.readFileSync(out,'utf8'))
  assert.equal(model.devices(d).size,8)
  assert.equal(d.layout.length,8)
  d.title='Правка вручную'
  fs.writeFileSync(out,JSON.stringify(d))
  assert.equal(build().status,1)
  assert.deepEqual(JSON.parse(fs.readFileSync(out,'utf8')),d)
})

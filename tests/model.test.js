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

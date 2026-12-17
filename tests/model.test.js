const test = require('node:test')
const assert = require('node:assert/strict')
const model = require('../model.js')
const batch = require('../examples/relay.json')
const empty = {version:1,title:'Тест',models:[],parts:[],wires:[],layout:[]}
const project = model.apply(empty,batch)
test('multi-pin device has separate terminals and a single BOM entry',()=>{
  const d=structuredClone(require('../examples/multipin.schemart.json'))
  assert.equal(model.devices(model.validate(d)).size,4)
  assert.throws(()=>model.validate({...d,parts:[{...d.parts[4],mushroom:'yes'}]}))
  assert.deepEqual(model.pins(d.parts[1]),[0,1,2,16,17,18])
  d.parts[1].left.push('N')
  assert.equal(model.validate(d).wires[3][1],16)
  for(const wire of [[1,6,2,1],[2,19,3,0],[3,4,1,0],[4,0,1,0]])
    assert.throws(()=>model.validate({...d,wires:[wire]}))
  d.parts[1].right.pop()
  assert.throws(()=>model.validate(d))
})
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

test('manual wire points do not change connection identity',()=>{
 const d=model.validate(require('../examples/buses.schemart.json'))
 assert.equal(model.devices(d).size,0)
 for(const w of [[0,0,1,0],[1,0,0,0,{points:[]}],[0,0,2,0,{points:[[3]]}],[1,0,2,0,{points:[],bus:'<'}]])
   assert.throws(()=>model.validate({...d,wires:[...d.wires,w]}))
})

test('two-pole devices and conductor metadata validation',()=>{
 const d=structuredClone(require('../examples/variants.schemart.json'))
 assert.equal(model.validate(d).wires[0][4].section,1.5)
 for(const w of [[1,2,2,0],[1,5,2,0],[1,3,2,2],[1,3,2,0,{section:-1}],[1,3,2,0,{conductor:5}]]){
   assert.throws(()=>model.validate({...d,wires:[w]}))
 }
})

test('same component jumpers use distinct pin indices, also in reverse',()=>{
 const d={...empty,parts:[{id:7,t:11,x:0,y:0,r:0,name:'K1',note:'',left:['COM','COM'],right:[]}],wires:[[7,0,7,1]]}
 model.validate(d)
 for(const w of [[7,0,7,0],[7,1,7,0,{points:[]}],[7,0,7,2]])assert.throws(()=>model.validate({...d,wires:[...d.wires,w]}))
})

test('wire colors are strict RGB hex values and can be saved without a manual route',()=>{
 const d=require('../examples/variants.schemart.json')
 const colored=color=>({...d,wires:[[1,3,3,0,{color}]]})
 model.validate(colored('#A0b100'))
 for(const c of ['#fff','red','url(x)',123])assert.throws(()=>model.validate(colored(c)))
})

test('automation components and contact validation',()=>{
 const d=require('../examples/automation.schemart.json')
 assert.equal(model.devices(model.validate(d)).size,5)
 assert.throws(()=>model.validate({...d,parts:[{...d.parts[1],closed:true}]}))
 assert.throws(()=>model.validate({...d,parts:[{...d.parts[2],closed:1}]}))
})

test('LED rating is required only on LED lamps',()=>{
 const d=require('../examples/lamps.schemart.json')
 assert.equal(model.devices(model.validate(d)).size,3)
 const p=d.parts[0]
 for(const change of [{t:8},{led:null},{led:{...p.led,voltage:0}},{led:{...p.led,color:'bad'}}])
   assert.throws(()=>model.validate({...d,parts:[{...p,...change}]}))
})

test('ground is a single terminal, not a physical component',()=>{
 const d=structuredClone(require('../examples/ground.schemart.json'))
 d.parts.push({id:2,t:9,name:'X1',note:'',r:0,x:100,y:100})
 d.wires.push([2,0,1,0])
 assert.equal(model.devices(model.validate(d)).size,1)
 d.wires[0][3]=1
 assert.throws(()=>model.validate(d))
})
test('cabinet dimensions, rail, door, bounds and collisions',()=>{
 const d=structuredClone(require('../examples/lamps.schemart.json'))
 model.validate(d)
 d.enclosure.ducts=[]
 d.layout[0]={name:'HL1',row:0,x:10,width:20,height:30}
 d.layout[1]={name:'HL2',surface:'panel',x:10,y:180,width:40,height:70}
 model.validate(d)
 assert.throws(()=>model.validate({...d,enclosure:{...d.enclosure,width:300}}))
 d.layout[1].y=70
 assert.throws(()=>model.validate(d))
 d.layout[1].surface='door'
 model.validate(d)
 d.layout[1].x=285
 assert.throws(()=>model.validate(d))
 d.layout.pop()
 d.enclosure.rails=[]
 assert.throws(()=>model.validate(d))
})

test('ducts and door holes validate independently of the opposite surface',()=>{
 const d=structuredClone(require('../examples/lamps.schemart.json'))
 model.validate(d)
 d.layout[0].hole=30.5
 assert.throws(()=>model.validate(d))
 d.layout[0].hole=22.5
 model.validate(d)
 d.enclosure.ducts[0].y=80
 assert.throws(()=>model.validate(d))
 d.enclosure.ducts[0].y=170
 assert.throws(()=>model.validate(d))
 d.enclosure.ducts[0].y=160
 d.layout[0].surface='panel'
 d.layout[0].y=110
 assert.throws(()=>model.validate(d))
 delete d.layout[0].hole
 model.validate(d)
 d.layout[0].y=150
 assert.throws(()=>model.validate(d))
})
test('controller logic uses bounded Boolean expressions and validates pins',()=>{
 const d=structuredClone(require('../examples/logic.schemart.json'))
 const p=d.parts.at(-1)
 model.validate(d)
 const logic=model.logic(p,'do1 = !DI1 || DI2 && 0; // test')
 assert.deepEqual(logic.run({DI1:true,DI2:true}),{DO1:false,DO2:false})
 assert.equal(model.logic(p,'DO1 = !(DI1 || DI2)').run({}).DO1,true)
 for(const program of ['DO1 = DI9','DO3 = 1','DO1 = DI1\nDO1 = 1','DO1 = ()','DO1 = alert(1)','DO1 = 1 1','DO1 = (DI1','DO1 = '+ '!'.repeat(102)+'1']){
   p.program=program
   assert.throws(()=>model.validate(d),/Строка/)
 }
})
test('SFB timing, interruption, alarm, missing power and invalid terminal map',()=>{
 const d=structuredClone(require('../examples/softstarter.schemart.json'))
 const p=d.parts[4],config=model.starter(p)
 const step=model.advanceStarter
 let state=step(config,null,true,true,false,0)
 assert.equal(state.run,true)
 state=step(config,state,true,true,false,2500)
 assert.equal(state.level,.5)
 state=step(config,state,true,false,false,2500)
 assert.equal(state.phase,'Замедление')
 assert.equal(step(config,state,true,false,false,4000).run,false)
 assert.equal(step(config,state,false,true,true,2600).alarm,false)
 assert.equal(step(config,state,true,true,true,2600).alarm,true)
 assert.equal(step({...config,down:0},state,true,false,false,2500).run,false)
 assert.throws(()=>model.starter(p,'SFB(31, 0)'))
 delete p.program
 assert.equal(model.starter(p).up,5)
 p.left[5]='2'
 assert.equal(model.starter(p),null)
 assert.throws(()=>model.starter(p,'SFB(1, 0)'))
})
test('KOS01 timing, normal stop, full tank, permission, power and faults',()=>{
 const d=model.validate(structuredClone(require('../examples/kos01.schemart.json')))
 const p=d.parts.find(p=>p.name==='A1')
 const c=model.logic(p).kos
 const normal={DI1:true,DI7:true,DI8:true}
 const step=(prev,t,changes={},power=true)=>model.advanceKos(c,prev,{...normal,...changes},power,t)
 const start=step(null,0)
 assert.ok(start.result.DO1&&start.result.DO2&&!start.result.DO6)
 const pump=step(start,3000)
 assert.ok(pump.result.DO6&&!pump.result.DO2&&!pump.result.DO7)
 const run=step(pump,6000)
 assert.ok(run.result.DO7)
 for(const stop of [{DI8:false},{DI3:true}]){
   const wash=step(run,6500,stop)
   assert.ok(wash.result.DO4&&!wash.result.DO6&&!wash.result.DO7)
   assert.ok(step(wash,10499,stop).result.DO4)
   assert.ok(!step(wash,10500,stop).result.DO4)
 }
 const fault=step(run,6500,{DI5:true})
 assert.ok(fault.result.DO8&&!fault.result.DO4&&!fault.result.DO6)
 assert.ok(step(fault,7000).result.DO8)
 assert.ok(!step(fault,8000,{DI8:false}).result.DO8)
 const wait=step(null,0,{DI1:false})
 assert.ok(step(wait,3000,{DI1:false}).result.DO8)
 assert.ok(!step(run,7000,{DI7:false}).result.DO6)
 assert.ok(!Object.values(step(run,7100,{},false).result).some(Boolean))
 assert.throws(()=>model.logic(p,'KOS01\nDI3 = 2'))
 assert.throws(()=>model.logic(p,'KOS01\nDI3 = 1\nDI3 = 0'))
})
test('six-stage cycle: drain, two independent relay checks, stop and delayed inlet closure',()=>{
 const p=require('../examples/cycle.schemart.json').parts.find(p=>p.name==='A1')
 const c=model.logic(p).kos
 const normal={DI1:true,DI4:true,DI7:true,DI8:true}
 const step=(s,t,v={},power=true)=>model.advanceKos(c,s,{...normal,...v},power,t)
 const outputs=s=>Object.keys(s.result).filter(k=>s.result[k])
 const begin=step(null,0)
 assert.deepEqual(outputs(step(begin,3999)),['DO1','DO2'])
 const dry=step(begin,4000,{DI4:false})
 assert.deepEqual(outputs(dry),['DO1'])
 assert.deepEqual(outputs(step(dry,6999,{DI4:false})),['DO1'])
 assert.deepEqual(outputs(step(dry,7000,{DI4:false})),['DO8'])
 const pump=step(begin,4000,{DI1:false})
 assert.deepEqual(outputs(pump),['DO1','DO6'])
 assert.deepEqual(outputs(step(pump,6999,{DI1:false})),['DO1','DO6'])
 assert.deepEqual(outputs(step(pump,7000,{DI1:false})),['DO8'])
 const filling=step(pump,7000)
 assert.deepEqual(outputs(filling),['DO1','DO6','DO7'])
 assert.deepEqual(outputs(step(filling,7100,{DI4:false})),['DO8'])
 assert.deepEqual(outputs(step(filling,7100,{DI5:true})),['DO8'])
 assert.deepEqual(outputs(step(filling,7100,{},false)),[])
 const full={DI3:true}
 const stop=step(filling,8000,full)
 assert.deepEqual(outputs(stop),['DO1'])
 assert.deepEqual(outputs(step(stop,10999,full)),['DO1'])
 assert.deepEqual(outputs(step(stop,11000,full)),[])
 assert.deepEqual(outputs(step(null,0,full)),[])
})

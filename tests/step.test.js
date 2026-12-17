const test=require('node:test')
const assert=require('node:assert/strict')
const project=require('../model.js')
const render=require('../step.js')
const face=require('../examples/facade.schemart.json')
test('STEP façade validates and survives a project round trip',()=>{
 const d=project.validate(JSON.parse(JSON.stringify(face)))
 assert.deepEqual(d,face)
 const f=d.models[0].facade
 d.parts[0].facade={...f,size:[0,1,1]}
 assert.throws(()=>project.validate(d))
 delete d.parts[0].facade
 f.png='not a PNG'
 assert.throws(()=>project.validate(d))
})
test('orthographic views use depth, colour and correct axes',()=>{
 const triangle=(z,color)=>({color,attributes:{position:{array:[0,0,z,12,0,z,0,8,z]}},index:{array:[0,1,2]}})
 const shapes=[triangle(3,[1,0,0]),triangle(0,[0,1,0])]
 const front=render(shapes,0,0,60)
 assert.deepEqual(front.size,[12,8,3])
 assert.deepEqual(render(shapes,0,1,60).size,[8,12,3])
 assert.deepEqual(render(shapes,2,0,60).size,[12,3,8])
 assert.deepEqual(render(shapes,5,0,60).size,[8,3,12])
 assert.ok(front.rgba[4*(30*60+10)]>200)
 assert.ok(render(shapes,1,0,60).rgba[4*(30*60+50)+1]>200)
 assert.throws(()=>render([]))
})
test('STEP runtime works with dynamic JavaScript disabled',async()=>{
 const vm=require('node:vm')
 const src=require('node:fs').readFileSync(require.resolve('../occt-local.js'),'utf8')
 const ctx=vm.createContext({console,TextDecoder,TextEncoder,setTimeout,clearTimeout},{codeGeneration:{strings:false,wasm:true}})
 const [loader,binary]=vm.runInContext(src+'\n;[occtSource,occtBinary]',ctx)
 ctx.bytes=Buffer.from(binary,'base64')
 const api=await vm.runInContext(loader+'\n;occtimportjs({wasmBinary:bytes})',ctx)
 assert.equal(api.ReadStepFile(Buffer.from('invalid'),{linearUnit:'millimeter'}).success,false)
})

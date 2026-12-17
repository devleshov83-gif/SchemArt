const fs = require('node:fs')
const path = require('node:path')
if (!process.argv[2]) throw Error('Укажите путь к dist из пакета occt-import-js')
const read = file => fs.readFileSync(path.join(process.argv[2],file))
// Blob workers inherit Tauri's CSP. Replace both dynamic Embind dispatchers.
let loader = read('occt-import-js.js').toString('utf8')
function replaceDispatcher(start,end,body){
  const i=loader.indexOf(start),j=loader.indexOf(end,i+start.length)
  if(i<0||j<0||!loader.slice(i,j).includes('newFunc(Function'))throw Error('Unexpected OCCT runtime: '+start)
  loader=loader.slice(0,i)+body+loader.slice(j)
}
replaceDispatcher('function createJsInvoker(','var ensureOverloadTable=',`
function craftInvokerFunction(name,types,cls,invoke,target){
 const method=types[1]!==null&&cls!==null
 const stack=usesDestructorStack(types)
 return createNamedFunction(name,function(...args){
   const dtors=stack?[]:null, wired=[target]
   const first=method?1:2
   for(let i=first;i<types.length;i++)wired.push(types[i].toWireType(dtors,i===1?this:args[i-2]))
   const value=invoke(...wired)
   if(stack)runDestructors(dtors)
   else for(let i=first;i<types.length;i++)types[i].destructorFunction?.(wired[i-first+1])
   if(types[0].name!=="void")return types[0].fromWireType(value)
 })
}
`)
replaceDispatcher('var __emval_get_method_caller=','var __emval_',`
var __emval_get_method_caller=(count,ptr,kind)=>{
 const [ret,...types]=emval_lookupTypes(count,ptr)
 return emval_addMethodCaller(function(obj,func,dtors,args){
   const values=types.map(type=>{
     const v=type.readValueFromPointer(args)
     args+=type.argPackAdvance
     return v
   })
   const value=kind===1?Reflect.construct(func,values):Reflect.apply(func,obj,values)
   if(!ret.isVoid)return emval_returnValue(ret,dtors,value)
 })
};
`)
const source = JSON.stringify(loader)
const binary = read('occt-import-js.wasm').toString('base64')
const header = '// occt-import-js 0.0.23 · see STEP-LICENSE.txt'
fs.writeFileSync(path.resolve(__dirname,'../occt-local.js'),
  header+'\nconst occtSource='+source+';\nconst occtBinary="'+binary+'";\n')

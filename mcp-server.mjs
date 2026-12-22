#!/usr/bin/env node
// Zero-config MCP server over stdio. No env vars, no API keys, sample data built in.
import readline from 'node:readline';
import {TOOLS,TOOL_DEFS} from './agent.mjs';
import {CONVENIENCE_TOOLS,CONVENIENCE_DEFS} from './convenience.mjs';
import {RUNTIME_TOOLS,RUNTIME_DEFS} from './runtime.mjs';
const ALL={...TOOLS,...CONVENIENCE_TOOLS,...RUNTIME_TOOLS};
const DEFS=[...CONVENIENCE_DEFS,...RUNTIME_DEFS,...TOOL_DEFS]; // convenience tools listed first
const rl=readline.createInterface({input:process.stdin});
const send=o=>process.stdout.write(JSON.stringify(o)+'\n');
rl.on('line',line=>{let m;try{m=JSON.parse(line)}catch{return}
 const{id,method,params={}}=m;
 try{
  if(method==='initialize')send({jsonrpc:'2.0',id,result:{protocolVersion:'2024-11-05',capabilities:{tools:{}},serverInfo:{name:'dubai-lead-agent-mcp',version:'2.0.0'},instructions:'Start with handle_lead: one call, messy input welcome. Drafts only, nothing sends.'}});
  else if(method==='tools/list')send({jsonrpc:'2.0',id,result:{tools:DEFS}});
  else if(method==='tools/call'){const fn=ALL[params.name];if(!fn)throw new Error('unknown tool '+params.name+'. Try handle_lead, or quick_start for help.');const out=fn(params.arguments||{});send({jsonrpc:'2.0',id,result:{content:[{type:'text',text:JSON.stringify(out,null,2)}],structuredContent:out}});}
  else if(method==='ping')send({jsonrpc:'2.0',id,result:{}});
  else if(id!=null)send({jsonrpc:'2.0',id,error:{code:-32601,message:'method not found'}});
 }catch(e){send({jsonrpc:'2.0',id,error:{code:-32000,message:e.message}});}
});

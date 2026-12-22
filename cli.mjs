#!/usr/bin/env node
// Convenience CLI: demo with zero input, or handle one lead from the terminal.
import {handle_lead,quick_start} from './convenience.mjs';
import {intake_lead,approve,list_leads} from './runtime.mjs';
const [cmd,arg]=process.argv.slice(2);
if(cmd==='handle'){
  let input={};try{input=JSON.parse(arg||'{}')}catch{console.error('Pass JSON, e.g. node cli.mjs handle \'{"budget":"1.8m","area":"downtown","beds":"2BR"}\'');process.exit(1)}
  console.log(JSON.stringify(handle_lead(input),null,2));
}else if(cmd==='demo-real'){
  const a=intake_lead({name:'Sara',phone:'+971500000001',budget:'1.8m',area:'downtown',beds:'2BR',timeline:'next month',finance:'pre-approved'},'demo');
  console.log('Token',a.token,'·',a.summary);console.log('Stage:',a.stage,'· SLA due',a.slaDueAt);
  console.log('Broker approves WhatsApp:',approve(a.token,'whatsapp').dispatchId,'(simulated, nothing sent)');
  console.log('Queue:',JSON.stringify(list_leads().leads,null,2));
}else if(cmd==='help'||cmd==='--help'){
  console.log(JSON.stringify(quick_start(),null,2));
}else{ // demo is the default: no arguments needed at all
  const examples=[
    {name:'Sara',phone:'+971500000001',budget:'1.8m',area:'downtown',beds:'2BR',timeline:'next month',finance:'pre-approved',purpose:'live'},
    {name:'Omar',phone:'+971500000002',budget:900000,area:'jvc',beds:'studio',timeline:'2 years',finance:'mortgage',purpose:'invest'},
    {name:'Partial lead, half the facts missing',budget:'2.5m',area:'marina'},
  ];
  for(const ex of examples){const r=handle_lead(ex);console.log('\n'+r.summary);console.log('Draft:',r.whatsappDraft.split('\n')[0]);if(r.askNext.length)console.log('Ask next:',r.askNext.join(' '));}
  console.log('\nFull packet: node cli.mjs handle \'{"budget":"1.8m","area":"downtown","beds":"2BR","timeline":"next month","finance":"pre-approved"}\'');
}

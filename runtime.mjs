// Production-feel runtime: tokens, stages, SLA clocks, approval queue, audit.
// Like an RTA counter: every lead gets a token, a stage, and a clock.
// State persists to disk so restarts do not lose leads. Dispatches are
// simulated and labelled; nothing leaves this machine.
import fs from 'node:fs';
import path from 'node:path';
import {handle_lead} from './convenience.mjs';

const STORE=process.env.LEAD_STORE||path.join(process.cwd(),'.data','store.json');
let db=null;
function load(){
  if(db)return db;
  try{db=JSON.parse(fs.readFileSync(STORE,'utf8'));}
  catch{db={seq:1000,leads:{},audit:[]};}
  return db;
}
function save(){
  fs.mkdirSync(path.dirname(STORE),{recursive:true});
  fs.writeFileSync(STORE,JSON.stringify(db,null,2));
}
const now=()=>new Date().toISOString();
function event(lead,stage,note){lead.stage=stage;lead.timeline.push({at:now(),stage,note});}
function audit(action,token,detail){load().audit.push({at:now(),action,token,detail});}

export function intake_lead(raw={},source='api'){
  const store=load();
  const packet=handle_lead(raw);
  const key=[packet.lead.phone||packet.lead.email||packet.lead.name,packet.lead.budgetAed,packet.lead.area].join('|');
  const existing=Object.values(store.leads).find(l=>l.idempotencyKey===key&&l.stage!=='closed');
  if(existing)return {ok:true,duplicate:true,token:existing.token,stage:existing.stage,summary:existing.summary,note:'Same lead already in the system; returned existing token instead of creating a duplicate.'};
  const token='KRP-'+(++store.seq);
  const slaMinutes=packet.lead.tier==='hot'?5:packet.lead.tier==='warm'?60:1440;
  const lead={
    token,idempotencyKey:key,source,createdAt:now(),
    summary:packet.summary,lead:packet.lead,matches:packet.matches,
    honestMatch:packet.honestMatch,whatsappDraft:packet.whatsappDraft,
    crmPayload:packet.crmPayload,askNext:packet.askNext,
    stage:'received',slaDueAt:new Date(Date.now()+slaMinutes*60000).toISOString(),
    slaMinutes,timeline:[],approvals:{whatsapp:'pending',crm:'pending',viewing:'pending'},
  };
  event(lead,'qualified',packet.lead.tier.toUpperCase()+' '+packet.lead.score+'/100');
  event(lead,packet.honestMatch?'matched':'no_honest_match',packet.guardrail);
  event(lead,'awaiting_approval','WhatsApp draft and CRM payload ready for human approval. Nothing sent.');
  store.leads[token]=lead;
  audit('intake',token,source+' · '+packet.summary);
  save();
  return {ok:true,duplicate:false,token,stage:lead.stage,slaDueAt:lead.slaDueAt,summary:lead.summary,askNext:lead.askNext,whatsappDraft:lead.whatsappDraft,matches:lead.matches};
}
export function get_lead(token){const l=load().leads[token];return l?{ok:true,...l}:{ok:false,error:'token not found',hint:'Tokens look like KRP-1001. GET /leads lists them.'};}
export function list_leads(){
  const leads=Object.values(load().leads).sort((a,b)=>b.lead.score-a.lead.score);
  return {ok:true,count:leads.length,leads:leads.map(l=>({token:l.token,stage:l.stage,tier:l.lead.tier,score:l.lead.score,name:l.lead.name||null,area:l.lead.area||null,budgetAed:l.lead.budgetAed||null,slaDueAt:l.slaDueAt,overdue:Date.now()>Date.parse(l.slaDueAt)&&l.stage==='awaiting_approval'}))};
}
// Human approval is the only door out. Each approval records a simulated
// dispatch with an ID, exactly where a real WhatsApp/CRM/calendar call plugs in.
export function approve(token,action='whatsapp',approvedBy='broker'){
  const store=load();const lead=store.leads[token];
  if(!lead)return {ok:false,error:'token not found'};
  if(!['whatsapp','crm','viewing'].includes(action))return {ok:false,error:'action must be whatsapp, crm or viewing'};
  if(lead.approvals[action]==='approved')return {ok:true,token,action,status:'already_approved',note:'Idempotent: approving twice does not send twice.'};
  lead.approvals[action]='approved';
  const dispatchId='SIM-'+action.toUpperCase()+'-'+Date.now().toString(36).toUpperCase();
  event(lead,action+'_approved',approvedBy+' approved. Simulated dispatch '+dispatchId+' (sample mode, nothing actually sent).');
  if(Object.values(lead.approvals).every(v=>v==='approved'))event(lead,'closed','All approvals complete.');
  audit('approve:'+action,token,dispatchId);
  save();
  return {ok:true,token,action,status:'approved',dispatchId,stage:lead.stage,note:'Simulated dispatch recorded. In production this is the WhatsApp/CRM/calendar API call.'};
}
export function audit_log(limit=50){return {ok:true,entries:load().audit.slice(-limit)};}
// WhatsApp-style webhook: free text in, token out. "Sara budget 1.8m downtown 2br next month"
export function webhook_whatsapp({from,text}={}){
  const s=String(text||'');
  const budget=(s.match(/([\d.]+\s*(?:m|million|k))\b/i)||[])[1];
  const beds=(s.match(/(\d)\s*(?:br|bed)/i)||[])[1]||(/studio/i.test(s)?'studio':undefined);
  const area=(s.match(/downtown|marina|jvc|jlt|business bay|hartland|dubai hills|al furjan|meydan|creek harbour/i)||[])[0];
  const timeline=(s.match(/next month|this week|asap|\d+\s*(?:days?|weeks?|months?|years?)/i)||[])[0];
  const finance=/cash/i.test(s)?'cash':/pre.?approv/i.test(s)?'pre-approved':/mortgage|loan/i.test(s)?'mortgage':undefined;
  return intake_lead({phone:from,budget,beds,area,timeline,finance},'whatsapp-webhook');
}
export const RUNTIME_TOOLS={intake_lead,get_lead,list_leads,approve,audit_log,webhook_whatsapp};
export const RUNTIME_DEFS=[
 {name:'intake_lead',description:'Production intake: issues a token (KRP-1001), stage, SLA clock and approval queue entry. Idempotent: same lead returns the same token. Messy input welcome.',inputSchema:{type:'object',properties:{name:{type:'string'},phone:{type:'string'},budget:{type:['string','number']},area:{type:'string'},beds:{type:['string','number']},timeline:{type:['string','number']},finance:{type:'string'}}}},
 {name:'list_leads',description:'Live queue: every lead by score, with stage, SLA due time and overdue flag.',inputSchema:{type:'object',properties:{}}},
 {name:'get_lead',description:'Full record for one token: timeline, draft, matches, approvals.',inputSchema:{type:'object',properties:{token:{type:'string'}}}},
 {name:'approve',description:'Human approval door: approve whatsapp, crm or viewing for a token. Idempotent, audited, simulated dispatch in sample mode.',inputSchema:{type:'object',properties:{token:{type:'string'},action:{type:'string',enum:['whatsapp','crm','viewing']},approvedBy:{type:'string'}}}},
 {name:'audit_log',description:'Every intake and approval, timestamped.',inputSchema:{type:'object',properties:{limit:{type:'number'}}}},
 {name:'webhook_whatsapp',description:'WhatsApp-style webhook: free text like "budget 1.8m downtown 2br next month" becomes a tokenised lead.',inputSchema:{type:'object',properties:{from:{type:'string'},text:{type:'string'}}}},
];

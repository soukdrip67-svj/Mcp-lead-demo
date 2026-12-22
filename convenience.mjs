// Convenience layer: the whole point of v2.0.
// One messy human input in -> one complete, ready-to-act packet out.
// No schema memorising, no chained tool calls, no config, sensible defaults.
import {check_duplicate,qualify_lead,match_properties,draft_follow_up,update_crm,discover_schema} from './agent.mjs';
import {VIEWING_SLOTS} from './data.mjs';

const AREA_ALIASES={downtown:'Downtown Dubai','downtown dubai':'Downtown Dubai',marina:'Dubai Marina','dubai marina':'Dubai Marina',jvc:'JVC','jumeirah village circle':'JVC',jlt:'JLT','business bay':'Business Bay',hartland:'Sobha Hartland','sobha hartland':'Sobha Hartland','dubai hills':'Dubai Hills Estate','dubai hills estate':'Dubai Hills Estate','al furjan':'Al Furjan',furjan:'Al Furjan','creek harbour':'Dubai Creek Harbour','dubai creek harbour':'Dubai Creek Harbour',meydan:'Meydan'};

export function parseBudget(v){
  if(v==null||v==='')return undefined;
  if(typeof v==='number')return v<10000?Math.round(v*1_000_000):v; // 1.8 means AED 1.8M
  const s=String(v).toLowerCase().replace(/aed|dirhams?|,/g,'').trim();
  const m=s.match(/([\d.]+)\s*(m|million|k|thousand)?/);
  if(!m)return undefined;
  let n=parseFloat(m[1]);
  if(m[2]==='m'||m[2]==='million')n*=1_000_000;
  else if(m[2]==='k'||m[2]==='thousand')n*=1_000;
  else if(n<10000)n*=1_000_000;
  return Math.round(n);
}
export function parseBeds(v){
  if(v==null||v==='')return undefined;
  if(typeof v==='number')return v;
  const s=String(v).toLowerCase();
  if(s.includes('studio'))return 0;
  const m=s.match(/(\d)/);return m?Number(m[1]):undefined;
}
export function parseTimeline(v){
  if(v==null||v==='')return undefined;
  if(typeof v==='number')return v;
  const s=String(v).toLowerCase();
  if(/asap|now|immediately|this week/.test(s))return 7;
  if(/next month|1 month|one month/.test(s))return 30;
  const m=s.match(/([\d.]+)\s*(day|week|month|year)/);
  if(m){const n=parseFloat(m[1]);return Math.round(n*(m[2]==='day'?1:m[2]==='week'?7:m[2]==='month'?30:365));}
  const n=parseFloat(s);return Number.isFinite(n)?n:undefined;
}
export function parseArea(v){
  if(!v)return undefined;
  return AREA_ALIASES[String(v).toLowerCase().trim()]||v;
}
export function parseFinance(v){
  if(!v)return undefined;
  const s=String(v).toLowerCase();
  if(/cash/.test(s))return 'cash';
  if(/pre.?approv|approved/.test(s))return 'pre-approved';
  if(/mortgage|loan|bank/.test(s))return 'mortgage';
  return v;
}
// Accept anything: {budget:'1.8m', beds:'2BR', timeline:'next month', area:'downtown'}
// or the strict field names. Unknown fields pass through untouched.
export function normalize_lead(raw={}){
  const lead={...raw};
  lead.budgetAed=parseBudget(raw.budgetAed??raw.budget);
  lead.beds=parseBeds(raw.beds??raw.bedrooms);
  lead.timelineDays=parseTimeline(raw.timelineDays??raw.timeline);
  lead.area=parseArea(raw.area);
  lead.finance=parseFinance(raw.finance);
  if(!lead.purpose&&raw.intent)lead.purpose=/invest|yield|rent/.test(String(raw.intent).toLowerCase())?'invest':'live';
  for(const k of Object.keys(lead))if(lead[k]===undefined)delete lead[k];
  delete lead.budget;delete lead.bedrooms;delete lead.timeline;delete lead.intent;
  return lead;
}

const MISSING_QUESTIONS={budget:'What budget should I work to?',area:'Which area do you prefer?',bedrooms:'How many bedrooms?',phone:'Best phone number for WhatsApp?',timeline:'When are you looking to move or buy by?','cash or mortgage pre-approval':'Cash purchase, or mortgage pre-approved?'};

// THE one-call tool. Dedupe -> qualify -> match -> draft -> CRM payload -> next action.
// Everything draft-only; nothing sends, nothing writes without human approval.
export function handle_lead(raw={}){
  const lead=normalize_lead(raw);
  const duplicate=check_duplicate({phone:lead.phone,email:lead.email});
  const qualified=qualify_lead(lead);
  const matched=match_properties(qualified);
  const draft=draft_follow_up({lead:qualified,matches:matched.matches});
  const crm=update_crm({lead:qualified});
  return {
    ok:true,sample:true,
    summary:`${qualified.tier.toUpperCase()} ${qualified.score}/100 — ${qualified.speedToLeadTarget}. ${matched.honestMatch?matched.matches.length+' honest match(es) found.':'No honest match in sample inventory; do not force one.'}`,
    lead:qualified,
    duplicate,
    matches:matched.matches,
    honestMatch:matched.honestMatch,
    guardrail:matched.guardrail,
    whatsappDraft:draft.text,
    draftStatus:'draft_requires_human_approval — nothing has been sent',
    crmPayload:crm.payload,
    viewingSlots:VIEWING_SLOTS,
    askNext:qualified.missing.map(m=>MISSING_QUESTIONS[m]||('Missing: '+m)),
    nextAction:qualified.speedToLeadTarget,
  };
}

export function quick_start(){
  return {
    ok:true,
    oneCall:'handle_lead — pass whatever you have, messy is fine. Example: {"name":"Sara","budget":"1.8m","area":"downtown","beds":"2BR","timeline":"next month","finance":"pre-approved","phone":"+9715..."}',
    defaults:{budget:'"1.8m", "AED 1,800,000" and 1.8 all mean AED 1.8M',beds:'"2BR", "studio", 2 all work',timeline:'"next month", "2 weeks", "asap", 30 all work',area:'downtown, marina, jvc and other aliases resolve automatically',safety:'drafts only; writes need approved=true; nothing sends'},
    tryIt:['npm run demo','node cli.mjs handle \'{"budget":"1.8m","area":"downtown","beds":"2BR","timeline":"next month","finance":"pre-approved"}\''],
    allTools:'discover_schema lists every tool if you want the granular ones.',
  };
}
export function health_check(){
  const s=discover_schema();
  return {ok:true,version:'2.0.0',sample:true,areas:s.areas,guardrails:s.guardrails,ready:'Call handle_lead with whatever lead details you have.'};
}
export const CONVENIENCE_TOOLS={handle_lead,quick_start,health_check,normalize_lead};
export const CONVENIENCE_DEFS=[
 {name:'handle_lead',description:'START HERE. One call does everything: dedupe, qualify, match, WhatsApp draft, CRM payload, next action. Accepts messy input: budget "1.8m", beds "2BR", timeline "next month", area "downtown". Draft only, nothing sends.',inputSchema:{type:'object',properties:{name:{type:'string'},phone:{type:'string'},email:{type:'string'},budget:{type:['string','number']},budgetAed:{type:'number'},area:{type:'string'},beds:{type:['string','number']},bedrooms:{type:['string','number']},purpose:{type:'string'},finance:{type:'string'},timeline:{type:['string','number']},timelineDays:{type:'number'}}}},
 {name:'quick_start',description:'How to use this server in 30 seconds, with defaults and examples.',inputSchema:{type:'object',properties:{}}},
 {name:'health_check',description:'Confirm the server is up, sample mode, areas and guardrails.',inputSchema:{type:'object',properties:{}}},
 {name:'normalize_lead',description:'Preview how messy lead input will be interpreted, without scoring it.',inputSchema:{type:'object',properties:{budget:{type:['string','number']},area:{type:'string'},beds:{type:['string','number']},timeline:{type:['string','number']},finance:{type:'string'}}}},
];

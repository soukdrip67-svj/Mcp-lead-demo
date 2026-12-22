import {PROPERTIES,VIEWING_SLOTS} from './data.mjs';
// Patterns borrowed: HubSpot/Salesforce schema-first + permission tiers, Follow Up Boss dedupe/claim,
// Rechat Lucy draft-and-approve, Structurely/Ylopo speed-to-lead + handoff, Bayut verified-inventory guardrail.
export const state={leads:new Map(),bookings:[],audit:[]};
const log=(tool,input,output)=>state.audit.push({at:new Date().toISOString(),tool,input,outputSummary:typeof output==='object'?Object.keys(output):String(output)});
const aed=n=>'AED '+Number(n).toLocaleString('en-AE');
export function discover_schema(){const o={sample:true,areas:[...new Set(PROPERTIES.map(p=>p.area))],propertyFields:Object.keys(PROPERTIES[0]),leadFields:['name','phone','email','budgetAed','area','beds','purpose','finance','timelineDays','language','consent'],permissionTiers:{read:['discover_schema','search_properties','get_property','market_snapshot','daily_brief'],draft:['qualify_lead','match_properties','draft_follow_up','handoff_packet'],write_requires_human_approval:['book_viewing','update_crm']},guardrails:['sample data only','verified listings only by default','never invent price/availability/yield','no message sent without approval']};log('discover_schema',{},o);return o;}
export function search_properties({area,budgetAed,beds,type,verifiedOnly=true,limit=5}={}){let r=PROPERTIES.filter(p=>(!verifiedOnly||p.verified)&&(!area||p.area.toLowerCase().includes(area.toLowerCase()))&&(!budgetAed||p.priceAed<=budgetAed)&&(beds==null||p.beds===beds)&&(!type||p.type===type));r=r.slice(0,limit);const o={sample:true,count:r.length,properties:r};log('search_properties',{area,budgetAed,beds},o);return o;}
export function get_property({id}){const p=PROPERTIES.find(x=>x.id===id);if(!p)throw new Error('property not found');const o={sample:true,property:p,pricePerSqft:Math.round(p.priceAed/p.sqft)};log('get_property',{id},o);return o;}
export function check_duplicate({phone,email}={}){const found=[...state.leads.values()].find(l=>(phone&&l.phone===phone)||(email&&l.email===email));const o={duplicate:!!found,lead:found||null,action:found?'reuse existing lead, do not create duplicate':'safe to create'};log('check_duplicate',{phone,email},o);return o;}
// Standard scoring (fixed 2026-12-22 after Mo caught unrealistic tiers):
// Timeline 30 + Finance 20 + Affordability 30 + Inventory fit 20.
// Affordability is (budget / target price for exact area + bedrooms)^2, shortfall penalised,
// so the same budget scores lower for a larger home. Long timelines gate the tier:
// >365 days is always nurture, however strong the budget.
const AREA_1BR_TARGET={'Business Bay':1450000,'Downtown Dubai':2100000,'JVC':980000,'Dubai Marina':1700000,'JLT':1250000,'Sobha Hartland':1650000,'Dubai Hills Estate':1800000,'Al Furjan':1500000,'Dubai Creek Harbour':1650000,'Meydan':1550000};
const BED_FACTOR={0:0.75,1:1,2:1.45,3:1.95,4:2.5};
export function target_price(area,beds){const base=AREA_1BR_TARGET[area]||1400000;const f=BED_FACTOR[beds]??1;return Math.round(base*f);}
function inventory_fit(lead){const exact=PROPERTIES.filter(x=>x.verified&&lead.area&&x.area.toLowerCase()===String(lead.area).toLowerCase()&&lead.beds!=null&&x.beds===lead.beds);
 if(exact.length){const cheapest=Math.min(...exact.map(x=>x.priceAed));return 12+8*(lead.budgetAed?Math.min(1,lead.budgetAed/cheapest):0.5);}
 const partial=PROPERTIES.some(x=>x.verified&&((lead.area&&x.area.toLowerCase()===String(lead.area).toLowerCase())||(lead.beds!=null&&x.beds===lead.beds)));
 return partial?8:0;}
export function qualify_lead(lead={}){const reasons=[],missing=[];
 const d=lead.timelineDays;
 const timeline=d==null?0:d<=30?30:d<=90?22:d<=180?14:d<=365?7:0;
 if(d==null)missing.push('timeline');else reasons.push('timeline '+d+'d: '+timeline+'/30');
 const fin=String(lead.finance||'').toLowerCase();
 const finance=(fin==='cash'||fin==='pre-approved')?20:fin.includes('mortgage')?10:fin?5:0;
 if(!fin)missing.push('cash or mortgage pre-approval');else reasons.push('finance '+lead.finance+': '+finance+'/20');
 if(!lead.budgetAed)missing.push('budget'); if(!lead.area)missing.push('preferred area');
 if(lead.beds==null)missing.push('bedrooms'); if(!lead.phone)missing.push('phone');
 const target=target_price(lead.area,lead.beds);
 const affordability=lead.budgetAed?Math.round(30*Math.pow(Math.min(1,lead.budgetAed/target),2)):0;
 if(lead.budgetAed)reasons.push('affordability '+aed(lead.budgetAed)+' vs ~'+aed(target)+' target ('+(lead.area||'Dubai')+', '+(lead.beds===0?'studio':lead.beds+'BR')+'): '+affordability+'/30');
 const fit=Math.round(inventory_fit(lead));
 reasons.push('inventory fit: '+fit+'/20');
 const score=timeline+finance+affordability+fit;
 let tier=score>=75?'hot':score>=45?'warm':'nurture';
 if(d!=null&&d>365)tier='nurture'; else if(d!=null&&d>180&&tier==='hot')tier='warm';
 const breakdown={timeline,finance,affordability,inventoryFit:fit,targetPriceAed:target};
 const id=lead.id||('LEAD-'+Math.abs([...String(lead.phone||lead.name||Date.now())].reduce((a,c)=>a*31+c.charCodeAt(0)|0,7)).toString(36).toUpperCase());
 const speedToLeadTarget=tier==='hot'?'contact within 5 minutes':tier==='warm'?'contact within 1 hour':'nurture cadence, no urgent call';
 const saved={...lead,id,score,tier,breakdown,reasons,missing,stage:tier==='hot'?'qualified-hot':tier==='warm'?'qualified-warm':'nurture',speedToLeadTarget};
 state.leads.set(id,saved);log('qualify_lead',lead,saved);return saved;}
export function match_properties(lead={}){const q=lead.score?lead:qualify_lead(lead);const scored=PROPERTIES.filter(p=>p.verified).map(p=>{let s=0;const why=[];
 if(q.budgetAed&&p.priceAed<=q.budgetAed){s+=35;why.push('within budget')}else if(q.budgetAed&&p.priceAed<=q.budgetAed*1.1){s+=18;why.push('within 10% of budget')}
 if(q.area&&p.area.toLowerCase()===q.area.toLowerCase()){s+=30;why.push('exact area')}
 if(q.beds!=null&&p.beds===q.beds){s+=20;why.push('exact bedrooms')}
 if(q.purpose==='invest'&&p.tags.includes('yield')){s+=10;why.push('investor tag')}
 if(q.purpose==='live'&&p.tags.includes('family')){s+=10;why.push('family tag')}
 if(p.status==='available'){s+=5;why.push('ready now')}
 return{property:p,matchScore:s,why};}).sort((a,b)=>b.matchScore-a.matchScore).slice(0,3);
 const honest=scored.length&&scored[0].matchScore>=50;const o={leadId:q.id,tier:q.tier,matches:scored,honestMatch:!!honest,guardrail:honest?'verified sample listings only; confirm availability before quoting':'no honest match in sample inventory: source more stock or widen budget/area, do not force a match'};log('match_properties',lead,o);return o;}
export function draft_follow_up({lead={},matches}={}){const q=lead.score?lead:qualify_lead(lead);const m=matches||match_properties(q).matches;const top=m[0]?.property;
 const text=`Greetings ${q.name||'there'}, thanks for your enquiry.\n\nBased on ${q.budgetAed?aed(q.budgetAed):'your budget'}${q.area?' in '+q.area:''}, I found ${m.length} options. First one: ${top?top.title+', '+top.area+', '+aed(top.priceAed):'to confirm'}.\n\nShall I send the details and book a viewing this week?`;
 const o={channel:'whatsapp',status:'draft_requires_human_approval',text,leadId:q.id};log('draft_follow_up',lead,o);return o;}
export function book_viewing({leadId,propertyId,slot,approved=false}={}){const chosen=slot||VIEWING_SLOTS[0];if(!VIEWING_SLOTS.includes(chosen))throw new Error('slot not available');
 const booking={id:'VIEW-'+(state.bookings.length+1),leadId,propertyId,slot:chosen,status:approved?'confirmed_sample':'pending_human_approval'};if(approved)state.bookings.push(booking);
 const o={booking,availableSlots:VIEWING_SLOTS,note:approved?'sample booking recorded, no invitation sent':'not booked yet: human must approve'};log('book_viewing',{leadId,propertyId,slot,approved},o);return o;}
export function update_crm({lead={},approved=false}={}){const q=lead.score?lead:qualify_lead(lead);const payload={object:'lead',externalId:q.id,fields:{name:q.name||null,phone:q.phone||null,email:q.email||null,budget_aed:q.budgetAed||null,area:q.area||null,beds:q.beds??null,purpose:q.purpose||null,finance:q.finance||null,timeline_days:q.timelineDays??null,score:q.score,tier:q.tier,stage:q.stage,source:'lead-agent-demo-v2-sample'},tags:[q.tier,q.area].filter(Boolean),nextTask:q.tier==='hot'?'Call within 5 minutes':'WhatsApp follow-up today'};
 const o={status:approved?'ready_to_push_sample':'draft_requires_human_approval',payload,dedupeKey:q.phone||q.email||q.id};log('update_crm',lead,o);return o;}
export function market_snapshot({area}={}){const r=PROPERTIES.filter(p=>p.verified&&(!area||p.area.toLowerCase().includes(area.toLowerCase())));const avg=r.length?Math.round(r.reduce((a,p)=>a+p.priceAed/p.sqft,0)/r.length):0;
 const o={sample:true,area:area||'Dubai sample set',listings:r.length,avgPricePerSqftAed:avg,priceRangeAed:r.length?[Math.min(...r.map(p=>p.priceAed)),Math.max(...r.map(p=>p.priceAed))]:[],note:'sample dataset only, not market advice'};log('market_snapshot',{area},o);return o;}
export function handoff_packet({lead={}}={}){const q=lead.score?lead:qualify_lead(lead);const matches=match_properties(q).matches;const draft=draft_follow_up({lead:q,matches});
 const o={lead:q,matches,draft,viewingSlots:VIEWING_SLOTS,crm:update_crm({lead:q}),brokerBrief:`${q.tier.toUpperCase()} ${q.score}/100. ${q.reasons.join('; ')}. Missing: ${q.missing.join(', ')||'none'}. Next: ${q.speedToLeadTarget}.`};log('handoff_packet',lead,o);return o;}
export function daily_brief(){const leads=[...state.leads.values()].sort((a,b)=>b.score-a.score);const o={hot:leads.filter(l=>l.tier==='hot'),warm:leads.filter(l=>l.tier==='warm'),bookings:state.bookings,auditCalls:state.audit.length,nextActions:leads.slice(0,5).map(l=>l.id+': '+l.speedToLeadTarget)};log('daily_brief',{},o);return o;}
export const TOOLS={discover_schema,search_properties,get_property,check_duplicate,qualify_lead,match_properties,draft_follow_up,book_viewing,update_crm,market_snapshot,handoff_packet,daily_brief};
export const TOOL_DEFS=[
['discover_schema','Use first. Learn areas, fields, permission tiers and guardrails before calling other tools.',{}],
['search_properties','Search verified sample Dubai properties by area, budget, beds, type.',{area:'string',budgetAed:'number',beds:'number',type:'string'}],
['get_property','Get one property by id with price per sqft.',{id:'string'}],
['check_duplicate','Check phone/email before creating a lead. Follow Up Boss dedupe pattern.',{phone:'string',email:'string'}],
['qualify_lead','Score a lead hot/warm/nurture with reasons and missing facts.',{name:'string',phone:'string',budgetAed:'number',area:'string',beds:'number',purpose:'string',finance:'string',timelineDays:'number'}],
['match_properties','Match a qualified lead to top 3 verified sample properties with reasons.',{budgetAed:'number',area:'string',beds:'number',purpose:'string'}],
['draft_follow_up','Draft WhatsApp follow-up. Draft only, human approves before sending.',{lead:'object'}],
['book_viewing','Book a viewing slot only when approved=true, otherwise pending approval.',{leadId:'string',propertyId:'string',slot:'string',approved:'boolean'}],
['update_crm','Build CRM payload with dedupe key. Draft unless approved=true.',{lead:'object',approved:'boolean'}],
['market_snapshot','Sample price-per-sqft snapshot by area. Not market advice.',{area:'string'}],
['handoff_packet','One broker brief: lead, matches, draft, slots, CRM payload.',{lead:'object'}],
['daily_brief','Hot/warm leads, bookings, next actions, audit count.',{}]
].map(([name,description,props])=>({name,description,inputSchema:{type:'object',properties:Object.fromEntries(Object.entries(props).map(([k,v])=>[k,{type:v}]))}}));

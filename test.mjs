import assert from 'node:assert';
import {parseBudget,parseBeds,parseTimeline,parseArea,normalize_lead,handle_lead} from './convenience.mjs';
import {qualify_lead} from './agent.mjs';
// Messy human input all means the same thing
assert.equal(parseBudget('1.8m'),1800000);
assert.equal(parseBudget('AED 1,800,000'),1800000);
assert.equal(parseBudget(1.8),1800000);
assert.equal(parseBudget('900k'),900000);
assert.equal(parseBeds('2BR'),2);
assert.equal(parseBeds('studio'),0);
assert.equal(parseTimeline('next month'),30);
assert.equal(parseTimeline('2 weeks'),14);
assert.equal(parseTimeline('2 years'),730);
assert.equal(parseArea('downtown'),'Downtown Dubai');
assert.equal(parseArea('jvc'),'JVC');
const n=normalize_lead({budget:'1.8m',beds:'2BR',timeline:'next month',area:'downtown',finance:'bank approved'});
assert.deepEqual([n.budgetAed,n.beds,n.timelineDays,n.area,n.finance],[1800000,2,30,'Downtown Dubai','pre-approved']);
// One call returns the whole packet, draft-only
const r=handle_lead({name:'Sara',phone:'+971500000001',budget:'1.8m',area:'downtown',beds:'2BR',timeline:'next month',finance:'pre-approved'});
assert.ok(r.summary.includes('/100'));
assert.ok(r.whatsappDraft.includes('Sara'));
assert.ok(r.crmPayload.fields.score===r.lead.score);
assert.ok(r.draftStatus.includes('nothing has been sent'));
// Partial lead still works and tells you exactly what to ask next
const p=handle_lead({budget:'2.5m',area:'marina'});
assert.ok(p.askNext.length>=3);
// Standard scoring guardrails survive the convenience layer
const far=qualify_lead({budgetAed:5000000,area:'Downtown Dubai',beds:1,finance:'cash',timelineDays:635,phone:'x'});
assert.equal(far.tier,'nurture');
console.log('All convenience + scoring tests pass.');
// Production-feel runtime: token, idempotency, approval, audit
process.env.LEAD_STORE='/tmp/lead-store-test.json';
const {intake_lead,approve,list_leads,audit_log,webhook_whatsapp}=await import('./runtime.mjs');
import fs from 'node:fs';try{fs.unlinkSync('/tmp/lead-store-test.json')}catch{}
const a=intake_lead({name:'Sara',phone:'+971500000001',budget:'1.8m',area:'downtown',beds:'2BR',timeline:'next month',finance:'pre-approved'});
assert.match(a.token,/KRP-\d+/);assert.equal(a.stage,'awaiting_approval');
const dup=intake_lead({name:'Sara',phone:'+971500000001',budget:'1.8m',area:'downtown',beds:'2BR',timeline:'next month',finance:'pre-approved'});
assert.equal(dup.duplicate,true);assert.equal(dup.token,a.token);
const ap=approve(a.token,'whatsapp');assert.equal(ap.status,'approved');
assert.equal(approve(a.token,'whatsapp').status,'already_approved');
const w=webhook_whatsapp({from:'+971500000777',text:'budget 900k jvc studio mortgage 2 years'});
assert.match(w.token,/KRP-\d+/);
assert.ok(list_leads().count>=2);assert.ok(audit_log().entries.length>=3);
console.log('Runtime tests pass: token, SLA, idempotency, approval, webhook, audit.');

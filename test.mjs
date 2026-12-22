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

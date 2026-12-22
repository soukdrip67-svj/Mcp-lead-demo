#!/usr/bin/env node
// Live API + dashboard. npm run api, then open http://localhost:8787
// POST /lead · GET /leads · GET /lead/KRP-1001 · POST /lead/KRP-1001/approve
// POST /webhook/whatsapp · GET /audit · GET /health
import http from 'node:http';
import {intake_lead,get_lead,list_leads,approve,audit_log,webhook_whatsapp} from './runtime.mjs';
const PORT=process.env.PORT||8787;
const json=(res,code,obj)=>{res.writeHead(code,{'content-type':'application/json'});res.end(JSON.stringify(obj,null,2));};
const body=req=>new Promise(r=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>{try{r(JSON.parse(d||'{}'))}catch{r({})}});});
const DASH=`<!doctype html><meta name=viewport content="width=device-width,initial-scale=1">
<title>Lead Agent — live queue</title>
<style>body{font-family:system-ui;margin:0;background:#0b0b0f;color:#f5f5f7;padding:24px}h1{font-size:28px;margin:0 0 4px}p{color:#a1a1aa}input,button{font-size:16px;padding:12px;border-radius:12px;border:1px solid #333;background:#17171d;color:#fff}button{background:#f5f5f7;color:#000;font-weight:600}form{display:flex;gap:8px;flex-wrap:wrap;margin:20px 0}input{flex:1;min-width:220px}.card{background:#17171d;border:1px solid #26262e;border-radius:16px;padding:16px;margin:12px 0}.hot{color:#ff9f0a}.warm{color:#ffd60a}.nurture{color:#64d2ff}small{color:#a1a1aa}</style>
<h1>Lead Agent</h1><p>Live queue · sample data · drafts only, human approves everything</p>
<form id=f><input id=t placeholder="Try: Sara budget 1.8m downtown 2br next month pre-approved" autocomplete=off><button>Intake lead</button></form>
<div id=q></div>
<script>
async function load(){const r=await fetch('/leads').then(x=>x.json());
 q.innerHTML=r.leads.map(l=>'<div class=card><b>'+l.token+'</b> <span class='+l.tier+'>'+l.tier.toUpperCase()+' '+l.score+'/100</span><br>'+(l.name||'Lead')+' · '+(l.area||'area TBC')+' · '+(l.budgetAed?'AED '+l.budgetAed.toLocaleString():'budget TBC')+'<br><small>Stage: '+l.stage+' · SLA due '+new Date(l.slaDueAt).toLocaleTimeString()+(l.overdue?' · OVERDUE':'')+'</small><br><button onclick="ap(\\''+l.token+'\\')">Approve WhatsApp draft</button></div>').join('')||'<p>No leads yet. Intake one above.</p>';}
async function ap(t){await fetch('/lead/'+t+'/approve',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'whatsapp'})});load();}
f.onsubmit=async e=>{e.preventDefault();await fetch('/webhook/whatsapp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({from:'+971500000099',text:t.value})});t.value='';load();};
load();setInterval(load,5000);
</script>`;
http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://x');
  try{
    if(req.method==='GET'&&u.pathname==='/'){res.writeHead(200,{'content-type':'text/html'});return res.end(DASH);}
    if(req.method==='GET'&&u.pathname==='/health')return json(res,200,{ok:true,version:'2.0.0',sample:true});
    if(req.method==='GET'&&u.pathname==='/leads')return json(res,200,list_leads());
    if(req.method==='GET'&&u.pathname==='/audit')return json(res,200,audit_log());
    if(req.method==='POST'&&u.pathname==='/lead')return json(res,201,intake_lead(await body(req),'api'));
    if(req.method==='POST'&&u.pathname==='/webhook/whatsapp')return json(res,201,webhook_whatsapp(await body(req)));
    const m=u.pathname.match(/^\/lead\/(KRP-\d+)(\/approve)?$/);
    if(m&&req.method==='GET')return json(res,200,get_lead(m[1]));
    if(m&&m[2]&&req.method==='POST'){const b=await body(req);return json(res,200,approve(m[1],b.action||'whatsapp',b.approvedBy||'broker'));}
    return json(res,404,{ok:false,error:'not found',routes:['GET /','GET /health','POST /lead','GET /leads','GET /lead/KRP-1001','POST /lead/KRP-1001/approve','POST /webhook/whatsapp','GET /audit']});
  }catch(e){return json(res,500,{ok:false,error:e.message});}
}).listen(PORT,()=>console.log('Lead Agent live at http://localhost:'+PORT+'  (dashboard, API, webhook)'));

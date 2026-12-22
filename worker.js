// Cloudflare Worker shape (sample). Same flow: POST /lead -> handoff packet. No real data, no sends.
import {handoff_packet,search_properties,market_snapshot} from './agent.mjs';
export default{async fetch(req){const u=new URL(req.url);
 if(req.method==='POST'&&u.pathname==='/lead'){const lead=await req.json();return Response.json(handoff_packet({lead}));}
 if(u.pathname==='/search')return Response.json(search_properties(Object.fromEntries(u.searchParams)));
 if(u.pathname==='/market')return Response.json(market_snapshot({area:u.searchParams.get('area')||undefined}));
 return Response.json({sample:true,routes:['POST /lead','GET /search?area=JVC&budgetAed=1500000','GET /market?area=Business Bay']});}};

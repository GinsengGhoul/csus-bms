/* Campus route graph from public OpenStreetMap data. No user position is sent. */
const CampusRouting = (() => {
  const query='[out:json][timeout:25];way[highway~"^(footway|path|pedestrian|living_street|service|residential|unclassified|tertiary|secondary|primary|road|track|cycleway)$"](38.548,-121.435,38.572,-121.409);out body;>;out skel qt;';
  const cacheKey='csus-campus-paths-v1'; let pending, cached, lastFailure=0;
  const rad=Math.PI/180, xy=p=>[p.lon*111195*Math.cos(38.56*rad),p.lat*111195];
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  async function load(){
    if(cached)return cached;
    if(pending)return pending;
    if(Date.now()-lastFailure<30000)throw Error('Path service retry cooldown');
    pending=(async()=>{
      let old;try{old=JSON.parse(localStorage.getItem(cacheKey)||'null');}catch(_){}
      if(old?.data?.elements?.length&&Date.now()-old.time<7*86400000)return cached=old.data;
      try{
        // Optional local snapshot for deployments where the public endpoint is blocked.
        try{const local=await fetch('campus-network.json',{credentials:'same-origin'});if(local.ok){const snapshot=await local.json();if(snapshot.elements?.some(e=>e.type==='way')&&!snapshot.remark)return cached=snapshot;}}catch(_){}
        const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),35000);
        let data;try{const response=await fetch('https://overpass.private.coffee/api/interpreter?data='+encodeURIComponent(query),{signal:controller.signal,credentials:'omit',referrerPolicy:'strict-origin'});if(!response.ok)throw Error('Path data HTTP '+response.status);data=await response.json();}finally{clearTimeout(timer);}
        if(!data.elements?.some(e=>e.type==='way')||data.remark)throw Error('Incomplete campus path data');
        try{localStorage.setItem(cacheKey,JSON.stringify({time:Date.now(),data}));}catch(_){}return cached=data;
      }catch(error){if(old?.data?.elements?.length)return cached=old.data;lastFailure=Date.now();throw error;}
    })();try{return await pending;}finally{pending=null;}
  }
  function allowed(t){const denied=new Set(['no','private','customers','permit','destination','delivery']);return !t.area?.match(/yes/) && t.highway!=='steps' && !denied.has(t.foot) && (!denied.has(t.access)||['yes','designated','permissive'].includes(t.foot)) && t.indoor!=='yes' && t.foot!=='use_sidepath';}
  class Heap{constructor(){this.a=[];}push(v){let i=this.a.length;this.a.push(v);while(i){let p=(i-1)>>1;if(this.a[p][0]<=v[0])break;this.a[i]=this.a[p];i=p;}this.a[i]=v;}pop(){let top=this.a[0],v=this.a.pop();if(this.a.length){let i=0;while(2*i+1<this.a.length){let j=2*i+1;if(j+1<this.a.length&&this.a[j+1][0]<this.a[j][0])j++;if(this.a[j][0]>=v[0])break;this.a[i]=this.a[j];i=j;}this.a[i]=v;}return top;}get length(){return this.a.length;}}
  function plan(data,origin,stops,mode='priority'){
    const nodes=new Map(), edges=new Map(), adj=new Map();
    for(const n of data.elements)if(n.type==='node'&&Number.isFinite(n.lon)&&Number.isFinite(n.lat))nodes.set(String(n.id),{ll:[n.lon,n.lat],xy:xy(n)});
    for(const w of data.elements)if(w.type==='way'&&allowed(w.tags||{}))for(let i=1;i<(w.nodes||[]).length;i++){
      const a=String(w.nodes[i-1]),b=String(w.nodes[i]);if(a===b||!nodes.has(a)||!nodes.has(b))continue;const key=[a,b].sort().join(':');if(!edges.has(key))edges.set(key,{a,b,splits:[]});
    }
    const connect=(a,b)=>{const cost=dist(nodes.get(a).xy,nodes.get(b).xy);if(!adj.has(a))adj.set(a,[]);if(!adj.has(b))adj.set(b,[]);adj.get(a).push([b,cost]);adj.get(b).push([a,cost]);};
    const points=[origin,...stops].map((p,i)=>{
      const q=xy(p);let best=null;
      for(const e of edges.values()){
        const a=nodes.get(e.a),b=nodes.get(e.b),dx=b.xy[0]-a.xy[0],dy=b.xy[1]-a.xy[1],den=dx*dx+dy*dy;if(!den)continue;
        const t=Math.max(0,Math.min(1,((q[0]-a.xy[0])*dx+(q[1]-a.xy[1])*dy)/den)),proj=[a.xy[0]+t*dx,a.xy[1]+t*dy],gap=dist(q,proj);
        if(!best||gap<best.gap)best={e,t,proj,gap,ll:[a.ll[0]+t*(b.ll[0]-a.ll[0]),a.ll[1]+t*(b.ll[1]-a.ll[1])]};
      }
      const actual=[p.lon,p.lat];if(!best||best.gap>100)return {p,actual,id:null,gap:best?.gap??Infinity};
      const id='snap'+i;nodes.set(id,{ll:best.ll,xy:best.proj});best.e.splits.push({id,t:best.t});return {p,actual,id,gap:best.gap,ll:best.ll};
    });
    for(const e of edges.values()){let prev=e.a;for(const s of e.splits.sort((a,b)=>a.t-b.t)){connect(prev,s.id);prev=s.id;}connect(prev,e.b);}
    function shortest(start){const d=new Map([[start,0]]),prev=new Map(),heap=new Heap();heap.push([0,start]);while(heap.length){const [v,u]=heap.pop();if(v!==d.get(u))continue;for(const [n,c] of adj.get(u)||[]){const next=v+c;if(next<(d.get(n)??Infinity)){d.set(n,next);prev.set(n,u);heap.push([next,n]);}}}return {d,prev};}
    const features=[], remaining=points.slice(1),ordered=[],unreachable=[];let from=points[0],total=0;
    const line=(coordinates,kind)=>{if(coordinates.length>1)features.push({type:'Feature',geometry:{type:'LineString',coordinates},properties:{kind}});};
    const connector=p=>{if(p.gap>1)line([p.actual,p.ll],'connector');};
    if(from.id)while(remaining.length){
      const {d,prev}=shortest(from.id),possible=remaining.filter(x=>x.id&&d.has(x.id));if(!possible.length)break;
      let next;
      if(mode==='fixed'||mode==='name'){next=remaining[0];if(!possible.includes(next)){unreachable.push(remaining.shift());continue;}}
      else {possible.sort((a,b)=>(mode==='priority'?(a.p.rank??2)-(b.p.rank??2):0)||(d.get(a.id)+a.gap)-(d.get(b.id)+b.gap)||a.p.name.localeCompare(b.p.name,'en',{numeric:true}));next=possible[0];}
      const path=[];for(let u=next.id;u!==undefined;u=prev.get(u)){path.push(nodes.get(u).ll);if(u===from.id)break;}path.reverse();line(path,'network');connector(from);connector(next);total+=d.get(next.id)+from.gap+next.gap;ordered.push(next);remaining.splice(remaining.indexOf(next),1);from=next;
    }
    unreachable.push(...remaining);const all=[...ordered,...unreachable];return {features,ids:all.map(x=>x.p.uuid),unreachable:unreachable.map(x=>x.p.uuid),total,connected:ordered.length};
  }
  return {load,plan};
})();
if(typeof module!=='undefined')module.exports=CampusRouting;

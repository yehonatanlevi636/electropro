// Counts only, no inputs, amounts, project names, error messages or personal content.
export const metrics=Object.freeze(['opens','offline_opens','voltage','section','breaker','quotes','pdf','reference','errors_runtime','errors_sync','errors_pdf']);
const dateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'});
export function localMonthDay(time=Date.now()){
 const p=Object.fromEntries(dateFormat.formatToParts(time).map(x=>[x.type,x.value]));
 return {month:p.year+'-'+p.month,day:Number(p.day)};
}
export function createUsageTracker(access,{store=localStorage,clock=Date.now,sourceId=()=>crypto.randomUUID()}={}){
 const key=id=>'electropro.usage.v1.'+id, flights=new Map(), lastAttempt=new Map();
 function read(id){try{const x=JSON.parse(store.getItem(key(id)));return x?.source&&x.months?x:null;}catch{return null;}}
 function write(id,x){try{store.setItem(key(id),JSON.stringify(x));return true;}catch{return false;}}
 function record(id,events=[]){
   try{
     if(!id||access.session()?.id!==id)return;
     const {month,day}=localMonthDay(clock());
     const x=read(id)||{source:sourceId(),months:{}};
     const row=x.months[month]||{days:0,counts:{},rev:0,ack:0};
     const old=row.days;
     row.days=(row.days|2**(day-1))>>>0;
     let changed=row.days!==old;
     for(const event of new Set(events)){
       if(!metrics.includes(event))continue;
       const n=row.counts[event]||0;
       if(n<1000000){row.counts[event]=n+1;changed=true;}
     }
     if(changed){row.rev++;x.months[month]=row;write(id,x);}
   }catch{/* telemetry never blocks work */}
 }
 async function sync(id,{force=false}={}){
   if(!id||access.session()?.id!==id)return false;
   if(flights.has(id))return flights.get(id);
   const x=read(id),now=clock();
   if(!x)return false;
   const interval=force?60000:3600000;
   if(now-Math.max(lastAttempt.get(id)??-Infinity,x.lastAttempt??-Infinity)<interval)return false;
   const batch=Object.entries(x.months).filter(([,r])=>r.rev>r.ack).sort().slice(0,12).map(([month,r])=>({month,days:r.days,counts:r.counts,rev:r.rev}));
   if(!batch.length)return false;
   lastAttempt.set(id,now);x.lastAttempt=now;write(id,x);
   const promise=(async()=>{
     try{
       const answer=await access.admin('sync-usage',{source:x.source,rows:batch.map(({rev,...r})=>r)});
       if(answer?.ok!==true)return false;
       const latest=read(id);
       if(latest?.source===x.source){
         for(const r of batch){const row=latest.months[r.month];if(row)row.ack=Math.max(row.ack||0,r.rev);}
         write(id,latest);
       }
       return true;
     }catch{return false;}finally{flights.delete(id);}
   })();flights.set(id,promise);return promise;
 }
 return {record,sync};
}
export function calculationMetrics(result){
 const events=[];
 if(result?.voltage&&Number.isFinite(result.voltage.percent))events.push('voltage');
 if(Number.isFinite(result?.size)&&result.size>0)events.push('section');
 if(Number.isFinite(result?.rating)&&result.rating>0)events.push('breaker');
 return events;
}

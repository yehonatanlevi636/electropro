// Local per-account latest activity only; no calculations, quotes, or event history.
const HOUR=3600000,RETRY=15*60000;
export function createActivityTracker(access,{store=localStorage,clock=Date.now}={}){
  const flights=new Map();
  const key=id=>'electropro.activity.v1.'+id;
  const read=id=>{try{return JSON.parse(store.getItem(key(id)))||{};}catch{return {};}};
  const write=(id,data)=>{try{store.setItem(key(id),JSON.stringify(data));}catch{}};
  function record(id,{force=false}={}){
    if(!id)return;
    const state=read(id),now=clock();
    if(force||!Number.isFinite(state.recorded)||now-state.recorded>=HOUR||now<state.recorded){
      write(id,{...state,recorded:now,pending:now});
    }
  }
  async function sync(id,{force=false}={}){
    if(!id||access.session()?.id!==id)return false;
    if(flights.has(id))return flights.get(id);
    const state=read(id),now=clock();
    if(!Number.isFinite(state.pending))return false;
    if(!force&&(now-(state.attempted??-Infinity)<RETRY||now-(state.uploaded??-Infinity)<HOUR))return false;
    write(id,{...state,attempted:now});
    const promise=(async()=>{
      try{
        const result=await access.admin('sync-activity',{activityAt:new Date(state.pending).toISOString()});
        if(result?.ok!==true)return false;
        const latest=read(id);
        // A new local event may have been recorded while this request was running.
        write(id,{...latest,uploaded:clock(),pending:latest.pending===state.pending?null:latest.pending});
        return true;
      }catch{return false;}
      finally{flights.delete(id);}
    })();
    flights.set(id,promise);
    return promise;
  }
  return {record,sync};
}

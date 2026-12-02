import {readFile,writeFile,rename} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {CORE,todayRome,next,fetchDay} from './source.mjs';

// All dates up to this boundary belong to the curated, immutable archive.
const BASE_LAST='2026-11-24';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const datePattern=/^\d{4}-\d{2}-\d{2}$/;
const validDate=d=>datePattern.test(d)&&!Number.isNaN(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const numeric=s=>s===''?null:Number(s);

export async function updateData(csv,meta,now=new Date(),fetcher=fetch){
  const [header,...lines]=csv.trimEnd().split(/\r?\n/),fields=header.split(';');
  if(fields[0]!=='data'||!CORE.every(k=>fields.includes(k)))throw Error('Schema CSV inatteso');
  const records=new Map();
  for(const line of lines){
    const values=line.split(';'),day=values[0];
    if(!validDate(day)||values.length!==fields.length||records.has(day)||values.slice(1).some(v=>v!==''&&!Number.isFinite(Number(v))))throw Error('Archivio non valido: '+day);
    records.set(day,{line,row:Object.fromEntries(fields.map((k,i)=>[k,i===0?day:numeric(values[i])]))});
  }
  if(!records.has(BASE_LAST))throw Error('Archivio storico di base assente');
  const yesterday=next(todayRome(now),-1),dateSet=new Set(),missing=[];
  // Recent gaps are retried on each run. Older gaps are processed separately
  // using a rotating cursor, so a prolonged outage is not forgotten forever.
  const first=next(BASE_LAST,1),recent=next(yesterday,-7)>first?next(yesterday,-7):first;
  for(let d=first;d<=yesterday;d=next(d,1))if(!records.has(d))missing.push(d);
  for(const d of missing)if(d>=recent)dateSet.add(d);
  if(yesterday>BASE_LAST)dateSet.add(yesterday);
  const old=missing.filter(d=>d<recent),cursor=meta.sync?.backfillCursor??'';
  const rotated=[...old.filter(d=>d>cursor),...old.filter(d=>d<=cursor)],batch=rotated.slice(0,7);
  for(const d of batch)dateSet.add(d);
  const targets=[...dateSet].sort(),checks=[];
  for(const day of targets){
    try{
      const row=await fetchDay(day,fetcher),previous=records.get(day);
      if(previous){
        if(CORE.some(k=>previous.row[k]!==row[k]))throw Error('Valore pubblicato variato rispetto all’archivio; revisione manuale necessaria');
        checks.push({day,state:'verified',note:'Dati già presenti, verificati senza duplicazione'});
      }else{
        records.set(day,{row,line:fields.map(k=>row[k]??'').join(';')});
        checks.push({day,state:'added',note:'Report e 48 campioni semiorari concordanti'});
      }
    }catch(e){checks.push({day,state:'warning',note:String(e.message).slice(0,250)})}
  }
  const result=[...records.values()].sort((a,b)=>a.row.data.localeCompare(b.row.data));
  const added=checks.filter(x=>x.state==='added').length,issues=checks.filter(x=>x.state==='warning');
  const lastValid=result.filter(x=>CORE.every(k=>x.row[k]!=null)).at(-1)?.row.data??null;
  const remaining=missing.filter(d=>!records.has(d)).length;
  const ok=issues.length===0&&remaining===0&&lastValid===yesterday;
  const lagDays=lastValid?Math.max(0,Math.round((Date.parse(yesterday)-Date.parse(lastValid))/86400000)):null;
  const sync={state:ok?'ok':'warning',lastAttempt:now.toISOString(),lastValid,target:yesterday,lagDays,added,checks,remaining,backfillCursor:batch.at(-1)??cursor,lastSuccess:ok?now.toISOString():meta.sync?.lastSuccess??null,message:ok?(added===1?'1 nuova giornata verificata e archiviata.':added>1?added+' nuove giornate verificate e archiviate.':'Ultimo giorno concluso verificato; nessun duplicato.'):[lagDays>0?'Archivio in ritardo di '+lagDays+(lagDays===1?' giorno.':' giorni.'):'Ultima giornata conclusa presente in archivio.',remaining?remaining+(remaining===1?' giornata ancora non acquisita':' giornate ancora non acquisite')+' dal 25/11/2026.':'',issues.length?issues.map(x=>x.day+' ('+x.note+')').join('; '):'','Lo storico valido è conservato.'].filter(Boolean).join(' · ')};
  const updated={...meta,marebello:{...meta.marebello,count:result.length,first:result[0].row.data,last:result.at(-1).row.data,values:Object.fromEntries(fields.slice(1).map(k=>[k,result.filter(x=>x.row[k]!=null).length]))},sync};
  return {csv:header+'\n'+result.map(x=>x.line).join('\n')+'\n',meta:updated};
}

async function atomic(path,data){const temp=path+'.tmp';await writeFile(temp,data,'utf8');await rename(temp,path)}
// Publish one indivisible public snapshot. The reserve site consumes only
// this bundle, not a second acquisition from MeteoSystem.
export function archiveBundle(csv,metadata,html){
  const release=html.match(/<strong\b[^>]*\bid="app-release"[^>]*>(V\d+\.\d+\.\d+)<\/strong>/)?.[1];
  if(!release)throw Error('Release visibile mancante nell’intestazione');
  return {schema:1,release,sha256:createHash('sha256').update(csv,'utf8').digest('hex'),csv,metadata:{...metadata,release}};
}
async function main(){
  const archive=resolve(ROOT,'data/marebello.csv'),metadata=resolve(ROOT,'data/metadata.json'),log=resolve(ROOT,'data/sync-checks.json');
  const csv=await readFile(archive,'utf8'),meta=JSON.parse(await readFile(metadata,'utf8'));
  const history=JSON.parse(await readFile(log,'utf8'));
  const result=await updateData(csv,meta);
  const bundle=archiveBundle(result.csv,result.meta,await readFile(resolve(ROOT,'index.html'),'utf8'));
  result.meta=bundle.metadata;
  await atomic(archive,result.csv);
  await atomic(metadata,JSON.stringify(result.meta,null,2)+'\n');
  await atomic(log,JSON.stringify([...history,{at:result.meta.sync.lastAttempt,...result.meta.sync}].slice(-60),null,2)+'\n');
  // Generated output only: Actions copies data/ into its Pages artifact, but
  // commits only the canonical CSV/metadata/log. No duplicate tracked archive.
  await atomic(resolve(ROOT,'data/archive-bundle.json'),JSON.stringify(bundle)+'\n');
  console.log(JSON.stringify(result.meta.sync,null,2));
  if(result.meta.sync.state==='warning')console.warn('::warning::Acquisizione parziale: verificare data/metadata.json e data/sync-checks.json');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await main();

// MeteoSystem ingestion: the same conservative validation as the Marebello
// private site's Worker. No historical interpolation or estimated observations.
const BASE_URL='https://www.meteosystem.com/dati/rimini/';
const MONTHS=['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno','Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'];
export const CORE=['t_media','t_min','t_max','precipitazioni','umidita','vento_medio','raffica'];
const REPORT_KEYS=['Avg Temp','Min','Max','Pioggia','Avg UR','Avg Vento','Raffica'];
const LIMITS=[[-65,60],[-65,60],[-65,60],[0,1000],[0,100],[0,350],[0,350]];
export const next=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+86400000*n).toISOString().slice(0,10);
export function todayRome(now){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);const m=Object.fromEntries(parts.map(p=>[p.type,p.value]));return m.year+'-'+m.month+'-'+m.day}
const val=s=>s!=null&&/^[+-]?\d+(?:[.,]\d+)?$/.test(String(s).trim())?Number(String(s).replace(',','.')):null;
const round=n=>Math.round(n*100)/100;
const valid=(v,lo,hi)=>v!=null&&v>=lo&&v<=hi;
const clean=s=>s.replace(/<[^>]*>/g,'').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
function rows(html){return [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(r=>[...r[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c=>clean(c[1])))}
export function reportValues(html,date){
  const y=date.slice(0,4),m=Number(date.slice(5,7)),day=Number(date.slice(8));
  if(!new RegExp('Report\\s+Mensile\\s+di\\s*'+MONTHS[m-1]+'\\s+'+y,'i').test(clean(html)))throw Error('Il titolo del report non corrisponde al mese richiesto');
  const table=rows(html),h=table.find(r=>r[0]==='Data'&&REPORT_KEYS.every(k=>r.includes(k)));
  if(!h)throw Error('Intestazione del report non riconosciuta');
  const found=table.filter(r=>/^\d{1,2}$/.test(r[0])&&+r[0]===day&&r.length===h.length),candidates=[];
  for(const r of found){
    const nums=REPORT_KEYS.map(k=>val(r[h.indexOf(k)]));
    if(!nums.every((v,i)=>valid(v,...LIMITS[i]))||nums[1]>nums[0]+.1||nums[0]>nums[2]+.1)continue;
    const rad=val(r[h.indexOf('Avg Rad')]);
    const item={data:date,...Object.fromEntries(CORE.map((k,i)=>[k,nums[i]])),radiazione_media:valid(rad,0,1500)?rad:null};
    if(!candidates.some(x=>JSON.stringify(x)===JSON.stringify(item)))candidates.push(item);
  }
  if(!candidates.length)throw Error('Report giornaliero assente o non valido');
  return candidates;
}
export function rawValues(html,date){
  const t=rows(html),h=t.find(r=>r[0]==='Data'&&r[1]==='Ora'&&['Temp','Max','Min','Umidita','Vento Medio','Raffica','Pioggia'].every(k=>r.includes(k)));
  if(!h)throw Error('Intestazione archivio semiorario non riconosciuta');
  const [Y,M,D]=date.split('-').map(Number),following=next(date,1),slots=new Map();
  // MeteoSystem timestamps intervals at their END: the NOAA day D runs
  // from 00:30 on D through 00:00 on D+1, not 00:00–23:30 on D.
  for(const row of t){
    const dt=row[0]?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/),tm=row[1]?.match(/^(\d{1,2}):(00|30)$/);
    if(!dt||!tm||+tm[1]>23||row.length!==h.length)continue;
    const rowDate=dt[3]+'-'+dt[2].padStart(2,'0')+'-'+dt[1].padStart(2,'0');
    const slot=(+tm[1])*2+(tm[2]==='30'?1:0);
    const key=rowDate===date&&slot>0?slot:rowDate===following&&slot===0?48:null;
    if(key===null)continue;
    const prior=slots.get(key);
    if(prior&&prior.join('|')!==row.join('|'))throw Error('Rilevazioni semiorarie duplicate discordanti');
    slots.set(key,row);
  }
  if(slots.size!==48)throw Error('Copertura semioraria '+slots.size+'/48; giornata da verificare');
  if((M===3||M===10)&&D>=25&&new Date(date+'T12:00:00Z').getUTCDay()===0)throw Error('Giorno di cambio ora: verificare manualmente il fuso dei campioni');
  const values=[...slots.values()];
  const extract=(key,lo,hi)=>{const result=values.map(r=>val(r[h.indexOf(key)]));return result.every(v=>valid(v,lo,hi))?result:null};
  const avg=a=>a?round(a.reduce((s,v)=>s+v,0)/a.length):null;
  const max=a=>a?Math.max(...a):null,min=a=>a?Math.min(...a):null,sum=a=>a?round(a.reduce((s,v)=>s+v,0)):null;
  const out={t_media:avg(extract('Temp',-65,60)),t_min:min(extract('Min',-65,60)),t_max:max(extract('Max',-65,60)),precipitazioni:sum(extract('Pioggia',0,1000)),umidita:avg(extract('Umidita',0,100)),vento_medio:avg(extract('Vento Medio',0,350)),raffica:max(extract('Raffica',0,350)),pressione_media:avg(extract('Pressione',800,1100)),dew_point_media:avg(extract('Dew Point',-80,60)),uv_max_semiorario:max(extract('UV',0,25)),radiazione_picco:max(extract('Rad.Sol.',0,1600)),intensita_pioggia_max:max(extract('Intensita',0,1000))};
  if(CORE.some(k=>out[k]==null))throw Error('Valori meteorologici mancanti o fuori intervallo nelle rilevazioni originali');
  return out;
}
export function reconcile(candidates,raw){
  const tol=[.16,.11,.11,.16,.61,.16,.16];
  const matched=candidates.filter(r=>CORE.every((k,i)=>Math.abs(r[k]-raw[k])<=tol[i]));
  if(matched.length!==1)throw Error('Report e archivio semiorario non concordanti in modo univoco');
  return {...matched[0],...Object.fromEntries(Object.entries(raw).filter(([k])=>!CORE.includes(k)))};
}
async function sourceFetch(url,options={},fetcher=fetch){
  const response=await fetcher(url,{...options,signal:AbortSignal.timeout(20000),headers:{Accept:'text/html',...(options.headers??{})}});
  if(!response.ok)throw Error('Sorgente HTTP '+response.status);
  const data=await response.text();if(data.length>2e6)throw Error('Dimensione risposta inattesa');return data;
}
export async function fetchDay(day,fetcher=fetch){
  const [y,m,d]=day.split('-'),month=m+'-'+y;
  // Query an explicit three-calendar-day window D-1 through D+1. The source
  // may stop at 23:30 on the requested end date, especially at month/year
  // boundaries. D+1 00:00 must be retrieved as a real observation of day D.
  const [sy,sm,sd]=next(day,-1).split('-');
  const [ey,em,ed]=next(day,1).split('-');
  const form=new URLSearchParams({gg2:sd,mm2:sm,aa2:sy.slice(-2),gg:ed,mm:em,aa:ey.slice(-2),OK:'Vai'});
  const headers={'Cache-Control':'no-cache','Pragma':'no-cache'};
  const raw=rawValues(await sourceFetch(BASE_URL+'scriptarchivio.php',{method:'POST',body:form,headers:{...headers,'Content-Type':'application/x-www-form-urlencoded'}},fetcher),day);
  const candidates=reportValues(await sourceFetch(BASE_URL+'scriptarchivionoaa.php?mesi='+month,{headers},fetcher),day);
  return reconcile(candidates,raw);
}

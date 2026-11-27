export const VARS = {
  t_media:{label:'Temperatura media',unit:'°C',agg:'mean',headers:['t_media','tmed','tmean','temp_media','temperatura_media','t_avg','tavg']},
  t_min:{label:'Temperatura minima',unit:'°C',agg:'mean',headers:['t_min','tmin','temp_min','temperatura_minima']},
  t_max:{label:'Temperatura massima',unit:'°C',agg:'mean',headers:['t_max','tmax','temp_max','temperatura_massima']},
  precipitazioni:{label:'Precipitazioni',unit:'mm',agg:'sum',headers:['precipitazioni','precipitazione','precip','precip_mm','pioggia','rain','rain_mm','rr']},
  umidita:{label:'Umidità relativa',unit:'%',agg:'mean',headers:['umidita','umidita_relativa','ur','rh','humidity']},
  vento_medio:{label:'Vento medio',unit:'km/h',agg:'mean',headers:['vento_medio','vento','wind','wind_speed']},
  raffica:{label:'Raffica massima',unit:'km/h',agg:'max',headers:['raffica','raffica_massima','gust','wind_gust']},
  radiazione_media:{label:'Radiazione solare media',unit:'W/m²',agg:'mean',headers:['radiazione_media','avg_rad']},
  pressione_media:{label:'Pressione media pubblicata',unit:'hPa',agg:'mean',headers:['pressione_media']},
  dew_point_media:{label:'Punto di rugiada medio',unit:'°C',agg:'mean',headers:['dew_point_media']},
  uv_max_semiorario:{label:'UV massimo (campioni semiorari)',unit:'UVI',agg:'max',headers:['uv_max_semiorario']},
  radiazione_picco:{label:'Radiazione massima (campioni semiorari)',unit:'W/m²',agg:'max',headers:['radiazione_picco']},
  intensita_pioggia_max:{label:'Intensità pioggia massima riportata',unit:'mm/h',agg:'max',headers:['intensita_pioggia_max']}
};
export const KEYS = Object.keys(VARS);
const DAY=86400000;
export const daysInMonth=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate();
export const iso=d=>d.toISOString().slice(0,10);
const dateOf=s=>new Date(s+'T00:00:00Z');
const plusDay=s=>iso(new Date(dateOf(s).getTime()+DAY));
const monthFirst=s=>s.slice(0,7)+'-01';
const yearFirst=s=>s.slice(0,4)+'-01-01';
export const monthLast=s=>s.slice(0,7)+'-'+String(daysInMonth(+s.slice(0,4),+s.slice(5,7))).padStart(2,'0');
function nextMonth(s){const d=dateOf(monthFirst(s));d.setUTCMonth(d.getUTCMonth()+1);return iso(d)}
const nextYear=s=>String(+s.slice(0,4)+1)+'-01-01';
const minDate=(a,b)=>a<b?a:b,maxDate=(a,b)=>a>b?a:b;
const yearLast=s=>s.slice(0,4)+'-12-31';
export function validDate(s){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||+s.slice(0,4)<1000)return false;
  const [y,m,d]=s.split('-').map(Number);return m>=1&&m<=12&&d>=1&&d<=daysInMonth(y,m)
}
function cleanDate(s){
  s=s.trim();
  if(/^\d{4}-\d{2}$/.test(s)&&validDate(s+'-01'))return {key:s,kind:'monthly'};
  const it=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if(it)s=it[3]+'-'+it[2].padStart(2,'0')+'-'+it[1].padStart(2,'0');
  if(validDate(s))return {key:s,kind:'daily'};
  throw Error('data non valida: usa AAAA-MM-GG o AAAA-MM')
}
function parseRows(text,sep){
  text=text.replace(/^\uFEFF/,'');const out=[];let row=[],value='',quoted=false,closed=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){if(c==='"'){if(text[i+1]==='"'){value+='"';i++}else{quoted=false;closed=true}}else value+=c;continue}
    if(c===sep){row.push(value.trim());value='';closed=false;continue}
    if(c==='\r'||c==='\n'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(value.trim());if(row.some(v=>v!==''))out.push(row);row=[];value='';closed=false;continue}
    if(c==='"'&&value.trim()===''&&!closed){quoted=true;value='';continue}
    if(closed&&c.trim()!=='')throw Error('caratteri dopo un campo tra virgolette');
    if(c==='"')throw Error('virgolette non valide nel CSV');
    if(!closed)value+=c;
  }
  if(quoted)throw Error('virgolette non chiuse nel CSV');
  row.push(value.trim());if(row.some(v=>v!==''))out.push(row);
  return out
}
function getRows(text){
  if(typeof text!=='string'||!text.trim())throw Error('file vuoto');
  let best=null;
  for(const sep of [';',',','\t']){try{const rows=parseRows(text,sep);if(rows.length&&(!best||rows[0].length>best.rows[0].length))best={rows,sep}}catch(e){/* try other delimiters */}}
  if(!best||best.rows[0].length<2)throw Error('CSV non riconosciuto: usa ;, virgola o tabulazione');
  return best.rows
}
const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,'_').replace(/[-.]/g,'_').trim();
function column(headers,aliases){const indices=headers.map((h,i)=>aliases.includes(h)?i:-1).filter(i=>i>=0);if(indices.length>1)throw Error('colonne duplicate per '+aliases[0]);return indices[0]??-1}
function numeric(raw,key){
  const s=String(raw??'').trim();
  if(!s||/^(?:na|n\/a|n\/d|nd|nan|null)$/i.test(s))return null;
  if(!/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(s))throw Error('valore non numerico in '+key);
  const val=Number(s.replace(',','.'));
  if(!Number.isFinite(val))throw Error('valore non finito in '+key);
  if(['precipitazioni','vento_medio','raffica','umidita','radiazione_media','pressione_media','uv_max_semiorario','radiazione_picco','intensita_pioggia_max'].includes(key)&&val<0)throw Error('valore negativo in '+key);
  if(key==='umidita'&&val>100)throw Error('umidità superiore al 100%');
  return val
}
export function parseCSV(text,type,source=''){
  const rows=getRows(text),header=rows.shift().map(normalize);
  if(!rows.length)throw Error('il file contiene soltanto le intestazioni');
  const cols=Object.fromEntries(KEYS.map(k=>[k,column(header,VARS[k].headers)]));
  const vars=KEYS.filter(k=>cols[k]>=0);
  if(!vars.length)throw Error('nessuna variabile riconosciuta. Scarica il modello CSV.');
  const dateCol=column(header,['data','date','giorno','date_iso','mese_anno']);
  const periodCol=column(header,['periodo','climatologia','baseline','reference','period']);
  const monthCol=column(header,['mese','month']);
  if(type==='obs'&&dateCol<0)throw Error('manca la colonna data');
  if(type==='norm'&&(periodCol<0||monthCol<0))throw Error('mancano le colonne periodo e/o mese');
  let kind=null;const seen=new Set(),data=[],errors=[];
  for(let i=0;i<rows.length;i++){
    const row=rows[i];
    try{
      if(row.length>header.length||row.length< (type==='obs'?dateCol+1:Math.max(periodCol,monthCol)+1))throw Error('numero di colonne non coerente');
      const values=Object.fromEntries(vars.map(k=>[k,numeric(row[cols[k]],k)]));
      let key,record;
      if(type==='obs'){
        const dt=cleanDate(row[dateCol]);if(kind&&kind!==dt.kind)throw Error('date giornaliere e mensili mescolate');
        kind=dt.kind;key=dt.key;record={date:key,...values};
      }else{
        const period=row[periodCol].trim(),monthStr=row[monthCol].trim(),month=Number(monthStr);
        if(!period||period.length>80)throw Error('periodo climatologico assente o troppo lungo');
        if(!/^\d{1,2}$/.test(monthStr)||!Number.isInteger(month)||month<1||month>12)throw Error('mese non valido: usa un numero da 1 a 12');
        key=JSON.stringify([period,month]);record={period,month,...values};
      }
      if(seen.has(key))throw Error('record duplicato: '+(type==='obs'?key:record.period+' / '+record.month));
      seen.add(key);data.push(record);
    }catch(e){errors.push('Record '+(i+2)+': '+e.message)}
  }
  if(errors.length)throw Error(errors.slice(0,8).join('\n')+(errors.length>8?'\n… e altri '+(errors.length-8)+' errori.':''));
  const available=vars.filter(k=>data.some(r=>r[k]!=null));
  if(!available.length)throw Error('nessun valore numerico disponibile nel file');
  if(type==='obs')data.sort((a,b)=>a.date.localeCompare(b.date));
  else data.sort((a,b)=>a.period.localeCompare(b.period)||a.month-b.month);
  return {type,kind:type==='obs'?kind:'monthly',source,importedAt:new Date().toISOString(),vars,available,rows:data}
}
export function bounds(obs){
  if(!obs?.rows.length)return null;
  const first=obs.rows[0].date,last=obs.rows.at(-1).date;
  return obs.kind==='monthly'?{start:first+'-01',end:monthLast(last)}:{start:first,end:last}
}
function combine(items,agg){
  if(!items.length||items.some(x=>x.value==null))return null;
  if(agg==='sum')return items.reduce((s,x)=>s+x.value,0);
  if(agg==='max')return items.reduce((max,x)=>Math.max(max,x.value),-Infinity);
  return items.reduce((s,x)=>s+x.value*x.weight,0)/items.reduce((s,x)=>s+x.weight,0)
}
function* periods(start,end,mode){
  let cur=mode==='daily'?start:mode==='monthly'?monthFirst(start):yearFirst(start);
  while(cur<=end){
    const last=mode==='daily'?cur:mode==='monthly'?monthLast(cur):yearLast(cur);
    yield{start:cur,end:last,key:mode==='daily'?cur:mode==='monthly'?cur.slice(0,7):cur.slice(0,4)};
    if(last>=end)break;
    cur=mode==='daily'?plusDay(cur):mode==='monthly'?nextMonth(cur):nextYear(cur);
  }
}
function referenceFor(normMap,variable,period,mode,completeWindow){
  if(!completeWindow||mode==='daily'||!normMap.size)return null;
  // Una climatologia delle raffiche massime mensili non determina il massimo annuale climatologico.
  if(VARS[variable].agg==='max'&&mode==='annual')return null;
  const items=[];
  for(const month of periods(period.start,period.end,'monthly')){
    items.push({value:normMap.get(+month.start.slice(5,7))?.[variable]??null,weight:daysInMonth(+month.start.slice(0,4),+month.start.slice(5,7))});
  }
  return combine(items,VARS[variable].agg)
}
export function calculate({obs,norm,variable,mode,start,end,baseline}){
  if(!obs||!VARS[variable]||!validDate(start)||!validDate(end)||start>end)return [];
  if(obs.kind==='monthly'&&mode==='daily')return [];
  if((dateOf(end)-dateOf(start))/DAY>100000)throw Error('Intervallo troppo esteso: seleziona al massimo circa 273 anni.');
  const obsMap=new Map(obs.rows.map(r=>[r.date,r]));
  const normMap=new Map((norm?.rows??[]).filter(r=>r.period===baseline).map(r=>[r.month,r]));
  const result=[];
  for(const period of periods(start,end,mode)){
    const completeWindow=period.start>=start&&period.end<=end;
    const partialStart=maxDate(start,period.start),partialEnd=minDate(end,period.end);
    const items=[];let valid=0,expected=0,missing=0,weight=0;
    for(const p of periods(period.start,period.end,obs.kind)){
      expected++;
      // Il dato mensile è utilizzabile solo se comprende un mese interamente selezionato.
      const included=p.start>=partialStart&&p.end<=partialEnd;
      const value=included?(obsMap.get(p.key)?.[variable]??null):null;
      const w=obs.kind==='daily'?1:daysInMonth(+p.start.slice(0,4),+p.start.slice(5,7));
      if(value!=null)valid++;else if(included)missing++;
      items.push({value,weight:w});weight+=w;
    }
    const observed=completeWindow&&valid===expected?combine(items,VARS[variable].agg):null;
    const reference=referenceFor(normMap,variable,period,mode,completeWindow);
    const anomaly=observed!=null&&reference!=null?observed-reference:null;
    const percent=anomaly!=null&&variable==='precipitazioni'&&reference>0?100*anomaly/reference:null;
    result.push({...period,observed,reference,anomaly,percent,valid,expected,missing,weight,completeWindow});
  }
  return result
}
export function summarize(rows,variable){
  const agg=VARS[variable].agg,valid=rows.filter(r=>r.observed!=null);
  const observed=combine(rows.map(r=>({value:r.observed,weight:r.weight})),agg);
  // Per la raffica non si aggregano le climatologie degli estremi mensili su finestre più lunghe.
  const reference=agg==='max'&&rows.length!==1?null:combine(rows.map(r=>({value:r.reference,weight:r.weight})),agg);
  const anomaly=observed!=null&&reference!=null?observed-reference:null;
  let high=null,low=null;
  for(const r of valid){if(!high||r.observed>high.observed)high=r;if(!low||r.observed<low.observed)low=r}
  return {observed,reference,anomaly,percent:variable==='precipitazioni'&&anomaly!=null&&reference>0?100*anomaly/reference:null,high,low,valid:valid.length,expected:rows.length,rawValid:rows.reduce((s,r)=>s+r.valid,0),rawExpected:rows.reduce((s,r)=>s+r.expected,0),missing:rows.reduce((s,r)=>s+r.missing,0),partial:rows.filter(r=>!r.completeWindow).length,matched:rows.filter(r=>r.anomaly!=null).length}
}
export function linearTrend(annual){
  const points=annual.filter(r=>r.observed!=null).map(r=>[Number(r.key),r.observed]);
  if(points.length<3)return null;
  const n=points.length,xbar=points.reduce((s,p)=>s+p[0],0)/n,ybar=points.reduce((s,p)=>s+p[1],0)/n;
  const denom=points.reduce((s,p)=>s+(p[0]-xbar)**2,0);
  if(!denom)return null;
  const slope=points.reduce((s,p)=>s+(p[0]-xbar)*(p[1]-ybar),0)/denom;
  const intercept=ybar-slope*xbar;
  return {slope,perDecade:slope*10,intercept,n,first:points[0][0],last:points.at(-1)[0]}
}

// Calendar-date alignment (not ordinal day): 1 March is always 1 March.
// Cumulative rain is undefined beyond the first missing observation in a year.
export function annualProfile(obs,variable,mode,year,baseline='',norm=null){
  if(!obs||!['monthly','daily'].includes(mode)||!Number.isInteger(year))return [];
  const rows=calculate({obs,norm,variable,mode,baseline,start:`${year}-01-01`,end:`${year}-12-31`});
  let total=0,referenceTotal=0,complete=true,referenceComplete=true;
  return rows.map(r=>{
    let value=r.observed,reference=r.reference;
    if(variable==='precipitazioni'){
      if(value==null)complete=false;else total+=value;
      if(reference==null)referenceComplete=false;else referenceTotal+=reference;
      value=complete?total:null;reference=referenceComplete?referenceTotal:null;
    }
    return {key:r.key.slice(5),value,reference,valid:r.valid,expected:r.expected};
  });
}
export function historicalProfile(obs,variable,mode,years){
  const byDate=new Map();
  for(const year of years){
    for(const r of annualProfile(obs,variable,mode,year))if(r.value!=null){
      if(!byDate.has(r.key))byDate.set(r.key,[]);
      byDate.get(r.key).push({year,value:r.value});
    }
  }
  const result=new Map();
  for(const [key,items] of byDate){
    items.sort((a,b)=>a.value-b.value);
    const n=items.length,quantile=p=>{const i=(n-1)*p,lo=Math.floor(i),hi=Math.ceil(i);return items[lo].value+(items[hi].value-items[lo].value)*(i-lo)};
    result.set(key,{n,min:items[0].value,minYear:items.filter(i=>i.value===items[0].value).map(i=>i.year),max:items.at(-1).value,maxYear:items.filter(i=>i.value===items.at(-1).value).map(i=>i.year),mean:items.reduce((s,i)=>s+i.value,0)/n,median:quantile(.5),q25:quantile(.25),q75:quantile(.75),values:items.map(i=>i.value)});
  }
  return result;
}
const escapeCSV=v=>v==null?'':String(v).includes(';')||/[\r\n"]/.test(String(v))?'"'+String(v).replace(/"/g,'""')+'"':String(v);
export function csvString(rows){return '\uFEFF'+rows.map(r=>r.map(escapeCSV).join(';')).join('\r\n')+'\r\n'}
export function exportData(data){const base=data.type==='obs'?['data']:['periodo','mese'];return csvString([base.concat(data.vars),...data.rows.map(r=>(data.type==='obs'?[r.date]:[r.period,r.month]).concat(data.vars.map(k=>r[k])))])}
export function template(type){return csvString([[(type==='obs'?'data':'periodo'),...(type==='obs'?[]:['mese']),...KEYS]])}

// Registry of transparent fixed-threshold indices; easy to extend without modifying the chart engine.
export const INDEX_DEFINITIONS=[
  ['SU25','Temperatura','Giorni estivi','t_max','gg','≥ 25 °C','count',v=>v>=25],
  ['SU30','Temperatura','Giorni ≥ 30 °C','t_max','gg','≥ 30 °C','count',v=>v>=30],
  ['SU35','Temperatura','Giorni ≥ 35 °C','t_max','gg','≥ 35 °C','count',v=>v>=35],
  ['TR20','Temperatura','Notti tropicali','t_min','gg','≥ 20 °C','count',v=>v>=20],
  ['TR25','Temperatura','Notti equatoriali','t_min','gg','≥ 25 °C','count',v=>v>=25],
  ['FD','Temperatura','Giorni di gelo','t_min','gg','< 0 °C','count',v=>v<0],
  ['ID','Temperatura','Giorni senza disgelo','t_max','gg','< 0 °C','count',v=>v<0],
  ['TXx','Temperatura','Massima assoluta','t_max','°C','Massimo delle Tmax','max'],
  ['TNn','Temperatura','Minima assoluta','t_min','°C','Minimo delle Tmin','min'],
  ['TNx','Temperatura','Minima più alta','t_min','°C','Massimo delle Tmin','max'],
  ['TXn','Temperatura','Massima più bassa','t_max','°C','Minimo delle Tmax','min'],
  ['RR1','Precipitazioni','Giorni piovosi','precipitazioni','gg','≥ 1 mm','count',v=>v>=1],
  ['R10','Precipitazioni','Giorni ≥ 10 mm','precipitazioni','gg','≥ 10 mm','count',v=>v>=10],
  ['R20','Precipitazioni','Giorni ≥ 20 mm','precipitazioni','gg','≥ 20 mm','count',v=>v>=20],
  ['R50','Precipitazioni','Giorni ≥ 50 mm','precipitazioni','gg','≥ 50 mm','count',v=>v>=50],
  ['Rx1','Precipitazioni','Massimo giornaliero','precipitazioni','mm','Cumulato massimo in 1 giorno','max'],
  ['Rx5','Precipitazioni','Massimo su 5 giorni','precipitazioni','mm','Finestre consecutive complete','five'],
  ['CDD','Precipitazioni','Sequenza asciutta più lunga','precipitazioni','gg','< 1 mm consecutivi','streak',v=>v<1],
  ['CWD','Precipitazioni','Sequenza piovosa più lunga','precipitazioni','gg','≥ 1 mm consecutivi','streak',v=>v>=1],
  ['PRCPTOT','Precipitazioni','Cumulata dei giorni di pioggia','precipitazioni','mm','Somma delle precipitazioni giornaliere ≥ 1 mm','sum',v=>v>=1],
  ['SDII','Precipitazioni','Intensità media nei giorni di pioggia','precipitazioni','mm/gg','PRCPTOT / numero di giorni con RR ≥ 1 mm','wetmean',v=>v>=1],
  ['G50','Vento','Giorni con raffica ≥ 50 km/h','raffica','gg','≥ 50 km/h','count',v=>v>=50],
  ['G90','Vento','Giorni con raffica ≥ 90 km/h','raffica','gg','≥ 90 km/h','count',v=>v>=90],
  ['GX','Vento','Raffica osservata massima','raffica','km/h','Massimo giornaliero','max']
];

// Calendar windows are inclusive. The year always denotes the start year;
// a custom end preceding the start month/day belongs to the following year.
export function indexPeriod({mode,year,startMonth=1,startDay=1,endMonth=12,endDay=31}){
  const y=Number(year),sm=Number(startMonth),sd=Number(startDay),em=Number(endMonth),ed=Number(endDay);
  const date=(yy,mm,dd)=>`${yy}-${String(mm).padStart(2,'0')}-${String(dd).padStart(2,'0')}`;
  if(!Number.isInteger(y)||y<1000||y>9998)return null;
  if(mode==='annual')return {start:date(y,1,1),end:date(y,12,31)};
  if(!Number.isInteger(sm)||sm<1||sm>12)return null;
  if(mode==='custom'){
    const start=date(y,sm,sd),end=date(y+(em<sm||(em===sm&&ed<sd)?1:0),em,ed);
    return validDate(start)&&validDate(end)?{start,end}:null;
  }
  const months={monthly:1,bimonthly:2,quarterly:3,halfyear:6}[mode];
  if(!months)return null;
  const target=sm+months-1,ey=y+Math.floor((target-1)/12),lastMonth=(target-1)%12+1;
  return {start:date(y,sm,1),end:date(ey,lastMonth,daysInMonth(ey,lastMonth))};
}

export function climateIndices(obs,start,end){
  if(obs?.kind!=='daily'||!validDate(start)||!validDate(end)||start>end)return [];
  const expected=Math.round((dateOf(end)-dateOf(start))/DAY)+1;if(expected>100000)return [];
  const map=new Map(obs.rows.map(r=>[r.date,r])),days=[];
  for(let d=start;d<=end;d=plusDay(d))days.push(map.get(d)??null);
  return INDEX_DEFINITIONS.map(([id,group,label,key,unit,definition,method,predicate])=>{
    const all=days.map(r=>r?.[key]??null),available=all.filter(v=>v!=null),valid=available.length;let value=null;
    if(valid){
      if(method==='count')value=available.filter(predicate).length;
      if(method==='max')value=Math.max(...available);
      if(method==='min')value=Math.min(...available);
      if(method==='sum')value=available.filter(predicate).reduce((s,v)=>s+v,0);
      if(method==='wetmean'){const wet=available.filter(predicate);if(wet.length)value=wet.reduce((s,v)=>s+v,0)/wet.length}
      if(method==='streak'){let current=0;value=0;for(const v of all){current=v!=null&&predicate(v)?current+1:0;value=Math.max(value,current)}}
      if(method==='five'){for(let i=4;i<all.length;i++){const w=all.slice(i-4,i+1);if(w.every(v=>v!=null)){const sum=w.reduce((s,v)=>s+v,0);value=value==null?sum:Math.max(value,sum)}}}
    }
    return{id,group,label,key,unit,definition,value,valid,expected,complete:valid===expected};
  })
}

import {VARS,KEYS,parseCSV,bounds,calculate,summarize,linearTrend,csvString,exportData,template,validDate,monthLast,climateIndices,indexPeriod,annualProfile,historicalProfile} from './core.js';
const $=id=>document.getElementById(id);
const state={obs:null,norm:null,rows:[],page:0,trend:null,mode:'monthly',variable:'t_media',db:null,sourceId:'marebello',builtins:{},builtinNorm:null,localObs:null,localNorm:null,builtinMeta:null,compareId:''};
const CATALOG={
  marebello:{label:'Marebello · Bagno 99 / Meteoroby',short:'Marebello',file:'marebello.csv',mode:'monthly',baseline:'ARPAE Rimini urbana · 1991-2020',note:'Davis Vantage Pro 2 Plus · report MeteoSystem. Serie originale del Bagno 99 Loretta Meteoroby; nessun dato di altre stazioni sostituisce i mancanti.'},
  ghcn:{label:'Rimini-Miramare · NOAA GHCN giornaliero',short:'Miramare GHCN',file:'rimini_ghcn.csv',mode:'annual',baseline:'WMO Rimini-Miramare · 1991-2020',note:'Stazione aeroportuale WMO 16149 / ITM00016149. Serie autonoma: lacune mantenute, dati sottoposti ai controlli GHCN. TAVG deriva dalle osservazioni orarie secondo il flag H.'},
  ghcnm:{label:'Rimini-Miramare · NOAA GHCN-M precipitazioni',short:'Miramare GHCN-M',file:'rimini_ghcnm_prcp.csv',mode:'annual',baseline:'WMO Rimini-Miramare · 1991-2020',note:'GHCN-M v4, precipitazioni mensili pubblicate per ITM00016149. Esclusi i mesi con flag di dati giornalieri mancanti o di qualità. Non inferiti dai dati GHCN-Daily.'},
  climat:{label:'Rimini-Miramare · JMA CLIMAT mensile',short:'Miramare CLIMAT',file:'rimini_climat.csv',mode:'monthly',baseline:'JMA CLIMAT Rimini · 1991-2020',note:'Messaggi mensili CLIMAT: disponibilità discontinua. Non integrati nei record giornalieri NOAA.'},
  local:{label:'Archivio personale importato',short:'Archivio personale',mode:'monthly',baseline:'',note:'File personale in questo browser, distinto dalle serie precaricate.'}
};
const names=id=>CATALOG[id]?.label??'Serie osservativa';
const referenceColors=['#4b5872','#ad7327','#8961a7','#347b95','#b75c78','#81712c','#4158a5'];
const yearColors=['#8253ae','#b96a27','#258b9a','#a45182','#65753c','#5064a4','#a74746','#707082'];
const observationColor=key=>key==='precipitazioni'?'#1962bd':key.startsWith('t_')||key==='dew_point_media'?'#ce5a35':'#335e9a';
const extraBaselines=new Set();let extraReferenceFields=[];
function addLegend(id,fields){const legend=$(id);legend.replaceChildren();for(const field of fields){const node=element('span'),swatch=element('i','swatch');if(field.band){swatch.style.background=field.color;swatch.style.height='12px'}else if(field.dash){swatch.style.height='0';swatch.style.borderTop='2px dashed '+field.color}else swatch.style.background=field.color;node.append(swatch,document.createTextNode(field.label));legend.append(node)}}
const dataFor=id=>id==='local'?state.localObs:state.builtins[id]??null;
const localKey=type=>type==='obs'?'localObs':'localNorm';
const NUMBER=new Intl.NumberFormat('it-IT',{maximumFractionDigits:2});
const integer=new Intl.NumberFormat('it-IT',{maximumFractionDigits:0});
const fixed=(val,digits=1)=>val==null?'—':new Intl.NumberFormat('it-IT',{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(Math.abs(val)<1e-10?0:val);
const signed=(v,d=1)=>v==null?'—':(v>1e-10?'+':'')+fixed(v,d);
const val=(v,unit)=>v==null?'—':fixed(v)+' '+unit;
const anUnit=v=>v==='umidita'?'p.p.':VARS[v].unit;
const formatDate=s=>s?.length===10?s.split('-').reverse().join('/'):s?.length===7?s.slice(5,7)+'/'+s.slice(0,4):s??'—';
const set=(id,value)=>{$(id).textContent=value};
function element(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el}
function message(text,error=false){const box=$('import-message');box.hidden=false;box.classList.toggle('error',error);box.textContent=text}
function saveDownload(filename,content){const url=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function dbOpen(){return new Promise((resolve,reject)=>{const req=indexedDB.open('marebello-observatory',1);req.onupgradeneeded=()=>req.result.createObjectStore('archive');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})}
function dbGet(key){return new Promise((resolve,reject)=>{const req=state.db.transaction('archive','readonly').objectStore('archive').get(key);req.onsuccess=()=>resolve(req.result??null);req.onerror=()=>reject(req.error)})}
function dbSet(key,value){return new Promise((resolve,reject)=>{const tx=state.db.transaction('archive','readwrite');if(value===null)tx.objectStore('archive').delete(key);else tx.objectStore('archive').put(value,key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??Error('memorizzazione interrotta'))})}
function range12(obs){
  const b=bounds(obs);
  if(!b)return null;
  const last=b.end===monthLast(b.end)?b.end:new Date(Date.UTC(+b.end.slice(0,4),+b.end.slice(5,7)-1,0)).toISOString().slice(0,10);
  if(last<b.start)return b;
  const start=new Date(Date.UTC(+last.slice(0,4),+last.slice(5,7)-12,1)).toISOString().slice(0,10);
  return {start:start<b.start?b.start:start,end:last};
}
function populateCatalog(){
  const valid=Object.keys(CATALOG).filter(id=>dataFor(id));
  if(!valid.includes(state.sourceId))state.sourceId=valid[0]??'';
  state.obs=dataFor(state.sourceId);
  const source=$('source');source.replaceChildren();
  if(!valid.length){const o=element('option','','Nessuna serie disponibile');o.value='';source.append(o)}
  for(const id of valid){const o=element('option','',names(id));o.value=id;source.append(o)}
  source.value=state.sourceId;
  source.disabled=!valid.length;
  const compare=$('comparison');compare.replaceChildren();
  const no=element('option','','Nessun confronto tra stazioni');no.value='';compare.append(no);
  for(const id of valid.filter(id=>id!==state.sourceId)){const o=element('option','',names(id));o.value=id;compare.append(o)}
  if(!valid.includes(state.compareId)||state.compareId===state.sourceId)state.compareId='';
  compare.value=state.compareId;
  compare.disabled=valid.length<2;
  const localRows=(state.localNorm?.rows??[]).map(r=>({...r,period:'Personale · '+r.period}));
  const rows=[...(state.builtinNorm?.rows??[]),...localRows];
  state.norm=rows.length?{rows}:null;
  set('source-note',state.obs?CATALOG[state.sourceId].note:'Caricamento delle serie pubblicate e degli archivi personali.');
}
function refreshSources(resetDates=false, sourceChanged=false){
  populateCatalog();
  const obs=state.obs,norm=state.norm;
  const summary=$('summary');summary.replaceChildren();
  summary.append(element('strong','',obs?CATALOG[state.sourceId].short:'Archivio da alimentare'));
  summary.append(element('span','sep','·'));
  if(obs){
    const b=bounds(obs);summary.append(element('span','',integer.format(obs.rows.length)+' record '+(obs.kind==='daily'?'giornalieri':'mensili')+' ('+formatDate(b.start)+' – '+formatDate(b.end)+')'));
    summary.append(element('span','sep','·'));
  }else summary.append(element('span','','Nessuna serie osservativa importata.'));
  const periods=[...new Set((norm?.rows??[]).map(r=>r.period))];
  summary.append(element('span','',periods.length?periods.length+(periods.length===1?' climatologia disponibile':' climatologie disponibili'):'Nessun riferimento climatologico.'));
  const oldVariable=$('variable').value;
  $('variable').replaceChildren();
  for(const key of obs?.available??['t_media']){const o=element('option','',VARS[key].label+' · '+VARS[key].unit);o.value=key;$('variable').append(o)}
  if(obs?.available.includes(oldVariable))$('variable').value=oldVariable;
  const resolution=$('resolution');resolution.options[0].disabled=obs?.kind==='monthly';
  if(sourceChanged&&obs)resolution.value=CATALOG[state.sourceId].mode;
  if(obs?.kind==='monthly'&&resolution.value==='daily')resolution.value='monthly';
  const b=bounds(obs),start=$('start'),end=$('end');
  for(const input of [start,end]){input.min=b?.start??'';input.max=b?.end??'';input.disabled=!obs}
  if(!obs){start.value='';end.value=''}
  else if(resetDates||!start.value||!end.value||start.value<b.start||end.value>b.end){
    const range=sourceChanged&&state.sourceId==='marebello'?range12(obs):b;
    start.value=range.start;end.value=range.end
  }
  const oldBase=$('baseline').value;
  $('baseline').replaceChildren();const no=element('option','',periods.length?'Nessun confronto':'Nessuna importata');no.value='';$('baseline').append(no);
  for(const p of periods){const o=element('option','',p);o.value=p;$('baseline').append(o)}
  const preferred=CATALOG[state.sourceId]?.baseline;
  $('baseline').value=sourceChanged&&periods.includes(preferred)?preferred:periods.includes(oldBase)?oldBase:periods.includes(preferred)?preferred:periods.at(-1)??'';
  for(const k of ['variable','resolution','reset','last12'])$(k).disabled=!obs;
  $('baseline').disabled=!periods.length;
  for(const type of ['obs','norm']){
    const data=state[localKey(type)],status=$(type+'-status');
    status.classList.toggle('loaded',!!data);
    status.textContent=data?data.source+' · '+integer.format(data.rows.length)+' record · '+new Date(data.importedAt).toLocaleDateString('it-IT'):'Nessun file personale importato (gli archivi precaricati sono già disponibili)';
    $(type+'-export').disabled=$(type+'-remove').disabled=!data;
  }
  update();
}
$('source').addEventListener('change',()=>{state.sourceId=$('source').value;refreshSources(true,true)});
$('comparison').addEventListener('change',()=>{state.compareId=$('comparison').value;update()});
let importBusy=false;
async function doImport(type,text,source){
  if(importBusy)return;importBusy=true;
  try{
    const parsed=parseCSV(text,type,source);
    if(state[localKey(type)]&&!confirm('Sostituire l’archivio personale '+(type==='obs'?'osservativo':'climatologico')+' attuale con '+source+'?'))return;
    if(!state.db)throw Error('Memorizzazione locale non disponibile: abilita l’archiviazione nel browser e ricarica la pagina.');
    await dbSet(type,parsed);state[localKey(type)]=parsed;
    if(type==='obs')state.sourceId='local';
    refreshSources(type==='obs',type==='obs');
    if(type==='norm'){const period=parsed.rows[0]?.period;if(period){$('baseline').value='Personale · '+period;update()}}
    message('Importazione completata: '+source+' · '+integer.format(parsed.rows.length)+' record, '+parsed.available.length+' variabili con dati. Le celle vuote restano mancanti.');
  }catch(e){message('Importazione non completata. L’archivio precedente non è stato sostituito.\n'+e.message,true)}
  finally{importBusy=false}
}
for(const type of ['obs','norm']){
  $(type+'-file').addEventListener('change',async e=>{
    const file=e.target.files[0];if(!file)return;e.target.value='';
    if(file.size>40*1024*1024){message('File troppo grande (massimo 40 MB).',true);return}
    try{await doImport(type,await file.text(),file.name)}catch(err){message('Impossibile leggere il file: '+err.message,true)}
  });
  $(type+'-url-form').addEventListener('submit',async e=>{
    e.preventDefault();const input=$(type+'-url'),btn=e.target.querySelector('button'),link=input.value.trim();
    try{
      const url=new URL(link);if(url.protocol!=='https:'||url.username||url.password)throw Error('Inserisci un URL HTTPS diretto senza credenziali.');
      btn.disabled=true;message('Lettura della sorgente in corso…');
      const response=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(20000)});
      if(!response.ok)throw Error('La sorgente ha risposto con codice '+response.status);
      if(Number(response.headers.get('content-length'))>40*1024*1024)throw Error('File troppo grande (massimo 40 MB).');
      const data=await response.text();if(data.length>40*1024*1024)throw Error('File troppo grande (massimo 40 MB).');
      await doImport(type,data,url.origin+url.pathname);
    }catch(err){message('Impossibile importare l’URL. Verifica che sia un CSV diretto accessibile dal browser (CORS).\n'+err.message,true)}
    finally{btn.disabled=false}
  });
  $(type+'-template').onclick=()=>saveDownload(type==='obs'?'modello_osservazioni.csv':'modello_climatologie.csv',template(type));
  $(type+'-export').onclick=()=>state[localKey(type)]&&saveDownload(type==='obs'?'osservazioni_personali.csv':'climatologie_personali.csv',exportData(state[localKey(type)]));
  $(type+'-remove').onclick=async()=>{
    if(!state[localKey(type)]||!confirm('Rimuovere questo archivio personale dal browser? Gli archivi precaricati rimarranno disponibili.'))return;
    try{await dbSet(type,null);state[localKey(type)]=null;if(type==='obs'&&state.sourceId==='local')state.sourceId='marebello';refreshSources(type==='obs',type==='obs');message('Archivio personale rimosso da questo browser.')}catch(e){message('Rimozione non riuscita: '+e.message,true)}
  }
}
function quality(rows,s,annual,baseline){
  const area=$('quality');area.replaceChildren();
  const source=state.obs,mode=state.mode;
  const entries=[
    ['Serie',source?names(state.sourceId):'—'],
    ['Risoluzione originale',source?(source.kind==='daily'?'Giornaliera':'Mensile'):'—'],
    ['Record validi / attesi per la variabile',source?integer.format(s.rawValid)+' / '+integer.format(s.rawExpected):'—'],
    ['Periodi parziali (esclusi)',source?integer.format(s.partial):'—'],
    ['Periodi con anomalia disponibile',source?integer.format(s.matched)+' / '+integer.format(s.expected):'—'],
    ['Anni completi utilizzabili per il trend',source?String(annual.filter(r=>r.observed!=null).length):'—'],
    ['Riferimento',baseline||'Non selezionato']
  ];for(const [k,v] of entries){const row=element('div','quality-row');row.append(element('span','',k),element('strong','',v));area.append(row)}
}
function sameSite(baseline){
  return ['ghcn','ghcnm','climat'].includes(state.sourceId)&&(baseline.startsWith('WMO Rimini-Miramare')||baseline.startsWith('JMA CLIMAT Rimini'));
}
function refreshExtraReferences(obs,norm,variable,mode,start,end,baseline){
  const panel=$('extra-baselines'),all=[...new Set((norm?.rows??[]).map(r=>r.period))];panel.replaceChildren();
  extraReferenceFields=[];
  for(const [i,name] of all.entries()){
    if(name===baseline)continue;
    const compatible=mode!=='daily'&&!(mode==='annual'&&VARS[variable].agg==='max')&&norm.rows.some(r=>r.period===name&&r[variable]!=null);
    const label=element('label'),input=element('input');input.type='checkbox';input.checked=extraBaselines.has(name);input.disabled=!compatible;
    input.addEventListener('change',()=>{input.checked?extraBaselines.add(name):extraBaselines.delete(name);update()});
    label.append(input,document.createTextNode(name+(compatible?'':' · non disponibile')));panel.append(label);
    if(!compatible||!extraBaselines.has(name)||!obs||!state.rows.length||!validDate(start)||!validDate(end)||start>end)continue;
    const mapped=new Map(calculate({obs,norm,variable,mode,start,end,baseline:name}).map(r=>[r.key,r.reference]));
    extraReferenceFields.push({label:name,color:referenceColors[i%referenceColors.length],dash:true,get:r=>mapped.get(r.key)??null});
  }
}
let currentIndices=[],currentIndexRange=null;
const MONTHS=['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno','Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'];
for(const id of ['indices-sm','indices-em']){
  MONTHS.forEach((month,i)=>{const option=element('option','',month);option.value=i+1;$(id).append(option)});
}
for(const id of ['indices-sd','indices-ed']){
  for(let day=1;day<=31;day++){const option=element('option','',String(day));option.value=day;$(id).append(option)}
}
$('indices-em').value='12';$('indices-ed').value='31';
let indexArchiveKey='';
function resolveIndexRange(obs,start,end){
  const daily=obs?.kind==='daily',mode=$('indices-period').value,b=bounds(obs);
  $('indices-period').disabled=!daily;
  const independent=mode!=='general'&&daily;
  for(const [id,visible] of [['year',independent],['sm',independent&&mode!=='annual'],['sd',independent&&mode==='custom'],['em',independent&&mode==='custom'],['ed',independent&&mode==='custom']]){
    $('indices-'+id+'-label').hidden=!visible;
    $('indices-'+id).disabled=!visible;
  }
  $('indices-period-help').hidden=!independent;
  if(!daily||!b)return null;
  const key=state.sourceId+'|'+b.start.slice(0,4)+'|'+b.end.slice(0,4),year=$('indices-year');
  if(key!==indexArchiveKey){
    const previousYear=year.value;year.replaceChildren();
    for(let y=+b.end.slice(0,4);y>=+b.start.slice(0,4);y--){const option=element('option','',String(y));option.value=y;year.append(option)}
    const preferred=previousYear||end.slice(0,4);
    if([...year.options].some(o=>o.value===preferred))year.value=preferred;
    indexArchiveKey=key;
  }
  // Keep the month/day controls unchanged when moving between years.
  if(mode==='general')return validDate(start)&&validDate(end)&&start<=end?{start,end}:null;
  return indexPeriod({mode,year:year.value,startMonth:$('indices-sm').value,startDay:$('indices-sd').value,endMonth:$('indices-em').value,endDay:$('indices-ed').value});
}
function renderIndices(obs,start,end){
  const grid=$('indices-grid');grid.replaceChildren();currentIndexRange=resolveIndexRange(obs,start,end);
  currentIndices=currentIndexRange?climateIndices(obs,currentIndexRange.start,currentIndexRange.end):[];
  $('export-indices').disabled=!currentIndices.some(i=>i.valid);
  set('indices-note',obs?.kind!=='daily'?'Gli indici richiedono osservazioni giornaliere.':!currentIndices.length?'Seleziona un intervallo valido (controlla i giorni del mese e gli anni bisestili).':'Periodo '+formatDate(currentIndexRange.start)+' – '+formatDate(currentIndexRange.end)+' · '+currentIndices[0].expected+' giorni di calendario. Le quantità parziali sono evidenziate; non equivalgono ai valori di un periodo completo.');
  const groups=[...new Set(currentIndices.map(i=>i.group))];
  for(const group of groups){
    const section=element('section','index-group');section.append(element('h3','',group));
    const cards=element('div','index-cards');
    for(const i of currentIndices.filter(x=>x.group===group)){
      const card=element('article','index-card'+(i.complete?'':' incomplete-index'));
      card.append(element('div','index-label',i.label),element('strong','index-value',i.value==null?'—':NUMBER.format(i.value)+' '+i.unit),element('div','index-definition',i.definition),element('small','index-coverage',i.valid+' / '+i.expected+' giorni'+(i.complete?'':' · '+(i.valid?'parziale':'n.d.'))));
      cards.append(card);
    }
    section.append(cards);grid.append(section);
  }
}
for(const id of ['indices-period','indices-year','indices-sm','indices-sd','indices-em','indices-ed'])$(id).addEventListener('change',()=>renderIndices(state.obs,$('start').value,$('end').value));
$('export-indices').onclick=()=>{if(currentIndexRange)saveDownload('marebello_indici.csv',csvString([['indice','definizione','serie','dal','al','valore','unita','giorni_validi','giorni_attesi','stato'],...currentIndices.map(i=>[i.id,i.definition,names(state.sourceId),currentIndexRange.start,currentIndexRange.end,i.value,i.unit,i.valid,i.expected,i.complete?'completo':i.valid?'parziale':'non disponibile'])]))};
function update(){
  const obs=state.obs,norm=state.norm,variable=$('variable').value||'t_media',mode=$('resolution').value,start=$('start').value,end=$('end').value,baseline=$('baseline').value;
  state.variable=variable;state.mode=mode;state.page=0;
  const meta=VARS[variable];let rows=[],annual=[],note='';
  if(!obs)note='Importa una serie osservativa per attivare i filtri.';
  else if(!validDate(start)||!validDate(end)||start>end)note='Seleziona un intervallo di date valido.';
  else if(start<bounds(obs).start||end>bounds(obs).end)note='La finestra deve rientrare nell’intervallo dell’archivio.';
  else{
    try{
      rows=calculate({obs,norm,variable,mode,start,end,baseline});
      annual=mode==='annual'?rows:calculate({obs,norm,variable,mode:'annual',start,end,baseline});
      note=mode==='daily'?'La climatologia mensile non è confrontabile con singoli giorni.':mode==='annual'&&variable==='raffica'?'Una climatologia mensile delle raffiche non consente un riferimento annuale.':'Le anomalie richiedono periodi completi e un valore climatologico corrispondente.';
      const partial=rows.filter(r=>!r.completeWindow).length;if(partial)note+=' '+partial+' period'+(partial===1?'o parziale è escluso.':'i parziali sono esclusi.');
      if(baseline&&!sameSite(baseline)&&mode!=='daily')note+=' Riferimento esterno alla serie: lo scostamento comprende anche le differenze microclimatiche.';
      if(baseline&&mode!=='daily'&&!norm?.rows.some(r=>r.period===baseline&&r[variable]!=null))note+=' La climatologia scelta non contiene questa variabile.';
      if(state.compareId){
        const co=dataFor(state.compareId);
        if(co&&!(co.kind==='monthly'&&mode==='daily')&&co.available.includes(variable)){
          const compareRows=calculate({obs:co,norm:null,variable,mode,start,end,baseline:''});
          const map=new Map(compareRows.map(r=>[r.key,r.observed]));
          rows=rows.map(r=>({...r,comparison:map.get(r.key)??null}));
          if(!rows.some(r=>r.comparison!=null))note+=' Nessun periodo completo in comune con la serie di confronto.';
        }else note+=' La serie di confronto non dispone della variabile alla risoluzione scelta.';
      }
    }catch(e){note=e.message}
  }
  state.rows=rows;state.trend=linearTrend(annual);
  const s=summarize(rows,variable);
  set('filter-note',note);
  set('aggregate-label',meta.agg==='sum'?'Cumulato del periodo':meta.agg==='max'?'Massimo del periodo':'Media del periodo');
  set('aggregate',val(s.observed,meta.unit));
  set('aggregate-detail',!obs?'In attesa di osservazioni':s.observed==null?'Periodo non completamente coperto':integer.format(s.valid)+' periodi completi');
  set('anomaly-label',sameSite(baseline)?'Anomalia del periodo':'Scostamento dal riferimento');
  set('anomaly',s.anomaly==null?'—':signed(s.anomaly)+' '+anUnit(variable));
  $('anomaly').className='metric-value '+(s.anomaly>0?'signed-positive':s.anomaly<0?'signed-negative':'');
  set('anomaly-detail',s.anomaly==null?'Confronto non disponibile':(s.percent!=null?signed(s.percent)+'% · ':'')+'Riferimento '+baseline);
  set('coverage',s.expected?fixed(100*s.valid/s.expected,1)+'%':'—');
  set('coverage-detail',s.expected?integer.format(s.valid)+' / '+integer.format(s.expected)+' periodi completi':'Dati validi / periodi attesi');
  set('trend',state.trend?signed(state.trend.perDecade,2)+' '+anUnit(variable)+'/dec.':'—');
  set('trend-detail',state.trend?state.trend.n+' anni validi · '+state.trend.first+'–'+state.trend.last+(state.trend.n<10?' · serie breve':''):'Almeno 3 anni completi');
  set('record-high',val(s.high?.observed,meta.unit));set('record-high-date',s.high?formatDate(s.high.key):'Nessun dato valido');
  set('record-low',val(s.low?.observed,meta.unit));set('record-low-date',s.low?formatDate(s.low.key):'Nessun dato valido');
  set('record-note',CATALOG[state.sourceId]?.short+' · '+meta.label+' · '+(mode==='daily'?'giornaliera':mode==='monthly'?'mensile':'annuale')+'. '+(['t_min','t_max'].includes(variable)&&mode!=='daily'?'Si confrontano le medie delle minime/massime, non gli estremi assoluti.':'Valori riferiti alla serie e al periodo selezionati.'));
  set('series-title',meta.label+' nel tempo');set('series-sub',obs&&rows.length?formatDate(rows[0].key)+' – '+formatDate(rows.at(-1).key)+' · '+meta.unit:'Andamento nella finestra selezionata');
  $('percent-label').hidden=variable!=='precipitazioni';
  refreshExtraReferences(obs,norm,variable,mode,start,end,baseline);
  quality(rows,s,annual,baseline);renderIndices(obs,start,end);renderTable();refreshProfile();drawCharts();
}
for(const id of ['variable','resolution','start','end','baseline'])$(id).addEventListener('change',update);
$('anomaly-mode').addEventListener('change',()=>{renderTable();drawCharts()});
$('reset').onclick=()=>{const b=bounds(state.obs);if(b){$('start').value=b.start;$('end').value=b.end;update()}};
$('last12').onclick=()=>{const b=range12(state.obs);if(b){$('start').value=b.start;$('end').value=b.end;update()}};
const PAGE=20;
function anomalyField(){return state.variable==='precipitazioni'&&$('anomaly-mode').value==='percent'?'percent':'anomaly'}
function renderTable(){
  const body=$('table-body'),rows=state.rows,variable=state.variable,unit=VARS[variable].unit,field=anomalyField(),aunit=field==='percent'?'%':anUnit(variable);
  body.replaceChildren();
  $('compare-col').hidden=!state.compareId;
  if(state.compareId)set('compare-col',CATALOG[state.compareId].short);
  if(!rows.length){const tr=element('tr'),td=element('td','no-table',state.obs?'Nessun periodo disponibile.':'Nessuna osservazione importata.');td.colSpan=state.compareId?7:6;tr.append(td);body.append(tr)}
  for(const r of rows.slice(state.page*PAGE,(state.page+1)*PAGE)){
    const tr=element('tr');
    for(const text of [formatDate(r.key),val(r.observed,unit),...(state.compareId?[val(r.comparison,unit)]:[]),val(r.reference,unit)])tr.append(element('td','',text));
    tr.append(element('td',r[field]>0?'signed-positive':r[field]<0?'signed-negative':'',r[field]==null?'—':signed(r[field])+' '+aunit));
    tr.append(element('td','',r.valid+' / '+r.expected));
    const status=element('td');status.append(element('span','badge'+(r.observed==null?' missing':''),r.observed!=null?'Completo':!r.completeWindow?'Finestra parziale':'Incompleto'));tr.append(status);body.append(tr);
  }
  set('table-count',rows.length?integer.format(state.page*PAGE+1)+'–'+integer.format(Math.min((state.page+1)*PAGE,rows.length))+' di '+integer.format(rows.length)+' periodi':'0 periodi');
  $('prev-page').disabled=state.page===0;$('next-page').disabled=(state.page+1)*PAGE>=rows.length;$('export-view').disabled=!rows.length;
}
$('prev-page').onclick=()=>{state.page--;renderTable()};$('next-page').onclick=()=>{state.page++;renderTable()};
$('export-view').onclick=()=>{
  const header=['periodo','serie','variabile','unita','osservato','serie_confronto','valore_confronto','climatologia','riferimento','anomalia_assoluta','anomalia_percentuale','record_validi','record_attesi','stato'];
  const rows=state.rows.map(r=>[r.key,names(state.sourceId),state.variable,VARS[state.variable].unit,r.observed,state.compareId?names(state.compareId):null,r.comparison,r.reference,$('baseline').value,r.anomaly,r.percent,r.valid,r.expected,r.observed!=null?'completo':!r.completeWindow?'finestra parziale':'incompleto']);
  saveDownload('marebello_selezione_'+state.variable+'.csv',csvString([header,...rows]));
};
function emptyChart(id,title,subtitle){const box=$(id+'-empty');box.replaceChildren(element('div','empty-icon',id==='series'?'⌁':'±'),element('strong','',title),element('p','',subtitle));box.hidden=false;$(id+'-tooltip').hidden=true}
let profileObs=null,profileYears=[],chosenYears=[],profileCache=null,profilePlot=null;
function yearOptions(select,years,value){select.replaceChildren();for(const y of years){const option=element('option','',String(y));option.value=y;select.append(option)}if(years.includes(+value))select.value=value}
function refreshProfile(){
  const obs=state.obs,yearSelect=$('profile-year'),modeSelect=$('profile-mode'),addSelect=$('profile-add'),variable=state.variable;
  if(profileObs!==obs){
    profileObs=obs;profileCache=null;profileYears=[...new Set((obs?.rows??[]).map(r=>+r.date.slice(0,4)))].sort((a,b)=>b-a);
    yearOptions(yearSelect,profileYears,profileYears[0]);chosenYears=profileYears.length>1?[profileYears[1]]:[];
  }
  modeSelect.options[1].disabled=obs?.kind!=='daily';if(obs?.kind!=='daily')modeSelect.value='monthly';
  const year=+yearSelect.value,mode=modeSelect.value,base=$('baseline').value,cumulative=variable==='precipitazioni';
  chosenYears=chosenYears.filter(y=>y!==year&&profileYears.includes(y));
  const candidates=profileYears.filter(y=>y!==year&&!chosenYears.includes(y)),oldAdd=addSelect.value;yearOptions(addSelect,candidates,oldAdd);
  yearSelect.disabled=modeSelect.disabled=!obs;addSelect.disabled=$('profile-add-button').disabled=!candidates.length||chosenYears.length>=8;
  $('profile-clear').disabled=!chosenYears.length;
  const selected=$('profile-selected');selected.replaceChildren();
  for(const [i,y] of chosenYears.entries()){
    const b=element('button','year-chip',y+' ×');b.type='button';b.style.borderColor=yearColors[i];b.style.color=yearColors[i];b.setAttribute('aria-label','Rimuovi '+y);b.onclick=()=>{chosenYears=chosenYears.filter(x=>x!==y);refreshProfile()};selected.append(b);
  }
  if(!obs||!year){profilePlot=null;addLegend('profile-legend',[]);set('profile-note','Nessuna serie disponibile.');emptyChart('profile','Confronto non disponibile','Carica osservazioni giornaliere o mensili.');return}
  if(!profileCache||profileCache.variable!==variable||profileCache.mode!==mode){profileCache={variable,mode,stats:historicalProfile(obs,variable,mode,profileYears)}}
  const profiles=new Map([year,...chosenYears].map(y=>[y,new Map(annualProfile(obs,variable,mode,y).map(r=>[r.key,r]))]));
  const days=mode==='daily'?Array.from({length:366},(_,i)=>new Date(Date.UTC(2024,0,i+1)).toISOString().slice(5,10)):Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0'));
  const rows=days.map(key=>({key,history:profileCache.stats.get(key),observed:profiles.get(year).get(key)?.value??null,valid:profiles.get(year).get(key)?.valid??0,expected:profiles.get(year).get(key)?.expected??(mode==='daily'?1:0)}));
  const unit=VARS[variable].unit,fields=[];
  if($('profile-quartiles').checked)fields.push({label:'Fascia P25–P75',color:'#bfd6f27d',band:true,get:r=>r.history?.n>=5?r.history.q25:null,getHigh:r=>r.history?.n>=5?r.history.q75:null});
  if($('profile-extremes').checked)fields.push({label:'Massimo storico',color:'#b65c4a',dash:true,get:r=>r.history?.max??null},{label:'Minimo storico',color:'#5795be',dash:true,get:r=>r.history?.min??null});
  if($('profile-average').checked)fields.push({label:cumulative?'Mediana storica':'Media storica',color:'#66748a',dash:true,get:r=>r.history?.[cumulative?'median':'mean']??null});
  $('profile-normals').disabled=mode==='daily';
  let official=[];
  if(mode==='monthly'&&$('profile-normals').checked){
    const all=[...new Set((state.norm?.rows??[]).map(r=>r.period))];
    for(const name of [base,...extraBaselines].filter((name,i,arr)=>name&&arr.indexOf(name)===i&&all.includes(name))){
      const map=new Map(annualProfile(obs,variable,mode,year,name,state.norm).map(r=>[r.key,r.reference]));
      if([...map.values()].some(v=>v!=null))official.push({label:name,color:name===base?'#344966':referenceColors[all.indexOf(name)%referenceColors.length],dash:true,get:r=>map.get(r.key)??null});
    }
    fields.push(...official);
  }
  for(const [i,y] of chosenYears.entries())fields.push({label:String(y),color:yearColors[i],get:r=>profiles.get(y).get(r.key)?.value??null});
  const focal={label:String(year)+' · Anno di riferimento',color:observationColor(variable),get:r=>r.observed,weight:2.8};fields.push(focal);
  addLegend('profile-legend',fields);
  const labelDate=key=>mode==='monthly'?MONTHS[+key-1].slice(0,3):key.slice(3)+'/'+key.slice(0,2);
  const yearList=arr=>arr.length>4?arr.slice(0,4).join(', ')+' + '+(arr.length-4):arr.join(', ');
  const tooltip=(r,i)=>{
    const lines=[(mode==='monthly'?MONTHS[+r.key-1]:labelDate(r.key))+' · '+VARS[variable].label+(cumulative?' cumulata':'')];
    for(const [y,map] of profiles){const v=map.get(r.key)?.value;lines.push(y+': '+val(v,unit))}
    const h=r.history;
    if(h){lines.push('Storico · '+h.n+' anni validi','Min: '+val(h.min,unit)+' ('+yearList(h.minYear)+')','Max: '+val(h.max,unit)+' ('+yearList(h.maxYear)+')','Media: '+val(h.mean,unit)+' · Mediana: '+val(h.median,unit));if(h.n>=5){lines.push('P25: '+val(h.q25,unit)+' · P75: '+val(h.q75,unit));if(r.observed!=null){const rank=100*(h.values.filter(v=>v<r.observed).length+.5*h.values.filter(v=>v===r.observed).length)/h.n;lines.push('Posizione percentile: '+fixed(rank,0)+'°')}}}
    for(const f of official){const v=f.get(r,i);lines.push(f.label+': '+val(v,unit));if(cumulative&&r.observed!=null&&v>0)lines.push('Scostamento: '+signed(r.observed-v)+' mm · '+signed(100*(r.observed-v)/v)+'%')}
    return lines.join('\n');
  };
  profilePlot={rows,fields,opts:{unit,zero:cumulative,label:labelDate,tooltip,emptyTitle:'Nessun dato confrontabile',emptyText:'Prova un altro anno, una variabile o una risoluzione.'}};
  set('annual-sub',CATALOG[state.sourceId]?.short+' · '+VARS[variable].label+(cumulative?' cumulata progressiva dal 1° gennaio':'')+' · '+profileYears.at(-1)+'–'+profileYears[0]);
  set('profile-note','Statistiche empiriche della serie selezionata ('+profileYears.length+' anni di archivio; copertura variabile per data). '+(mode==='daily'?'I riferimenti ufficiali mensili non sono interpolati su giorni. ':'')+(cumulative?'Una lacuna blocca il cumulato successivo. ':'')+'Passa il puntatore o tocca il grafico per valori, estremi, anni e percentili.');
  drawProfile();
}
function drawProfile(){if(profilePlot)draw('profile',profilePlot.rows,profilePlot.fields,profilePlot.opts)}
$('profile-add-button').onclick=()=>{const y=+$('profile-add').value;if(y&&!chosenYears.includes(y)&&chosenYears.length<8){chosenYears.push(y);refreshProfile()}};
$('profile-clear').onclick=()=>{chosenYears=[];refreshProfile()};
for(const id of ['profile-year','profile-mode','profile-extremes','profile-average','profile-quartiles','profile-normals'])$(id).addEventListener('change',refreshProfile);
const chartState={};
function draw(id,rows,fields,opts){
  const canvas=$(id+'-chart'),wrap=$(id+'-wrap'),ctx=canvas.getContext('2d'),rect=wrap.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2),w=Math.round(rect.width),h=Math.round(rect.height);
  if(w<50||h<50)return;
  canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr);ctx.clearRect(0,0,w,h);
  const values=[];for(let i=0;i<rows.length;i++)for(const f of fields){const n=f.get(rows[i],i);if(Number.isFinite(n))values.push(n);if(f.band){const hi=f.getHigh(rows[i],i);if(Number.isFinite(hi))values.push(hi)}}
  if(!values.length){chartState[id]=null;emptyChart(id,opts.emptyTitle,opts.emptyText);return}
  $(id+'-empty').hidden=true;
  let min=Infinity,max=-Infinity;for(const v of values){min=Math.min(min,v);max=Math.max(max,v)}
  if(opts.zero){min=Math.min(0,min);max=Math.max(0,max)}
  if(min===max){const delta=Math.max(1,Math.abs(min)*.05);min-=delta;max+=delta}
  const range=max-min;
  if(!opts.zero){min-=range*.08;max+=range*.08}
  else if(min<0&&max>0){min-=range*.06;max+=range*.06}
  else if(max>0)max+=range*.08;else min-=range*.08;
  const raw=(max-min)/4,scale=10**Math.floor(Math.log10(raw)),ratio=raw/scale,step=(ratio<=1?1:ratio<=2?2:ratio<=2.5?2.5:ratio<=5?5:10)*scale;
  min=Math.floor(min/step)*step;max=Math.ceil(max/step)*step;if(min===max)max=min+step;
  const pad={left:55,right:12,top:18,bottom:37},pw=Math.max(1,w-pad.left-pad.right),ph=h-pad.top-pad.bottom;
  const hasBars=fields.some(f=>f.bar),band=pw/Math.max(1,rows.length);
  const x=i=>pad.left+(hasBars||rows.length===1?band*(i+.5):pw*i/(rows.length-1));
  const y=v=>pad.top+(max-v)/(max-min)*ph;
  ctx.font='11px system-ui,sans-serif';ctx.textAlign='right';ctx.textBaseline='middle';ctx.fillStyle='#69808f';
  const numTicks=Math.round((max-min)/step);
  const tickDigits=Math.min(8,Math.max(0,-Math.floor(Math.log10(step))+(ratio>2&&ratio<=2.5?1:0)));
  for(let i=0;i<=numTicks;i++){const tick=min+i*step,yy=y(tick);ctx.strokeStyle=Math.abs(tick)<step/10000?'#94aab6':'#e1e9ee';ctx.lineWidth=Math.abs(tick)<step/10000?1.3:1;ctx.beginPath();ctx.moveTo(pad.left,yy);ctx.lineTo(w-pad.right,yy);ctx.stroke();ctx.fillText(fixed(tick,tickDigits),pad.left-8,yy)}
  ctx.textAlign='left';ctx.textBaseline='top';ctx.fillStyle='#69808f';ctx.font='10px system-ui,sans-serif';ctx.fillText(opts.unit,2,1);
  ctx.save();ctx.beginPath();ctx.rect(pad.left,pad.top,pw,ph);ctx.clip();
  fields.forEach(f=>{
    ctx.strokeStyle=f.color;ctx.fillStyle=f.color;ctx.lineWidth=f.weight??(f.dash?1.65:2);ctx.setLineDash(f.dash?[5,4]:[]);
    if(f.band){
      let segment=[];const paint=()=>{if(!segment.length)return;ctx.beginPath();for(let j=0;j<segment.length;j++){const [i,lo]=segment[j];j?ctx.lineTo(x(i),y(lo)):ctx.moveTo(x(i),y(lo))}for(let j=segment.length-1;j>=0;j--){const [i,,hi]=segment[j];ctx.lineTo(x(i),y(hi))}ctx.closePath();ctx.fill();segment=[]};
      for(let i=0;i<rows.length;i++){const lo=f.get(rows[i],i),hi=f.getHigh(rows[i],i);if(Number.isFinite(lo)&&Number.isFinite(hi))segment.push([i,lo,hi]);else paint()}paint();
    }else if(f.bar){
      const bw=Math.max(.45,Math.min(38,band*.72));
      for(let i=0;i<rows.length;i++){const v=f.get(rows[i],i);if(v==null||!Number.isFinite(v))continue;ctx.fillStyle=f.colorFor?f.colorFor(v):f.color;const yy=y(v),z=y(0);ctx.fillRect(x(i)-bw/2,Math.min(yy,z),bw,Math.max(1,Math.abs(z-yy)))}
    }else{
      ctx.beginPath();let active=false;for(let i=0;i<rows.length;i++){const v=f.get(rows[i],i);if(v==null||!Number.isFinite(v)){active=false;continue}if(!active){ctx.moveTo(x(i),y(v));active=true}else ctx.lineTo(x(i),y(v))}ctx.stroke();
      ctx.setLineDash([]);for(let i=0;i<rows.length;i++){const v=f.get(rows[i],i);if(v==null||!Number.isFinite(v))continue;const prev=i?f.get(rows[i-1],i-1):null,next=i<rows.length-1?f.get(rows[i+1],i+1):null;if(rows.length<85||prev==null&&next==null){ctx.beginPath();ctx.arc(x(i),y(v),rows.length<85?(f.dash?2:3):1.9,0,Math.PI*2);ctx.fill()}}
    }
  });ctx.restore();ctx.setLineDash([]);
  const slots=Math.min(rows.length,Math.max(2,Math.floor(pw/(rows.length>31?84:66))));
  const indices=new Set(Array.from({length:slots},(_,i)=>slots===1?0:Math.round(i*(rows.length-1)/(slots-1))));
  ctx.fillStyle='#69808f';ctx.textBaseline='top';ctx.font='11px system-ui,sans-serif';
  ctx.textAlign='center';
  for(const i of indices){const label=opts.label?opts.label(rows[i].key):formatDate(rows[i].key),half=ctx.measureText(label).width/2;ctx.fillText(label,Math.max(half+3,Math.min(w-half-3,x(i))),h-pad.bottom+10)}
  chartState[id]={rows,x,hasBars,band,pad,pw,fields,opts,w,h};
}
function drawCharts(){
  const rows=state.rows,unit=VARS[state.variable].unit,trend=state.trend;
  const base=$('baseline').value,series=[{label:CATALOG[state.sourceId]?.short??'Osservato',color:observationColor(state.variable),bar:VARS[state.variable].agg==='sum',get:r=>r.observed},...(state.compareId?[{label:CATALOG[state.compareId].short,color:'#8050a0',get:r=>r.comparison}]:[]),...(base?[{label:base,color:'#344966',dash:true,get:r=>r.reference}]:[]),...extraReferenceFields];
  if(state.mode==='annual'&&trend)series.push({label:'Trend',color:'#8c509a',dash:true,get:r=>(+r.key>=trend.first&&+r.key<=trend.last)?trend.intercept+trend.slope*(+r.key):null});
  addLegend('series-legend',series);
  draw('series',rows,series,{unit,zero:VARS[state.variable].agg==='sum',tooltip:(r,i)=>[formatDate(r.key),...series.map(f=>f.label+': '+val(f.get(r,i),unit)),...(r.anomaly!=null?['Scostamento: '+signed(r.anomaly)+' '+anUnit(state.variable)+(r.percent!=null?' · '+signed(r.percent)+'%':'')]:[]),'Copertura: '+r.valid+'/'+r.expected].join('\n'),emptyTitle:'Nessun periodo completo da visualizzare',emptyText:state.obs?'Cambia intervallo, risoluzione o variabile. Le lacune restano visibili come assenze.':'Importa le osservazioni per iniziare a esplorare l’archivio.'});
  const field=anomalyField(),aunit=field==='percent'?'%':anUnit(state.variable);
  draw('anomaly',rows,[{label:field==='percent'?'Anomalia percentuale':'Anomalia',color:'#c66b33',colorFor:v=>v<0?'#2477ae':'#c66b33',bar:true,get:r=>r[field]}],{unit:aunit,zero:true,emptyTitle:'Confronto non disponibile',emptyText:'Servono osservazioni complete e climatologie compatibili con il periodo selezionato.'});
}
for(const id of ['series','anomaly','profile']){
  const wrap=$(id+'-wrap'),tip=$(id+'-tooltip');
  const showTip=e=>{
    const chart=chartState[id];if(!chart?.rows.length)return;
    const rect=wrap.getBoundingClientRect(),xx=e.clientX-rect.left,yy=e.clientY-rect.top;
    if(xx<chart.pad.left||xx>chart.w-chart.pad.right){tip.hidden=true;return}
    let i=chart.hasBars?Math.floor((xx-chart.pad.left)/chart.band):Math.round((xx-chart.pad.left)/chart.pw*(chart.rows.length-1));
    i=Math.max(0,Math.min(chart.rows.length-1,i));const r=chart.rows[i];
    tip.textContent=chart.opts.tooltip?chart.opts.tooltip(r,i):formatDate(r.key)+'\n'+chart.fields.map(f=>{const v=f.get(r,i);return f.label+': '+(v==null?'—':(id==='anomaly'?signed(v):fixed(v))+' '+chart.opts.unit)}).join('\n')+'\nCopertura: '+r.valid+'/'+r.expected;
    tip.hidden=false;tip.style.left=Math.max(2,Math.min(xx+12,chart.w-tip.offsetWidth-4))+'px';tip.style.top=Math.max(1,Math.min(yy+10,chart.h-tip.offsetHeight-4))+'px';
  };wrap.addEventListener('pointermove',showTip);wrap.addEventListener('pointerdown',showTip);
  wrap.addEventListener('pointerleave',()=>tip.hidden=true);
}
new ResizeObserver(()=>drawCharts()).observe($('series-wrap'));
new ResizeObserver(()=>drawCharts()).observe($('anomaly-wrap'));
new ResizeObserver(drawProfile).observe($('profile-wrap'));
async function fetchText(file){
  const response=await fetch('data/'+file,{cache:'no-store'});
  if(!response.ok)throw Error(file+': '+response.status);
  return response.text();
}
async function fetchArchive(){
  try{
    const b=JSON.parse(await fetchText('archive-bundle.json'));
    if(b.schema!==1||typeof b.csv!=='string'||!b.metadata?.marebello)throw Error('Snapshot non valido');
    return b;
  }catch(e){
    // Compatibility with a local checkout before generating the Pages artifact.
    const [csv,metadata]=await Promise.all([fetchText('marebello.csv'),fetchText('metadata.json').then(JSON.parse)]);
    return {csv,metadata};
  }
}
function refreshMetadata(){
  const meta=state.builtinMeta;
  for(const id of ['marebello','ghcn','ghcnm','climat']){
    const data=state.builtins[id],stats=meta?.[id],b=bounds(data);
    set(id+'-stat',data?integer.format(data.rows.length)+' '+(data.kind==='daily'?'giorni':'mesi')+' · '+formatDate(b.start)+' – '+formatDate(b.end):'Serie non disponibile');
    if(id==='marebello'&&stats&&b){
      const days=Math.round((new Date(b.end+'T00:00:00Z')-new Date(b.start+'T00:00:00Z'))/86400000)+1;
      set('marebello-quality','Storico di base: '+stats.reports_with_data+'/'+stats.reports_expected+' report consultati e '+stats.duplicate_rows+' righe ripetute consolidate. Archivio corrente: '+(days-data.rows.length)+' giorni senza riga. Il 24/05/2024 è stato verificato sulle 48 osservazioni originali; '+(stats.partial_days?.length??0)+' giornate parziali storiche sono escluse dalle aggregazioni. I nuovi record sono controllati anche sui campioni semiorari.');
    }
  }
  const periods=new Set((state.builtinNorm?.rows??[]).map(r=>r.period));
  set('norm-stat',periods.size?periods.size+' climatologie · '+integer.format(state.builtinNorm.rows.length)+' record mensili':'Riferimenti non disponibili');
  const core=['t_media','t_min','t_max','precipitazioni','umidita','vento_medio','raffica'];
  const sync=meta?.sync,latest=state.builtins.marebello?.rows.filter(r=>core.every(k=>r[k]!=null)).at(-1)?.date;
  const attempt=sync?.lastAttempt?new Date(sync.lastAttempt):null;
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
  const yesterday=new Date(Date.parse(parts.year+'-'+parts.month+'-'+parts.day+'T00:00:00Z')-86400000).toISOString().slice(0,10);
  const stale=attempt&&parts.hour>='09'&&(!sync.target||sync.target<yesterday),inconsistent=latest&&sync?.lastValid&&latest!==sync.lastValid;
  set('sync-last',formatDate(latest));
  set('sync-check',attempt&&!Number.isNaN(attempt.valueOf())?attempt.toLocaleString('it-IT',{timeZone:'Europe/Rome',dateStyle:'short',timeStyle:'short'}):'—');
  const pending=Number.isInteger(sync?.remaining)?sync.remaining:0;
  const warning=latest&&sync?.target===latest&&pending>0?pending+(pending===1?' giornata da recuperare':' giornate da recuperare'):latest&&sync?.target>latest?'Acquisizione in ritardo':'Verifica necessaria';
  set('sync-state',inconsistent?'Dati da riallineare':stale?'Controllo in ritardo':sync?.state==='ok'?'Controllo riuscito':sync?.state==='warning'?warning:'In attesa del primo controllo');
  $('sync-state').classList.toggle('warning',!latest||!!stale||!!inconsistent||sync?.state!=='ok');
  set('sync-note',inconsistent?'CSV e metadati non allineati: ricaricare la pagina.':(sync?.target?'Giornata obiettivo: '+formatDate(sync.target)+'. ':'')+(sync?.message??'Stato dell’acquisizione non disponibile.')+(stale?' Attenzione: l’ultimo controllo è in ritardo rispetto alla programmazione.':''));
}
set('summary','Caricamento delle osservazioni pubblicate…');
const downloads=Object.entries(CATALOG).filter(([id,s])=>id!=='marebello'&&s.file).map(async ([id,s])=>{
  state.builtins[id]=parseCSV(await fetchText(s.file),'obs',s.label);
});
downloads.push((async()=>{state.builtinNorm=parseCSV(await fetchText('climatologie.csv'),'norm','Riferimenti ufficiali')})());
downloads.push((async()=>{const b=await fetchArchive();state.builtins.marebello=parseCSV(b.csv,'obs',CATALOG.marebello.label);state.builtinMeta=b.metadata})());
const local=(async()=>{try{
  state.db=await dbOpen();
  [state.localObs,state.localNorm]=await Promise.all([dbGet('obs'),dbGet('norm')]);
}catch(e){message('Archiviazione personale non disponibile. Le serie precaricate rimangono utilizzabili. '+e.message,true)}})();
const results=await Promise.allSettled([...downloads,local]);
const failed=results.filter(r=>r.status==='rejected');
if(failed.length)message('Alcune fonti non sono state caricate. '+failed.map(r=>r.reason?.message).join(' · '),true);
state.sourceId=state.builtins.marebello?'marebello':Object.keys(state.builtins)[0]??'local';
refreshMetadata();
refreshSources(true,true);
// Refresh the archive after a Dock or smartphone web app resumes.
let resumeCheck=Date.now(),resumeBusy=false;
async function refreshOnResume(){
  if(document.hidden||resumeBusy||Date.now()-resumeCheck<300000)return;
  resumeBusy=true;resumeCheck=Date.now();
  try{
    const before=state.builtinMeta,b=await fetchArchive(),meta=b.metadata;
    if(!state.builtins.marebello||meta.marebello?.last!==before?.marebello?.last||meta.marebello?.count!==before?.marebello?.count){
      const oldEnd=bounds(state.builtins.marebello)?.end,follow=state.sourceId==='marebello'&&$('end').value===oldEnd;
      state.builtins.marebello=parseCSV(b.csv,'obs',CATALOG.marebello.label);
      if(follow){$('end').max=bounds(state.builtins.marebello).end;$('end').value=bounds(state.builtins.marebello).end;}
      refreshSources(false,false);
    }
    state.builtinMeta=meta;refreshMetadata();
  }catch(e){set('sync-state','Riconnessione necessaria');$('sync-state').classList.add('warning');set('sync-note','Impossibile verificare nuove acquisizioni. I dati già aperti possono non essere aggiornati; riprova quando la connessione è disponibile.');}
  finally{resumeBusy=false}
}
window.addEventListener('focus',refreshOnResume);
window.addEventListener('pageshow',refreshOnResume);
document.addEventListener('visibilitychange',refreshOnResume);
setInterval(refreshOnResume,300000);

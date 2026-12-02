import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {updateData,archiveBundle} from './update.mjs';
import {createHash} from 'node:crypto';
import {todayRome,reportValues,rawValues,reconcile,fetchDay,next} from './source.mjs';
const headers=['data','t_media','t_min','t_max','precipitazioni','umidita','vento_medio','raffica','radiazione_media','pressione_media','dew_point_media','uv_max_semiorario','radiazione_picco','intensita_pioggia_max'];
const historical='2026-11-24;8.2;5.8;9.2;0;91;1.3;16.1;28;;;;;';
const base=headers.join(';')+'\n'+historical+'\n';
const meta={marebello:{count:1,last:'2026-11-24'},ghcn:{count:5},sync:{state:'pending'}};
const reportHeader=['Data','Avg Temp','Min','Ora Min','Max','Ora Max','Avg UR','Avg Rad','Pioggia','Avg Vento','Raffica','Dir Dom','ET','UV'];
const rawHeader=['Data','Ora','Temp','Max','Min','Umidita','Dew Point','Vento Medio','Direzione','Raffica','Dir. Raffica','Pressione','Pioggia','Intensita','Rad.Sol.','UV'];
const htmlRow=r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
const month='<div>Report Mensile di <strong>Novembre 2026</strong></div><table>'+htmlRow(reportHeader)+[25,26,30].map(d=>htmlRow([d,15,14,'0:00',16,'12:00',80,40,0,5,10,'W','',0])).join('')+'</table>';
const dateLabel=date=>date.split('-').reverse().map((part,i)=>i===2?part:String(Number(part))).join('/');
const raw=(day,n=48,temp=15)=>{const date=typeof day==='number'?'2026-11-'+String(day).padStart(2,'0'):day;return '<table>'+htmlRow(rawHeader)+Array.from({length:n},(_,i)=>{const slot=i+1;return htmlRow([dateLabel(slot===48?next(date,1):date),Math.floor(slot%48/2)+':'+(slot%2?'30':'00'),temp,16,14,80,11,5,'W',10,'W',1015,0,0,40,.2])}).join('')+'</table>'};
function source(n26=44,temp=15){return async (url,options)=>{
  if(url.includes('scriptarchivionoaa'))return new Response(month);
  const day=Number(next('20'+options.body.get('aa')+'-'+options.body.get('mm')+'-'+options.body.get('gg'),-1).slice(8));
  return new Response(raw(day,day===26?n26:48,temp));
}}
const now=new Date('2026-11-27T06:29:00Z');
test('snapshot canonico atomico: CSV, metadati, checksum e release visibile',async()=>{
  const updated=await updateData(base,meta,now,source());
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
  const b=archiveBundle(updated.csv,updated.meta,html);
  assert.equal(b.schema,1);assert.equal(b.release,b.metadata.release);assert.ok(html.includes('>'+b.release+'</strong>'));
  assert.equal(b.sha256,createHash('sha256').update(updated.csv).digest('hex'));
  assert.equal(b.csv,updated.csv);assert.equal(b.metadata.sync.lastValid,'2026-11-25');
  assert.throws(()=>archiveBundle(updated.csv,updated.meta,'<html/>'),/Release visibile/);
});
test('27 novembre: recupera il 25, rifiuta 44/48 il 26 e distingue data e controllo',async()=>{
  const result=await updateData(base,meta,now,source());
  assert.equal(result.meta.sync.state,'warning');assert.equal(result.meta.sync.added,1);
  assert.equal(result.meta.sync.lastValid,'2026-11-25');assert.equal(result.meta.sync.target,'2026-11-26');
  assert.equal(result.meta.sync.lastAttempt,now.toISOString());assert.match(result.meta.sync.message,/44\/48/);
  assert.ok(result.csv.includes(historical+'\n'));assert.ok(!result.csv.includes('2026-11-26;'));
  assert.ok(result.csv.includes('2026-11-25;15;14;16;0;80;5;10;40;1015;11;0.2;40;0'));
  assert.equal(result.meta.ghcn.count,5);assert.equal(result.meta.marebello.count,2);
  const second=await updateData(result.csv,result.meta,now,source(48));
  assert.equal(second.meta.sync.state,'ok');assert.equal(second.meta.sync.added,1);assert.equal(second.meta.sync.lastValid,'2026-11-26');
  assert.equal(second.meta.marebello.count,3);assert.equal(second.meta.marebello.values.precipitazioni,3);
  const third=await updateData(second.csv,second.meta,now,source(48));
  assert.equal(third.meta.sync.added,0);assert.equal(third.csv,second.csv);assert.equal(third.meta.sync.checks[0].state,'verified');
});
test('nessuna stima, nessuna modifica delle giornate già archiviate, nessun duplicato',async()=>{
  const good=await updateData(base,meta,now,source(48));
  const bad=await updateData(good.csv,good.meta,now,source(48,15.5));
  assert.equal(bad.csv,good.csv);assert.equal(bad.meta.sync.state,'warning');assert.match(bad.meta.sync.message,/non concordanti/);
  await assert.rejects(updateData(base+historical+'\n',meta,now,source()),/Archivio non valido/);
});
test('l’archivio semiorario precede ogni report mensile',async()=>{
  const order=[],fetcher=source(48);
  await updateData(base,meta,now,async(url,opts)=>{order.push(url.includes('scriptarchivionoaa')?'report':'archive');return fetcher(url,opts)});
  assert.deepEqual(order,['archive','report','archive','report']);
});
test('controlli sul report, sulle osservazioni e sul fuso italiano',()=>{
  assert.equal(todayRome(new Date('2026-11-26T23:05:00Z')),'2026-11-27');
  assert.throws(()=>rawValues(raw(26,44),'2026-11-26'),/44\/48/);
  assert.throws(()=>reportValues(month,'2026-12-25'),/titolo/);
  assert.throws(()=>reconcile(reportValues(month,'2026-11-25'),rawValues(raw(25,48,16),'2026-11-25')),/non concordanti/);
});
test('la mezzanotte successiva appartiene a D, quella iniziale a D-1',()=>{
  const html=raw(26).replace('</table>',htmlRow(['26/11/2026','0:00',12,12,12,80,11,5,'W',10,'W',1015,99,0,40,.2])+'</table>').replace(htmlRow(['27/11/2026','0:00',15,16,14,80,11,5,'W',10,'W',1015,0,0,40,.2]),htmlRow(['27/11/2026','0:00',15,16,14,80,11,5,'W',10,'W',1015,3,0,40,.2]));
  const day=rawValues(html,'2026-11-26');
  assert.equal(day.precipitazioni,3);assert.equal(day.t_min,14);
  assert.throws(()=>rawValues(raw(26,47),'2026-11-26'),/47\/48/);
});
test('richiesta d’archivio: include D+1 anche al cambio di mese e anno',async()=>{
  const check=async(day,expected)=>{await assert.rejects(fetchDay(day,async(url,opts)=>{
    assert.ok(url.endsWith('scriptarchivio.php'));assert.deepEqual(Object.fromEntries(opts.body),expected);
    assert.equal(opts.headers['Cache-Control'],'no-cache');return new Response('',{status:503});
  }),/503/)};
  await check('2026-11-28',{gg2:'27',mm2:'11',aa2:'26',gg:'29',mm:'11',aa:'26',OK:'Vai'});
  await check('2026-11-30',{gg2:'29',mm2:'11',aa2:'26',gg:'01',mm:'12',aa:'26',OK:'Vai'});
  await check('2026-12-31',{gg2:'30',mm2:'12',aa2:'26',gg:'01',mm:'01',aa:'27',OK:'Vai'});
  await check('2027-01-01',{gg2:'31',mm2:'12',aa2:'26',gg:'02',mm:'01',aa:'27',OK:'Vai'});
  assert.equal(next('2026-11-30',1),'2026-12-01');
});
test('30 novembre: usa il campione reale di dicembre; 1 dicembre ancora incompleto',async()=>{
  let reportReads=0;
  const fetcher=async(url,opts)=>{
    if(url.includes('scriptarchivionoaa')){reportReads++;assert.ok(url.endsWith('mesi=11-2026'));return new Response(month)}
    const end=opts.body.get('mm')+'-'+opts.body.get('gg');
    return new Response(end==='12-01'?raw('2026-11-30'):raw('2026-12-01',38));
  };
  const row=await fetchDay('2026-11-30',fetcher);assert.equal(row.data,'2026-11-30');assert.equal(row.t_media,15);
  await assert.rejects(fetchDay('2026-12-01',fetcher),/38\/48/);assert.equal(reportReads,1);
  assert.throws(()=>rawValues(raw('2026-11-30',47),'2026-11-30'),/47\/48/);
  assert.equal(rawValues(raw('2026-12-31'),'2026-12-31').t_media,15);
});
test('prevale lo storico di base nell’archivio reale; metadati e righe sono coerenti',async()=>{
  const csv=await readFile(new URL('../data/marebello.csv',import.meta.url),'utf8');
  const meta=JSON.parse(await readFile(new URL('../data/metadata.json',import.meta.url),'utf8'));
  const historical=csv.trimEnd().split('\n').filter((line,i)=>i===0||line.slice(0,10)<='2026-11-24').join('\n')+'\n';
  const result=await updateData(historical,meta,now,source());
  assert.ok(result.csv.startsWith(historical));assert.equal(result.meta.marebello.last,'2026-11-25');
  assert.equal(result.meta.marebello.count,historical.trimEnd().split('\n').length);
  assert.equal(result.meta.sync.lastValid,'2026-11-25');assert.equal(result.meta.sync.remaining,1);
});

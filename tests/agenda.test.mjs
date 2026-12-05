import {test} from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import fs from 'node:fs';import worker,{slots,validDate} from '../worker/index.js';
function env(){const sql=new DatabaseSync(':memory:');for(const file of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sql.exec(fs.readFileSync('drizzle/'+file,'utf8').replaceAll('--> statement-breakpoint',''));return {DB:{async batch(statements){sql.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.run());sql.exec('COMMIT');return results;}catch(e){sql.exec('ROLLBACK');throw e;}},prepare(query){let args=[];return {bind(...a){args=a;return this;},async first(){return sql.prepare(query).get(...args)||null;},async all(){return {results:sql.prepare(query).all(...args)};},async run(){return {meta:sql.prepare(query).run(...args)};}};}},ADMIN_BOOTSTRAP_EMAIL:'owner@example.test'};}
const req=(path,method='GET',data,who='owner@example.test',origin='https://agenda.test')=>new Request('https://agenda.test'+path,{method,headers:{...(who?{'oai-authenticated-user-id':'test-user','oai-authenticated-user-email':who}:{}),...(method!=='GET'?{'Content-Type':'application/json',Origin:origin}:{})},body:data?JSON.stringify(data):undefined});
const date='2027-01-14';
test('only Wed-Sat, duration and opening bounds, overlapping ranges',()=>{const now={date:'2027-01-01',minute:0};assert.equal(slots('2027-01-11',60,[],now).length,0);assert.equal(slots(date,60,[],now).at(-1),'17:00');assert.equal(slots(date,105,[],now).at(-1),'16:00');const b=[{date,start:600,end:660}];const result=slots(date,60,b,now);assert.ok(!result.includes('09:15'));assert.ok(result.includes('09:00'));assert.ok(result.includes('11:00'));assert.deepEqual(slots(date,15,[{date,start:540,end:1035}],now),[]);assert.equal(validDate('2027-02-30'),false);});
test('anonymous, wrong account and cross-origin writes rejected',async()=>{const e=env();assert.equal((await worker.fetch(req('/api/admin/entries','GET',null,''),e)).status,403);assert.equal((await worker.fetch(req('/api/admin/entries','GET',null,'client@example.test'),e)).status,403);assert.equal((await worker.fetch(req('/api/admin/entries','POST',{},'owner@example.test','https://evil.test'),e)).status,403);});
test('saved blocks affect public availability without leaking notes; removal and restore persist',async()=>{const e=env();const r=await worker.fetch(req('/api/admin/entries','POST',{date,start:540,end:1020,kind:'block',note:'particular',client:''}),e);assert.equal(r.status,201);const {id}=await r.json();const get=()=>worker.fetch(req('/api/availability?service=manicure&date='+date,'GET',null,''),e);let data=await (await get()).json();assert.deepEqual(data.days[0].slots,[]);assert.ok(!JSON.stringify(data).includes('particular'));assert.equal((await worker.fetch(req('/api/admin/entries/'+id,'PATCH',{action:'remove'}),e)).status,200);assert.ok((await (await get()).json()).days[0].slots.length);await worker.fetch(req('/api/admin/entries/'+id,'PATCH',{action:'restore'}),e);assert.deepEqual((await (await get()).json()).days[0].slots,[]);});
test('appointment overlap rejected atomically, adjacent allowed, private client data omitted',async()=>{const e=env(),post=(start,end)=>worker.fetch(req('/api/admin/entries','POST',{date,start,end,kind:'appointment',note:'nail',client:'Maria'}),e);assert.equal((await post(600,660)).status,201);assert.equal((await post(615,675)).status,409);assert.equal((await post(660,720)).status,201);const pub=await (await worker.fetch(req('/api/availability?service=laser&date='+date,'GET',null,''),e)).json();assert.ok(!JSON.stringify(pub).includes('Maria'));});
test('transfer restricts all admin writes to new account',async()=>{const e=env();const result=await worker.fetch(req('/api/admin/access','PUT',{email:'juh@example.test',confirm:'juh@example.test'}),e);assert.equal(result.status,200);assert.equal((await worker.fetch(req('/api/admin/me'),e)).status,403);assert.equal((await worker.fetch(req('/api/admin/me','GET',null,'juh@example.test'),e)).status,200);});
test('multiple services share the 17h last start and still cannot cross a block',async()=>{const e=env();const path='/api/availability?services=manicure,pedicure&date='+date;let data=await (await worker.fetch(req(path,'GET',null,''),e)).json();assert.equal(data.days[0].slots.at(-1),'16:00');await worker.fetch(req('/api/admin/entries','POST',{date,start:660,end:720,kind:'block',note:'',client:''}),e);data=await (await worker.fetch(req(path,'GET',null,''),e)).json();assert.ok(data.days[0].slots.includes('09:00'));assert.ok(!data.days[0].slots.includes('09:15'));assert.ok(!data.days[0].slots.includes('10:00'));assert.ok(data.days[0].slots.includes('12:00'));});
test('invalid and duplicate service selections rejected; old single-service URL remains supported',async()=>{const e=env();for(const list of ['','manicure,manicure','manicure,invalid','constructor'])assert.equal((await worker.fetch(req('/api/availability?services='+encodeURIComponent(list)+'&date='+date,'GET',null,''),e)).status,400);assert.equal((await worker.fetch(req('/api/availability?service=manicure&date='+date,'GET',null,''),e)).status,200);});

test('premium durations, starting price and reflexology match the requested catalog',async()=>{const {services}=await import('../public/catalog.js');assert.equal(services.find(s=>s.id==='manicure-spa').minutes,60);assert.equal(services.find(s=>s.id==='pedicure-spa').minutes,60);assert.equal(services.find(s=>s.id==='combo-spa').minutes,115);assert.equal(services.find(s=>s.id==='podologia').priceFrom,true);const reflex=services.find(s=>s.id==='reflexologia');assert.equal(reflex.minutes,45);assert.equal(reflex.price,85);const e=env();const d=await (await worker.fetch(req('/api/availability?service=manicure-spa&date='+date,'GET',null,''),e)).json();assert.equal(d.days[0].slots.at(-1),'17:00');});
test('public booking is persisted once, occupies its full duration, and only admin can see or confirm it',async()=>{const e=env(),booking={requestId:crypto.randomUUID(),phone:'11987654321',name:'Cliente de teste',date,time:'09:00',services:['manicure-spa','reflexologia']};const post=()=>worker.fetch(req('/api/bookings','POST',booking,''),e);const first=await post();assert.equal(first.status,201);assert.equal((await post()).status,200);const race=await worker.fetch(req('/api/bookings','POST',{...booking,requestId:crypto.randomUUID(),phone:'11987654321',name:'Outra cliente'},''),e);assert.equal(race.status,409);let list=await (await worker.fetch(req('/api/admin/entries'),e)).json();assert.equal(list.entries.length,1);const row=list.entries[0];assert.equal(row.client,'Cliente de teste');assert.equal(row.start,540);assert.equal(row.end,645);assert.equal(row.total,14500);assert.equal(row.status,'pending');assert.equal(JSON.parse(row.services).length,2);const availability=await (await worker.fetch(req('/api/availability?service=reflexologia&date='+date,'GET',null,''),e)).json();assert.ok(!JSON.stringify(availability).includes('Cliente de teste'));assert.ok(!availability.days[0].slots.includes('10:45'));assert.ok(availability.days[0].slots.includes('11:00'));assert.equal((await worker.fetch(req('/api/admin/entries/'+row.id,'PATCH',{action:'confirm'},''),e)).status,403);await worker.fetch(req('/api/admin/entries/'+row.id,'PATCH',{action:'confirm'}),e);list=await (await worker.fetch(req('/api/admin/entries'),e)).json();assert.equal(list.entries[0].status,'confirmed');await worker.fetch(req('/api/admin/entries/'+row.id,'PATCH',{action:'remove'}),e);const freed=await (await worker.fetch(req('/api/availability?service=reflexologia&date='+date,'GET',null,''),e)).json();assert.ok(freed.days[0].slots.includes('09:00'));list=await (await worker.fetch(req('/api/admin/entries'),e)).json();assert.equal(list.entries[0].active,0);});
test('bookings reject closed days, bad inputs, altered totals and overlaps',async()=>{const e=env(),b={requestId:crypto.randomUUID(),phone:'11987654321',name:'Teste',date,time:'17:15',services:['combo-spa'],total:1};assert.equal((await worker.fetch(req('/api/bookings','POST',b,''),e)).status,400);assert.equal((await worker.fetch(req('/api/bookings','POST',{...b,date:'2027-01-17',time:'09:00'},''),e)).status,400);assert.equal((await worker.fetch(req('/api/bookings','POST',{...b,time:'09:00'},'','https://other.test'),e)).status,403);await worker.fetch(req('/api/bookings','POST',{...b,time:'09:00'},''),e);const list=await (await worker.fetch(req('/api/admin/entries'),e)).json();assert.equal(list.entries[0].total,10000);});

test('Vercel public booking uses the shared DB without granting admin access',async()=>{const e=env(),origin='https://espacodajuh.vercel.app',b={requestId:crypto.randomUUID(),phone:'11987654321',name:'Cliente Vercel',date,time:'09:00',services:['reflexologia']};assert.equal((await worker.fetch(req('/api/bookings','POST',b,'',origin),e)).status,201);const availability=await (await worker.fetch(req('/api/availability?service=reflexologia&date='+date,'GET',null,''),e)).json();assert.ok(!availability.days[0].slots.includes('09:00'));assert.ok(!JSON.stringify(availability).includes('Cliente Vercel'));const entries=await (await worker.fetch(req('/api/admin/entries'),e)).json();assert.equal(entries.entries[0].client,'Cliente Vercel');assert.equal((await worker.fetch(req('/api/admin/entries','GET',null,''),e)).status,403);assert.equal((await worker.fetch(req('/api/admin/entries','POST',{},'owner@example.test',origin),e)).status,403);assert.equal((await worker.fetch(req('/api/bookings','POST',{...b,requestId:crypto.randomUUID()},'','https://evil.test'),e)).status,403);});

test('Vercel routes connect only public APIs and redirect admin to its authenticated host',()=>{const c=JSON.parse(fs.readFileSync('vercel.json'));assert.equal(c.buildCommand,'node scripts/build-vercel.mjs');assert.equal(c.outputDirectory,'dist');assert.deepEqual(c.rewrites.map(r=>r.source),['/api/availability','/api/bookings','/api/my-booking']);assert.ok(c.rewrites.every(r=>r.destination.startsWith('https://espaco-da-juh-agenda.wiseraven8.chatgpt.site/api/')));assert.ok(c.redirects.some(r=>r.source==='/admin'&&r.destination.endsWith('/admin')));assert.ok(c.headers[0].headers.some(h=>h.key==='Cache-Control'&&h.value==='no-store'));});

test('new Vercel domain from the client screenshot can book, without weakening admin protection',async()=>{const e=env(),origin='https://espa-odajuh.vercel.app',b={requestId:crypto.randomUUID(),phone:'11987654321',name:'Teste novo domínio',date,time:'09:00',services:['combo']};const result=await worker.fetch(req('/api/bookings','POST',b,'',origin),e);assert.equal(result.status,201);const saved=await result.json();const list=await (await worker.fetch(req('/api/admin/entries'),e)).json();assert.equal(list.entries[0].id,saved.id);assert.equal(list.entries[0].status,'pending');assert.equal((await worker.fetch(req('/api/admin/entries','POST',{},'owner@example.test',origin),e)).status,403);});

test('actual production origin with double h saves a pending booking and keeps admin private',async()=>{const e=env(),origin='https://espa-odajuhh.vercel.app',b={requestId:crypto.randomUUID(),phone:'11987654321',name:'Teste origem real',date,time:'09:00',services:['combo']};const response=await worker.fetch(req('/api/bookings','POST',b,'',origin),e);assert.equal(response.status,201);const saved=await response.json();const list=await (await worker.fetch(req('/api/admin/entries'),e)).json();assert.equal(list.entries[0].id,saved.id);assert.equal(list.entries[0].status,'pending');assert.equal((await worker.fetch(req('/api/admin/entries','GET',null,''),e)).status,403);assert.equal((await worker.fetch(req('/api/admin/entries','POST',{},'owner@example.test',origin),e)).status,403);for(const spoof of ['https://espa-odajuhh.vercel.app.evil.test','http://espa-odajuhh.vercel.app'])assert.equal((await worker.fetch(req('/api/bookings','POST',{},'',spoof),e)).status,403);});

test('every service and combination must end by 18h on the whole-hour grid',async()=>{
const {services}=await import('../public/catalog.js'),{dailyStarts}=await import('../public/time.js');const grid=dailyStarts();assert.equal(grid.length,9);assert.equal(grid.at(-1),'17:00');
for(const ids of [...services.map(s=>[s.id]),['manicure','pedicure'],services.map(s=>s.id)]){
const e=env(),duration=ids.reduce((n,id)=>n+services.find(s=>s.id===id).minutes,0),expected=grid.filter(t=>Number(t.slice(0,2))*60+duration<=1080);
const available=await (await worker.fetch(req('/api/availability?services='+ids.join(',')+'&date='+date,'GET',null,''),e)).json();assert.deepEqual(available.days[0].slots,expected);
const b={requestId:crypto.randomUUID(),name:'Limite de saída',phone:'11987654321',date,time:'17:00',services:ids};assert.equal((await worker.fetch(req('/api/bookings','POST',b,''),e)).status,duration<=60?201:400);
}
});

test('updated premium prices and nail polish are saved using server prices and combined times',async()=>{const {services}=await import('../public/catalog.js');assert.deepEqual(services.slice(0,7).map(s=>s.id),['manicure','manicure-spa','pedicure','pedicure-spa','combo','combo-spa','esmaltacao']);assert.equal(services.find(s=>s.id==='manicure-spa').price,60);assert.equal(services.find(s=>s.id==='pedicure-spa').price,80);const e=env(),b={requestId:crypto.randomUUID(),phone:'11987654321',name:'Teste catálogo atualizado',date,time:'09:00',services:['manicure-spa','esmaltacao'],total:1};assert.equal((await worker.fetch(req('/api/bookings','POST',b,''),e)).status,201);const list=await (await worker.fetch(req('/api/admin/entries'),e)).json(),row=list.entries[0];assert.equal(row.total,8500);assert.equal(row.end,630);const chosen=JSON.parse(row.services);assert.equal(chosen.find(s=>s.id==='esmaltacao').price,25);assert.equal(chosen.find(s=>s.id==='esmaltacao').minutes,30);});

test('the fixed grid displays 09h through 17h for any duration while past slots stay unavailable',async()=>{const {dailyStarts,endTime}=await import('../public/time.js');const displayed=dailyStarts(60),available=slots(date,60,[],{date,minute:645});assert.equal(displayed[0],'09:00');assert.equal(displayed.at(-1),'17:00');assert.ok(!available.includes('09:00'));assert.equal(available[0],'15:00');for(const duration of [15,30,45,60,70,105,115,480,900])assert.deepEqual(dailyStarts(duration),displayed);assert.equal(endTime('17:00',115),'18:55');assert.equal(endTime('17:00',900),'08:00 (+1 dia)');});

test('late overlapping bookings are rejected, whole-day block includes 17h, and cross-day conflicts persist',async()=>{const e=env();const post=(time,ids=['manicure'])=>worker.fetch(req('/api/bookings','POST',{requestId:crypto.randomUUID(),phone:'11987654321',name:'Teste horários finais',date,time,services:ids},''),e);assert.equal((await post('16:00',['manicure-spa','esmaltacao'])).status,201);assert.equal((await post('17:00')).status,409);const blocked=env();assert.equal((await worker.fetch(req('/api/admin/entries','POST',{date,start:540,end:1035,kind:'block',note:'Folga',client:''}),blocked)).status,201);const av=await (await worker.fetch(req('/api/availability?service=manicure&date='+date,'GET',null,''),blocked)).json();assert.deepEqual(av.days[0].slots,[]);
const cross=env();await cross.DB.prepare("INSERT INTO schedule_entries (id,date,start,end,kind,client,created_at) VALUES (?,?,?,?,?,?,?)").bind('overnight',date,1020,2000,'appointment','Atendimento extenso','2026-01-01').run();const next='2027-01-15';const unavailable=await (await worker.fetch(req('/api/availability?service=manicure&date='+next,'GET',null,''),cross)).json();assert.ok(!unavailable.days[0].slots.includes('09:00'));assert.ok(unavailable.days[0].slots.includes('10:00'));assert.equal((await worker.fetch(req('/api/bookings','POST',{requestId:crypto.randomUUID(),phone:'11987654321',name:'Teste conflito entre datas',date:next,time:'09:00',services:['manicure']},''),cross)).status,409);});

test('migration preserves existing appointments and extends full-day blocks to include the final start',()=>{const db=new DatabaseSync(':memory:');for(const file of ['0000_availability.sql','0001_booking_details.sql'])db.exec(fs.readFileSync('drizzle/'+file,'utf8').replaceAll('--> statement-breakpoint',''));db.exec("INSERT INTO settings VALUES ('admin_email','juh@example.test'); INSERT INTO schedule_entries (id,date,start,end,kind,note,client,created_at,status,services,total) VALUES ('existing','2027-01-14',540,600,'appointment','nota','Maria','2026-01-01','pending','[]',10000),('day','2027-01-15',540,1020,'block','','','2026-01-01','confirmed','[]',0);");db.exec(fs.readFileSync('drizzle/0002_fixed_start_grid.sql','utf8').replaceAll('--> statement-breakpoint',''));assert.equal(db.prepare('SELECT count(*) n FROM schedule_entries').get().n,2);assert.equal(db.prepare("SELECT total,client,status FROM schedule_entries WHERE id='existing'").get().total,10000);assert.equal(db.prepare("SELECT end FROM schedule_entries WHERE id='day'").get().end,1035);assert.equal(db.prepare("SELECT value FROM settings WHERE key='admin_email'").get().value,'juh@example.test');});

test('release only the identified pending examples, retain history and preserve other clients',()=>{const db=new DatabaseSync(':memory:');for(const name of ['0000_availability.sql','0001_booking_details.sql','0002_fixed_start_grid.sql'])db.exec(fs.readFileSync('drizzle/'+name,'utf8').replaceAll('--> statement-breakpoint',''));const add=db.prepare("INSERT INTO schedule_entries (id,date,start,end,kind,client,created_at,status) VALUES (?,'2026-11-14',690,750,'appointment',?,'2026-11-13',?)");add.run('02f96531-08da-40d7-8478-d2e64f6eee18','Example','pending');add.run('087e11ab-4ea7-4506-a6b0-b1cf11a80415','Confirmed example','confirmed');add.run('other-customer','Outra cliente','pending');db.exec(fs.readFileSync('drizzle/0003_release_pending_examples.sql','utf8'));assert.equal(db.prepare('SELECT count(*) n FROM schedule_entries').get().n,3);assert.equal(db.prepare("SELECT active FROM schedule_entries WHERE id='02f96531-08da-40d7-8478-d2e64f6eee18'").get().active,0);assert.equal(db.prepare("SELECT active FROM schedule_entries WHERE id='087e11ab-4ea7-4506-a6b0-b1cf11a80415'").get().active,1);assert.equal(db.prepare("SELECT active FROM schedule_entries WHERE id='other-customer'").get().active,1);});

test('December extra dates open with the new start pattern without opening other Mondays or Tuesdays',async()=>{const {dailyStarts}=await import('../public/time.js');for(const day of [14,15,21,22,28,29]){const d='2026-12-'+day,e=env();const data=await (await worker.fetch(req('/api/availability?service=manicure&date='+d,'GET',null,''),e)).json();assert.equal(data.days[0].open,true);assert.deepEqual(data.days[0].slots,dailyStarts().slice(0,9));const b={requestId:crypto.randomUUID(),phone:'11987654321',name:'Teste data extra',date:d,time:'09:15',services:['manicure']};assert.equal((await worker.fetch(req('/api/bookings','POST',b,''),e)).status,400);assert.equal((await worker.fetch(req('/api/bookings','POST',{...b,time:'10:00'},''),e)).status,201);}for(const d of ['2026-12-07','2026-12-08','2026-12-13','2027-12-14']){const data=await (await worker.fetch(req('/api/availability?service=manicure&date='+d,'GET',null,''),env())).json();assert.equal(data.days[0].open,false);}const e=env();assert.equal((await worker.fetch(req('/api/admin/entries','POST',{date:'2026-12-14',start:540,end:1035,kind:'block',note:'Folga',client:''}),e)).status,201);const data=await (await worker.fetch(req('/api/availability?service=manicure&date=2026-12-14','GET',null,''),e)).json();assert.deepEqual(data.days[0].slots,[]);});

test('new prices and service lengths are authoritative on bookings',async()=>{const {services}=await import('../public/catalog.js');const find=id=>services.find(s=>s.id===id);assert.equal(find('manicure').minutes,50);assert.equal(find('pedicure').minutes,50);assert.equal(find('manicure-spa').minutes,60);assert.equal(find('manicure-spa').price,60);assert.equal(find('pedicure-spa').minutes,60);assert.equal(find('pedicure-spa').price,80);assert.equal(find('peeling').price,350);const e=env();assert.equal((await worker.fetch(req('/api/bookings','POST',{requestId:crypto.randomUUID(),phone:'11987654321',name:'Teste valores novos',date:'2026-12-14',time:'09:00',services:['manicure-spa','pedicure-spa','peeling'],total:1},''),e)).status,201);const rows=await (await worker.fetch(req('/api/admin/entries'),e)).json();assert.equal(rows.entries[0].total,49000);assert.equal(rows.entries[0].end,720);});

test('payment window is exactly 2 hours and retries never extend the deadline',async()=>{const e=env(),b={requestId:crypto.randomUUID(),phone:'11987654321',name:'Teste prazo',date,time:'09:00',services:['manicure']};const first=await (await worker.fetch(req('/api/bookings','POST',b,''),e)).json();const row=await e.DB.prepare('SELECT * FROM schedule_entries WHERE id=?').bind(b.requestId).first();assert.equal(Date.parse(first.paymentDeadline)-Date.parse(row.created_at),2*60*60*1000);const again=await (await worker.fetch(req('/api/bookings','POST',b,''),e)).json();assert.equal(again.paymentDeadline,first.paymentDeadline);});

test('expired unpaid booking releases its slot, keeps history and cannot be confirmed or restored',async()=>{const e=env(),id=crypto.randomUUID(),b={requestId:id,phone:'11987654321',name:'Teste vencido',date,time:'09:00',services:['manicure']};assert.equal((await worker.fetch(req('/api/bookings','POST',b,''),e)).status,201);await e.DB.prepare('UPDATE schedule_entries SET created_at=? WHERE id=?').bind(new Date(Date.now()-2*60*60*1000-1000).toISOString(),id).run();const available=await (await worker.fetch(req('/api/availability?service=manicure&date='+date,'GET',null,''),e)).json();assert.ok(available.days[0].slots.includes('09:00'));const row=await e.DB.prepare('SELECT * FROM schedule_entries WHERE id=?').bind(id).first();assert.equal(row.active,0);assert.equal(row.status,'expired');for(const action of ['confirm','restore'])assert.equal((await worker.fetch(req('/api/admin/entries/'+id,'PATCH',{action}),e)).status,409);const expired=await worker.fetch(req('/api/bookings','POST',b,''),e);assert.equal(expired.status,409);assert.equal((await expired.json()).code,'PAYMENT_EXPIRED');assert.equal((await worker.fetch(req('/api/bookings','POST',{...b,requestId:crypto.randomUUID(),phone:'11987654321',name:'Nova cliente'},''),e)).status,201);const list=await (await worker.fetch(req('/api/admin/entries'),e)).json();assert.equal(list.entries.length,2);assert.ok(list.entries.find(r=>r.id===id).paymentDeadline);assert.ok(!JSON.stringify(available).includes('Teste vencido'));});

test('confirmation before the deadline protects a paid booking from expiry',async()=>{const e=env(),id=crypto.randomUUID();await worker.fetch(req('/api/bookings','POST',{requestId:id,phone:'11987654321',name:'Sinal confirmado',date,time:'09:00',services:['manicure']},''),e);assert.equal((await worker.fetch(req('/api/admin/entries/'+id,'PATCH',{action:'confirm'}),e)).status,200);await e.DB.prepare('UPDATE schedule_entries SET created_at=? WHERE id=?').bind(new Date(Date.now()-4*60*60*1000).toISOString(),id).run();const available=await (await worker.fetch(req('/api/availability?service=manicure&date='+date,'GET',null,''),e)).json();assert.ok(!available.days[0].slots.includes('09:00'));const row=await e.DB.prepare('SELECT active,status FROM schedule_entries WHERE id=?').bind(id).first();assert.equal(row.active,1);assert.equal(row.status,'confirmed');});

test('boundary expires at 2h, preserves the last millisecond and never expires blocks',async()=>{const {expirePending}=await import('../worker/index.js');const e=env(),now=Date.parse('2026-11-16T18:00:00.000Z');const add=(id,created,kind='appointment')=>e.DB.prepare("INSERT INTO schedule_entries (id,date,start,end,kind,created_at,status) VALUES (?,?,540,600,?,?,'pending')").bind(id,date,kind,created).run();await add('boundary',new Date(now-7200000).toISOString());await add('before',new Date(now-7199999).toISOString());await add('block',new Date(now-86400000).toISOString(),'block');await expirePending(e,now);assert.equal((await e.DB.prepare('SELECT status FROM schedule_entries WHERE id=?').bind('boundary').first()).status,'expired');assert.equal((await e.DB.prepare('SELECT active FROM schedule_entries WHERE id=?').bind('before').first()).active,1);assert.equal((await e.DB.prepare('SELECT active FROM schedule_entries WHERE id=?').bind('block').first()).active,1);});

test('customer identity normalizes phone formats and rejects missing or malformed phones',async()=>{
const {normalizePhone}=await import('../worker/index.js');
for(const phone of ['(11) 98765-4321','11987654321','+55 (11) 98765-4321','5511987654321'])assert.equal(normalizePhone(phone),'5511987654321');
assert.equal(normalizePhone('(11) 3456-7890'),'551134567890');
for(const phone of [undefined,null,1234,'','abc11987654321','00000000000','119999','+1 555 555 5555'])assert.equal(normalizePhone(phone),null);
const e=env();for(const phone of [undefined,'','invalid'])assert.equal((await worker.fetch(req('/api/bookings','POST',{requestId:crypto.randomUUID(),name:'Cliente',phone,date,time:'09:00',services:['manicure']},''),e)).status,400);
assert.equal((await (await worker.fetch(req('/api/admin/customers'),e)).json()).customers.length,0);
});

test('customer list preserves names and history; block by phone prevents renamed bookings and can be undone',async()=>{
const e=env(),first={requestId:crypto.randomUUID(),name:'Ana',phone:'(11) 98765-4321',date,time:'09:00',services:['manicure']};
assert.equal((await worker.fetch(req('/api/bookings','POST',first,''),e)).status,201);
assert.equal((await worker.fetch(req('/api/admin/entries/'+first.requestId,'PATCH',{action:'confirm'}),e)).status,200);
const path='/api/admin/customers/5511987654321';
assert.equal((await worker.fetch(req(path,'PATCH',{blocked:true}),e)).status,200);
let customers=(await (await worker.fetch(req('/api/admin/customers'),e)).json()).customers;
assert.equal(customers[0].name,'Ana');assert.equal(customers[0].phone,'5511987654321');assert.equal(customers[0].blocked,true);assert.equal(customers[0].bookings.length,1);
for(const phone of ['11987654321','+55 (11) 98765-4321']){
const denied=await worker.fetch(req('/api/bookings','POST',{...first,requestId:crypto.randomUUID(),name:'Outro nome',phone,time:'11:00'},''),e);
assert.equal(denied.status,403);assert.equal((await denied.json()).code,'CUSTOMER_BLOCKED');}
let row=await e.DB.prepare('SELECT active,status FROM schedule_entries WHERE id=?').bind(first.requestId).first();assert.equal(row.active,1);assert.equal(row.status,'confirmed');
assert.equal((await worker.fetch(req('/api/bookings','POST',{...first,requestId:crypto.randomUUID(),phone:'21976543210',time:'11:00'},''),e)).status,201);
assert.equal((await worker.fetch(req(path,'PATCH',{blocked:false}),e)).status,200);
assert.equal((await worker.fetch(req('/api/bookings','POST',{...first,requestId:crypto.randomUUID(),time:'13:00'},''),e)).status,201);
await worker.fetch(req('/api/admin/entries/'+first.requestId,'PATCH',{action:'remove'}),e);
customers=(await (await worker.fetch(req('/api/admin/customers'),e)).json()).customers;
const ana=customers.find(c=>c.phone==='5511987654321');assert.equal(ana.bookings.length,2);assert.ok(ana.bookings.some(b=>!b.active));assert.equal(ana.blocked,false);
const pub=JSON.stringify(await (await worker.fetch(req('/api/availability?service=manicure&date='+date,'GET',null,''),e)).json());assert.ok(!pub.includes('Ana'));assert.ok(!pub.includes('5511987654321'));assert.ok(!pub.includes('blocked'));
});

test('customer list and blocking require admin auth, same origin and support a number without booking history',async()=>{
const e=env();for(const who of ['', 'client@example.test']){assert.equal((await worker.fetch(req('/api/admin/customers','GET',null,who),e)).status,403);assert.equal((await worker.fetch(req('/api/admin/customers/5511987654321','PATCH',{blocked:true},who),e)).status,403);}
assert.equal((await worker.fetch(req('/api/admin/customers/5511987654321','PATCH',{blocked:true},'owner@example.test','https://evil.test'),e)).status,403);
assert.equal((await worker.fetch(req('/api/admin/customers/5511987654321','PATCH',{blocked:'true'}),e)).status,400);
assert.equal((await worker.fetch(req('/api/admin/customers/5511987654321','PATCH',{blocked:true}),e)).status,200);
const {customers}=await (await worker.fetch(req('/api/admin/customers'),e)).json();
assert.equal(customers[0].blocked,true);
assert.deepEqual(customers[0].bookings,[]);
for(const service of ['manicure','reflexologia']){
  const booking={requestId:crypto.randomUUID(),name:'Cliente',phone:'(11) 98765-4321',date,time:'09:00',services:[service]};
  assert.equal((await worker.fetch(req('/api/bookings','POST',booking,''),e)).status,403);
}
await worker.fetch(req('/api/admin/entries','POST',{date,start:540,end:600,kind:'appointment',client:'Antiga',note:''}),e);
const list=(await (await worker.fetch(req('/api/admin/customers'),e)).json()).customers;assert.equal(list[0].name,'Antiga');assert.equal(list[0].phone,null);assert.equal(list[0].bookings.length,1);
});

test('atomic insert rejects a block arriving after the preliminary phone lookup',async()=>{
const e=env(),base=e.DB.prepare.bind(e.DB);let inject=true;
e.DB.prepare=query=>{const stmt=base(query);if(query.startsWith('INSERT INTO schedule_entries')&&query.includes('customer_blocks')){const run=stmt.run.bind(stmt);stmt.run=async()=>{if(inject){inject=false;await base('INSERT INTO customer_blocks (phone,blocked,updated_at) VALUES (?,1,?)').bind('5511987654321',new Date().toISOString()).run();}return run();};}return stmt;};
const response=await worker.fetch(req('/api/bookings','POST',{requestId:crypto.randomUUID(),name:'Corrida',phone:'11987654321',date,time:'09:00',services:['manicure']},''),e);assert.equal(response.status,403);
assert.equal((await base('SELECT count(*) n FROM schedule_entries').first()).n,0);
});

const publicBooking=(time='09:00',more={})=>({requestId:crypto.randomUUID(),name:'Cliente financeiro',phone:'11987654321',date,time,services:['manicure-spa'],...more});
const clientPost=(e,b)=>worker.fetch(req('/api/bookings','POST',b,''),e);
const unlock=(e,start,enabled=true,d=date)=>worker.fetch(req('/api/admin/extra-hours','PUT',{date:d,start,enabled}),e);
const localDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const report=(e,from=localDay(),to=from)=>worker.fetch(req('/api/admin/revenue?from='+from+'&to='+to),e);

test('extra hours cannot be unlocked and saved old openings are ignored',async()=>{
const e=env();for(const start of [1080,1140]){assert.equal((await unlock(e,start)).status,400);await e.DB.prepare('INSERT INTO extra_openings (date,start,enabled) VALUES (?,?,1)').bind(date,start).run();assert.equal((await clientPost(e,publicBooking(String(start/60)+':00'))).status,400);}
const av=await (await worker.fetch(req('/api/availability?service=manicure&date='+date,'GET',null,''),e)).json();assert.equal(av.days[0].slots.at(-1),'17:00');assert.deepEqual(av.days[0].extraUnlocked,[]);
assert.deepEqual((await (await worker.fetch(req('/api/admin/extra-hours?date='+date),e)).json()).enabled,[]);
});

test('17h accepts exactly 60 minutes but blocks longer combinations; manual bookings also respect 18h',async()=>{
for(const ids of [['manicure-spa'],['pedicure-spa'],['podologia'],['reflexologia']])assert.equal((await clientPost(env(),publicBooking('17:00',{services:ids}))).status,201);
for(const ids of [['combo'],['combo-spa'],['manicure','pedicure'],['manicure-spa','esmaltacao']]){const e=env();assert.equal((await clientPost(e,publicBooking('17:00',{services:ids}))).status,400);assert.equal((await clientPost(e,publicBooking('16:00',{services:ids}))).status,201);}
const e=env(),post=(start,end)=>worker.fetch(req('/api/admin/entries','POST',{date,start,end,kind:'appointment',note:'',client:'Manual',total:6000}),e);
assert.equal((await post(1020,1081)).status,400);assert.equal((await post(1080,1140)).status,400);assert.equal((await post(1020,1080)).status,201);
});

test('new deposit confirmation is recorded once; remaining payments and refunds preserve cash history',async()=>{
const e=env(),b=publicBooking();assert.equal((await clientPost(e,b)).status,201);
let r=await (await report(e)).json();assert.equal(r.summary.net,0);
for(let i=0;i<2;i++)assert.equal((await worker.fetch(req('/api/admin/entries/'+b.requestId,'PATCH',{action:'confirm'}),e)).status,200);
r=await (await report(e)).json();assert.equal(r.summary.net,3000);assert.equal(r.summary.deposits,3000);assert.equal(r.payments.length,1);
const byAppointment=await (await report(e,date)).json();assert.equal(byAppointment.summary.outstanding,3000);assert.equal(byAppointment.summary.net,0);
const payment={requestId:crypto.randomUUID(),entryId:b.requestId,amount:3000,kind:'balance',paidOn:localDay()};for(let i=0;i<2;i++)assert.equal((await worker.fetch(req('/api/admin/payments','POST',payment),e)).status,i===0?201:200);
assert.equal((await worker.fetch(req('/api/admin/payments','POST',{...payment,requestId:crypto.randomUUID(),amount:1}),e)).status,409);
r=await (await report(e)).json();assert.equal(r.summary.net,6000);assert.equal(r.summary.balanceReceipts,3000);assert.equal(r.payments.length,2);assert.equal((await (await report(e,date)).json()).summary.outstanding,0);
await worker.fetch(req('/api/admin/entries/'+b.requestId,'PATCH',{action:'remove'}),e);r=await (await report(e)).json();assert.equal(r.summary.net,6000);
assert.equal((await worker.fetch(req('/api/admin/payments','POST',{requestId:crypto.randomUUID(),entryId:b.requestId,amount:6001,kind:'refund',paidOn:localDay()}),e)).status,409);
assert.equal((await worker.fetch(req('/api/admin/payments','POST',{requestId:crypto.randomUUID(),entryId:b.requestId,amount:6000,kind:'refund',paidOn:localDay()}),e)).status,201);
r=await (await report(e)).json();assert.equal(r.summary.net,0);assert.equal(r.summary.receipts,6000);assert.equal(r.summary.refunds,6000);assert.equal(r.payments.length,3);
});

test('manual and historical confirmations are not assumed paid; total edits cannot undercut received money',async()=>{
const e=env();const result=await worker.fetch(req('/api/admin/entries','POST',{date,start:540,end:600,kind:'appointment',note:'',client:'Cliente antiga',total:8000}),e);const {id}=await result.json();assert.equal(result.status,201);
assert.equal((await (await report(e)).json()).summary.net,0);assert.equal((await (await report(e,date)).json()).summary.outstanding,8000);
await worker.fetch(req('/api/admin/entries/'+id,'PATCH',{action:'confirm'}),e);assert.equal((await (await report(e)).json()).summary.net,0);
const pay={requestId:crypto.randomUUID(),entryId:id,amount:4000,kind:'deposit',paidOn:localDay()};assert.equal((await worker.fetch(req('/api/admin/payments','POST',pay),e)).status,201);
assert.equal((await worker.fetch(req('/api/admin/entries/'+id,'PATCH',{action:'set_total',total:3000}),e)).status,409);
assert.equal((await worker.fetch(req('/api/admin/entries/'+id,'PATCH',{action:'set_total',total:10000}),e)).status,200);assert.equal((await (await report(e,date)).json()).summary.outstanding,6000);
assert.equal((await worker.fetch(req('/api/admin/payments','POST',{...pay,requestId:crypto.randomUUID(),paidOn:'2099-01-01'}),e)).status,400);
});

test('extra-hour and revenue APIs remain private, same-origin writes enforced, dates and amounts validated',async()=>{
const e=env();for(const path of ['/api/admin/revenue?from=2027-01-01&to=2027-01-31','/api/admin/extra-hours?date='+date])for(const who of ['', 'client@example.test'])assert.equal((await worker.fetch(req(path,'GET',null,who),e)).status,403);
assert.equal((await worker.fetch(req('/api/admin/extra-hours','PUT',{date,start:1080,enabled:true},'owner@example.test','https://evil.test'),e)).status,403);
assert.equal((await worker.fetch(req('/api/admin/payments','POST',{},''),e)).status,403);
assert.equal((await report(e,'bad')).status,400);assert.equal((await report(e,'2027-01-01','2029-01-01')).status,400);
assert.equal((await unlock(e,1050)).status,400);
for(const amount of [-1,0,0.1,Infinity])assert.equal((await worker.fetch(req('/api/admin/payments','POST',{requestId:crypto.randomUUID(),entryId:'unknown',amount,kind:'balance',paidOn:localDay()}),e)).status,400);
});

test('hours migration preserves fractional historical bookings, names, prices, phone and customer blocks',()=>{
const sql=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')&&!f.startsWith('0005')).sort())sql.exec(fs.readFileSync('drizzle/'+f,'utf8').replaceAll('--> statement-breakpoint',''));
sql.exec("INSERT INTO schedule_entries (id,date,start,end,kind,client,client_phone,created_at,total,status) VALUES ('historical','2027-01-14',560,620,'appointment','Maria','5511987654321','2026-11-01',6000,'confirmed'); INSERT INTO customer_blocks (phone,blocked,updated_at) VALUES ('5511987654321',1,'2026-11-01');");
sql.exec(fs.readFileSync('drizzle/0005_hours_and_revenue.sql','utf8').replaceAll('--> statement-breakpoint',''));
const row=sql.prepare("SELECT * FROM schedule_entries WHERE id='historical'").get();assert.equal(row.start,560);assert.equal(row.total,6000);assert.equal(row.client_phone,'5511987654321');assert.equal(sql.prepare('SELECT blocked FROM customer_blocks').get().blocked,1);assert.equal(sql.prepare('SELECT count(*) n FROM payments').get().n,0);
});

test('expired requests generate no revenue; legacy appointments past 18h cannot be restored or confirmed',async()=>{
const e=env(),b=publicBooking('17:00');assert.equal((await clientPost(e,b)).status,201);await e.DB.prepare('UPDATE schedule_entries SET created_at=? WHERE id=?').bind(new Date(Date.now()-14400000).toISOString(),b.requestId).run();assert.equal((await worker.fetch(req('/api/admin/entries/'+b.requestId,'PATCH',{action:'confirm'}),e)).status,409);assert.equal((await (await report(e)).json()).summary.net,0);
await e.DB.prepare("INSERT INTO schedule_entries (id,date,start,end,kind,client,created_at,status,active,total) VALUES ('legacy-late',?,1020,1140,'appointment','Histórico',?,'pending',0,10000)").bind(date,new Date().toISOString()).run();
for(const action of ['restore','confirm'])assert.equal((await worker.fetch(req('/api/admin/entries/legacy-late','PATCH',{action}),e)).status,409);
assert.equal((await e.DB.prepare("SELECT count(*) n FROM schedule_entries WHERE id='legacy-late'").first()).n,1);
});

test('editing an appointment moves availability and preserves its recorded payment', async()=>{
  const e=env();
  const booking={date,start:540,end:600,kind:'appointment',note:'',client:'Maria',total:9000};
  const {id}=await (await worker.fetch(req('/api/admin/entries','POST',booking),e)).json();
  const pay={requestId:crypto.randomUUID(),entryId:id,amount:4500,kind:'deposit',paidOn:'2026-01-01'};
  assert.equal((await worker.fetch(req('/api/admin/payments','POST',pay),e)).status,201);
  const edit={action:'edit',date,start:600,end:660,client:'Maria Silva',phone:'',note:'Remarcado'};
  assert.equal((await worker.fetch(req('/api/admin/entries/'+id,'PATCH',edit),e)).status,200);
  const {entries:[row]}=await (await worker.fetch(req('/api/admin/entries'),e)).json();
  assert.deepEqual([row.id,row.start,row.client,row.paid,row.total],[id,600,'Maria Silva',4500,9000]);
  const {days:[day]}=await (await worker.fetch(req('/api/availability?service=manicure&date='+date),e)).json();
  assert.ok(day.slots.includes('09:00'));
  assert.ok(!day.slots.includes('10:00'));
  await worker.fetch(req('/api/admin/entries','POST',booking),e);
  assert.equal((await worker.fetch(req('/api/admin/entries/'+id,'PATCH',{...edit,start:540,end:600}),e)).status,409);
});

test('biweekly appointments reserve each occurrence atomically and upcoming slots can be released', async()=>{
  const e=env();
  const post=data=>worker.fetch(req('/api/admin/entries','POST',data),e);
  const series={date,start:600,end:660,kind:'appointment',note:'',client:'Maria',biweekly:true};
  const second='2027-01-28';
  const block=await post({date:second,start:600,end:660,kind:'block',note:'',client:''});
  const {id:blockId}=await block.json();
  assert.equal((await post(series)).status,409);
  const entries=async()=>(await (await worker.fetch(req('/api/admin/entries'),e)).json()).entries;
  assert.equal((await entries()).length,1);
  await worker.fetch(req('/api/admin/entries/'+blockId,'PATCH',{action:'remove'}),e);
  const response=await post(series);
  assert.equal(response.status,201);
  const {id,count}=await response.json();
  assert.equal(count,26);
  const dates=(await entries()).filter(row=>row.active).map(row=>row.date).reverse();
  assert.equal(dates.length,26);
  assert.deepEqual(dates.slice(0,3),[date,second,'2027-02-11']);
  const availability=async()=>(await (await worker.fetch(req('/api/availability?service=manicure&date='+second),e)).json()).days[0].slots;
  assert.ok(!(await availability()).includes('10:00'));
  assert.equal((await worker.fetch(req('/api/admin/entries/'+id,'PATCH',{action:'stop_weekly'}),e)).status,200);
  assert.ok((await availability()).includes('10:00'));
});

test('espa-o-da-juh10 production origin saves a booking, while malformed requests and admin access stay protected',async()=>{
const e=env(),origin='https://espa-o-da-juh10.vercel.app',booking={requestId:crypto.randomUUID(),name:'Teste domínio Juh10',phone:'11987654321',date,time:'09:00',services:['manicure']};
const first=await worker.fetch(req('/api/bookings','POST',booking,'',origin),e);assert.equal(first.status,201);const saved=await first.json();assert.equal(saved.status,'pending');
const records=await (await worker.fetch(req('/api/admin/entries'),e)).json();assert.equal(records.entries.find(r=>r.id===saved.id).client,'Teste domínio Juh10');
assert.equal((await worker.fetch(req('/api/bookings','POST',booking,'',origin),e)).status,200);
assert.equal((await worker.fetch(req('/api/bookings','POST',{},'',origin),e)).status,400);
assert.equal((await worker.fetch(new Request('https://agenda.test/api/bookings',{method:'POST',headers:{Origin:origin,'Content-Type':'text/plain'},body:JSON.stringify(booking)}),e)).status,403);
for(const fake of ['https://espa-o-da-juh10.vercel.app.evil.test','http://espa-o-da-juh10.vercel.app','https://other-project.vercel.app'])assert.equal((await worker.fetch(req('/api/bookings','POST',booking,'',fake),e)).status,403);
assert.equal((await worker.fetch(req('/api/admin/entries','GET',null,''),e)).status,403);
assert.equal((await worker.fetch(req('/api/admin/entries','POST',{},'owner@example.test',origin),e)).status,403);
});

// All outbound WhatsApp calls in these tests are mocked; no real messages are sent.
const {runReminders,reminderConfiguration,appointmentInstant}=await import('../worker/reminders.js');
const remNow=Date.parse('2027-01-13T12:00:00Z');
function enableReminders(e){Object.assign(e,{REMINDERS_ENABLED:'true',WHATSAPP_ACCESS_TOKEN:'test-only-not-a-real-token',WHATSAPP_PHONE_NUMBER_ID:'123456789',WHATSAPP_TEMPLATE_NAME:'lembrete_juh',WHATSAPP_API_VERSION:'v23.0',REMINDER_JOB_SECRET:'test-only-'.repeat(5)});return e;}
async function addReminder(e,id,changes={}){const row={date,start:540,phone:'5511987654321',status:'confirmed',active:1,consent:1,...changes};await e.DB.prepare("INSERT INTO schedule_entries(id,date,start,end,kind,client,client_phone,services,created_at,status,active,reminder_opt_in) VALUES(?,?,?,?,'appointment','Ana',?,?,'2026-12-01',?,?,?)").bind(id,row.date,row.start,row.start+50,row.phone,JSON.stringify([{name:'Manicure Premium'}]),row.status,row.active,row.consent).run();}
const fakeAccepted=()=>Response.json({messages:[{id:'test-message-id'}]});
test('reminders are opt-in, disabled by default and never expose server secrets',async()=>{
 const e=env();assert.equal(reminderConfiguration(e).enabled,false);let calls=0;
 await addReminder(e,'disabled');assert.equal((await runReminders(e,{now:remNow,send:async()=>{calls++;return fakeAccepted();}})).enabled,false);assert.equal(calls,0);
 const b={requestId:crypto.randomUUID(),name:'Teste opt-in',phone:'11987654321',date,time:'11:00',services:['manicure'],reminderOptIn:true};
 assert.equal((await worker.fetch(req('/api/bookings','POST',b,''),e)).status,201);
 assert.equal((await e.DB.prepare('SELECT reminder_opt_in FROM schedule_entries WHERE id=?').bind(b.requestId).first()).reminder_opt_in,1);
 assert.equal((await worker.fetch(req('/api/admin/reminders','GET',null,''),e)).status,403);
 enableReminders(e);const state=await (await worker.fetch(req('/api/admin/reminders'),e)).json();assert.equal(state.configuration.enabled,true);assert.ok(!JSON.stringify(state).includes(e.WHATSAPP_ACCESS_TOKEN));assert.ok(!JSON.stringify(state).includes(e.REMINDER_JOB_SECRET));
});
test('only confirmed, authorized, active and unblocked bookings receive reminders in the Sao Paulo 24-hour window',async()=>{
 const e=enableReminders(env());
 for(const [id,changes] of [['due',{}],['pending',{status:'pending'}],['cancelled',{active:0}],['no-consent',{consent:0}],['blocked',{phone:'5511987654322'}],['later',{start:600}],['missing-phone',{phone:''}]])await addReminder(e,id,changes);
 await e.DB.prepare("INSERT INTO customer_blocks(phone,blocked,updated_at) VALUES('5511987654322',1,'2026-12-01')").run();
 let calls=[];const send=async(url,options)=>{calls.push({url,options});return fakeAccepted();};
 assert.equal(appointmentInstant({date,start:540}),Date.parse('2027-01-14T12:00:00Z'));
 assert.equal((await runReminders(e,{now:remNow-1,send})).accepted,0);
 assert.equal((await runReminders(e,{now:remNow,send})).accepted,1);assert.equal(calls.length,1);
 const payload=JSON.parse(calls[0].options.body);assert.equal(payload.type,'template');assert.equal(payload.to,'5511987654321');assert.deepEqual(payload.template.components[0].parameters.map(p=>p.text),['Ana','14/01/2027','09:00','Manicure Premium']);assert.ok(calls[0].url.startsWith('https://graph.facebook.com/'));
 assert.equal((await runReminders(e,{now:remNow+300000,send})).accepted,0);
});
test('concurrent reminder checks claim once; cancelled or moved bookings use current data',async()=>{
 const e=enableReminders(env());await addReminder(e,'race');let calls=0;const send=async()=>{calls++;return fakeAccepted();};
 await Promise.all([runReminders(e,{now:remNow,send}),runReminders(e,{now:remNow,send})]);assert.equal(calls,1);
 await e.DB.prepare("UPDATE schedule_entries SET date='2027-01-15' WHERE id='race'").run();
 await runReminders(e,{now:remNow+86400000,send});assert.equal(calls,2);
 const cancelled=enableReminders(env());await addReminder(cancelled,'cancel',{});await cancelled.DB.prepare("UPDATE schedule_entries SET active=0 WHERE id='cancel'").run();await runReminders(cancelled,{now:remNow,send});assert.equal(calls,2);
});
test('failed, timed out and uncertain sends are visible and never blindly repeated; stale reminders are not sent',async()=>{
 for(const [status,send] of [['failed',async()=>Response.json({error:{code:132000}},{status:400})],['unknown',async()=>{throw new Error('timeout');}],['unknown',async()=>new Response('unexpected')]]){
 const e=enableReminders(env());await addReminder(e,'attempt');let calls=0;
 const wrapped=async(...args)=>{calls++;return send(...args);};
 await runReminders(e,{now:remNow,send:wrapped});await runReminders(e,{now:remNow+60000,send:wrapped});assert.equal(calls,1);assert.equal((await e.DB.prepare('SELECT status FROM reminder_deliveries').first()).status,status);
 }
 const stale=enableReminders(env());await addReminder(stale,'stale');assert.equal((await runReminders(stale,{now:remNow+600000,send:fakeAccepted})).accepted,0);
});
test('manual and repeating appointments can collect consent; changing a phone clears unconfirmed consent',async()=>{
 const e=env(),b={date,start:540,end:590,kind:'appointment',note:'Serviço',client:'Cliente fixa',phone:'11987654321',total:6000,reminderOptIn:true,biweekly:true};
 const response=await worker.fetch(req('/api/admin/entries','POST',b),e);assert.equal(response.status,201);const data=await response.json();
 const all=(await e.DB.prepare('SELECT * FROM schedule_entries').all()).results;assert.equal(all.length,26);assert.ok(all.every(r=>r.reminder_opt_in===1));
 assert.equal((await worker.fetch(req('/api/admin/entries/'+data.id,'PATCH',{action:'edit',client:b.client,phone:'11987654322',date,start:540,end:590,note:b.note}),e)).status,200);
 assert.equal((await e.DB.prepare('SELECT reminder_opt_in FROM schedule_entries WHERE id=?').bind(data.id).first()).reminder_opt_in,0);
 assert.equal((await worker.fetch(req('/api/admin/entries','POST',{...b,date:'2027-01-15',biweekly:false,phone:''}),e)).status,400);
});
test('reminder runner requires a server secret and POST; browser origins and admin identity are insufficient',async()=>{
 const e=enableReminders(env());
 assert.equal((await worker.fetch(req('/api/jobs/reminders','POST',{}),e)).status,403);
 assert.equal((await worker.fetch(req('/api/jobs/reminders'),e)).status,405);
 const request=new Request('https://agenda.test/api/jobs/reminders',{method:'POST',headers:{Authorization:'Bearer '+e.REMINDER_JOB_SECRET}});
 e.REMINDERS_ENABLED='false';const response=await worker.fetch(request,e);assert.equal(response.status,200);assert.equal((await response.json()).enabled,false);
});

test('all catalog singles and pairs use the displayed prices in saved totals, deposits and reminder messages',async()=>{
 const {services}=await import('../public/catalog.js');const {manualReminder}=await import('../public/admin-whatsapp.js');
 const expected={manicure:40,'manicure-spa':60,pedicure:40,'pedicure-spa':80,combo:80,'combo-spa':100,esmaltacao:25,podologia:120,calosidade:59.9,'verruga-plantar':220,'fissuras-calcanhar':180,'tinea-pedis':230,laser:500,correcao:35,peeling:350,reflexologia:85};
 assert.equal(services.length,Object.keys(expected).length);for(const s of services)assert.equal(s.price,expected[s.id],s.id);
 const groups=services.map(s=>[s]);for(let i=0;i<services.length;i++)for(let j=i+1;j<services.length;j++)groups.push([services[i],services[j]]);
 for(const group of groups){
  const e=env(),ids=group.map(s=>s.id),id=crypto.randomUUID(),total=group.reduce((sum,s)=>sum+expected[s.id]*100,0);
  const r=await worker.fetch(req('/api/bookings','POST',{requestId:id,name:'Teste preço',phone:'11987654321',date,time:'09:00',services:ids,total:1},''),e);assert.equal(r.status,201,ids.join(','));
  assert.equal((await worker.fetch(req('/api/admin/entries/'+id,'PATCH',{action:'confirm'}),e)).status,200);
  const row=(await (await worker.fetch(req('/api/admin/entries'),e)).json()).entries[0];assert.equal(row.total,total,ids.join(','));assert.equal(row.paid,Math.ceil(total/2));assert.equal(JSON.parse(row.services).reduce((n,s)=>n+s.price*100,0),total);
  const reminder=manualReminder(row,new Date('2026-12-01T12:00:00Z'));assert.ok(reminder.message.includes((total/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}).replace(/\u00a0/g,' ')));assert.equal(new URL(reminder.url).searchParams.get('text'),reminder.message);
 }
 assert.equal(expected.manicure+expected.pedicure,expected.combo);
});

test('price correction fixes future obsolete pedicures and keeps actual payments, custom totals, historical prices and deadlines',()=>{
 const db=new DatabaseSync(':memory:');for(const f of fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')&&!f.startsWith('0007')).sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8').replaceAll('--> statement-breakpoint',''));
 const future='2099-01-01',created='2026-12-02T12:00:00Z',items=JSON.stringify([{id:'manicure',name:'Manicure tradicional',price:40,minutes:50},{id:'pedicure',name:'Pedicure tradicional',price:50,minutes:50}]);
 const add=(id,date,total=9000,active=1,services=items)=>db.prepare("INSERT INTO schedule_entries(id,date,start,end,kind,client,created_at,status,services,total,active) VALUES(?,?,600,700,'appointment','Cliente',?,'confirmed',?,?,?)").run(id,date,created,services,total,active);
 add('affected',future);add('custom',future,7500);add('historical','2020-01-01');add('cancelled',future,9000,0);add('already-correct',future,8000,1,items.replace('"price":50','"price":40'));
 db.prepare("INSERT INTO payments(id,entry_id,amount,kind,paid_on,created_at) VALUES('actual','affected',4500,'deposit','2026-12-02',?)").run(created);
 db.exec(fs.readFileSync('drizzle/0007_correct_traditional_pedicure.sql','utf8').replaceAll('--> statement-breakpoint',''));
 const corrected=db.prepare("SELECT * FROM schedule_entries WHERE id='affected'").get();assert.equal(corrected.total,8000);assert.equal(JSON.parse(corrected.services)[1].price,40);assert.equal(corrected.created_at,created);
 assert.equal(db.prepare("SELECT amount FROM payments WHERE id='actual'").get().amount,4500);assert.equal(db.prepare('SELECT COUNT(*) n FROM booking_price_corrections').get().n,1);
 for(const [id,total] of [['custom',7500],['historical',9000],['cancelled',9000],['already-correct',8000]])assert.equal(db.prepare('SELECT total FROM schedule_entries WHERE id=?').get(id).total,total);
});

test('new podology services use initial prices, correct duration limits and exact cent deposits',async()=>{
 const {services}=await import('../public/catalog.js');
 const items=[['calosidade',59.9,60],['verruga-plantar',220,60],['fissuras-calcanhar',180,90],['tinea-pedis',230,100]];
 for(const [id,price,minutes] of items){const service=services.find(s=>s.id===id);assert.equal(service.price,price);assert.equal(service.priceFrom,true);assert.equal(service.minutes,minutes);
 const e=env(),requestId=crypto.randomUUID();const r=await worker.fetch(req('/api/bookings','POST',{requestId,name:'Teste podologia',phone:'11987654321',date,time:'09:00',services:[id]},''),e);assert.equal(r.status,201);
 await worker.fetch(req('/api/admin/entries/'+requestId,'PATCH',{action:'confirm'}),e);const row=(await (await worker.fetch(req('/api/admin/entries'),e)).json()).entries[0];assert.equal(row.total,Math.round(price*100));assert.equal(row.paid,Math.ceil(row.total/2));assert.equal(row.end-row.start,minutes);assert.equal(JSON.parse(row.services)[0].priceFrom,true);
 const late=await (await worker.fetch(req('/api/availability?service='+id+'&date='+date,'GET',null,''),e)).json();assert.equal(late.days[0].slots.includes('17:00'),minutes<=60);
 }
 assert.deepEqual(services.filter(s=>items.slice(1).some(([id])=>id===s.id)).map(s=>s.id),['verruga-plantar','fissuras-calcanhar','tinea-pedis']);
});

test('four-hour notice uses Sao Paulo time with exact boundaries, seconds and date rollover',async()=>{
 const {hasMinimumNotice,localNow}=await import('../worker/index.js');
 const before={date,minute:480};assert.equal(hasMinimumNotice(date,720,before),true);assert.equal(hasMinimumNotice(date,660,before),false);
 assert.equal(hasMinimumNotice(date,720,{date,minute:480,epochMs:Date.parse(date+'T08:00:00.001-03:00')}),false);
 assert.equal(hasMinimumNotice(date,960,{date,minute:720}),true);assert.equal(hasMinimumNotice(date,960,{date,minute:721}),false);
 assert.equal(hasMinimumNotice('2027-01-15',60,{date,minute:1320}),false);assert.equal(hasMinimumNotice('2027-01-15',120,{date,minute:1320}),true);
 assert.deepEqual(slots(date,50,[],{date,minute:480}),['12:00','13:00','14:00','15:00','16:00','17:00']);
 assert.deepEqual(slots(date,50,[],{date,minute:721}),['17:00']);assert.deepEqual(slots(date,50,[],{date,minute:781}),[]);
 assert.ok(Number.isFinite(localNow().epochMs));
});
test('public API enforces four hours even on stale pages, keeps existing retries and allows manual admin scheduling',async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date(date+'T08:00:00-03:00')});
 const e=env(),booking={requestId:crypto.randomUUID(),name:'Teste antecedência',phone:'11987654321',date,time:'12:00',services:['manicure']};
 const available=await (await worker.fetch(req('/api/availability?service=manicure&date='+date,'GET',null,''),e)).json();assert.ok(!available.days[0].slots.includes('11:00'));assert.ok(available.days[0].slots.includes('12:00'));
 assert.equal((await worker.fetch(req('/api/bookings','POST',{...booking,requestId:crypto.randomUUID(),time:'11:00'},''),e)).status,409);
 assert.equal((await worker.fetch(req('/api/bookings','POST',booking,''),e)).status,201);
 t.mock.timers.tick(1);
 assert.equal((await worker.fetch(req('/api/bookings','POST',booking,''),e)).status,200);
 const other=env();const late=await worker.fetch(req('/api/bookings','POST',{...booking,requestId:crypto.randomUUID()},''),other);assert.equal(late.status,409);assert.equal((await late.json()).code,'MINIMUM_NOTICE');
 assert.equal((await other.DB.prepare('SELECT COUNT(*) n FROM schedule_entries').first()).n,0);
 assert.equal((await worker.fetch(req('/api/admin/entries','POST',{date,start:600,end:650,kind:'appointment',client:'Manual da Ju',note:'',phone:'11987654321',total:4000}),other)).status,201);
});

test('monthly customer spending counts actual payment dates once, deducts refunds and separates identical names by phone',async()=>{
 const e=env();const phone='5511987654321',other='5511987654322';
 const add=async(id,date,total,status='confirmed',active=1,customerPhone=phone,name='Ana')=>e.DB.prepare("INSERT INTO schedule_entries(id,date,start,end,kind,client,client_phone,created_at,status,active,total,services) VALUES(?,?,600,650,'appointment',?,?,'2026-12-04',?,?,?,?)").bind(id,date,name,customerPhone,status,active,total,JSON.stringify([{name:'Manicure',price:40}])).run();
 const payment=async(id,entry,amount,day,kind='balance')=>e.DB.prepare("INSERT INTO payments(id,entry_id,amount,kind,paid_on,created_at) VALUES(?,?,?,?,?,'2027-01-01T12:00:00Z')").bind(id,entry,amount,kind,day).run();
 await add('one','2027-01-15',8000);await payment('old-deposit','one',4000,'2026-12-31','deposit');await payment('balance','one',4000,'2027-01-15');
 await add('two','2027-01-22',10000,'confirmed',1,phone,'Ana Silva');await payment('deposit-two','two',5000,'2027-01-01','deposit');await payment('refund-two','two',-2000,'2027-01-23','refund');
 await add('next-month','2027-02-01',6000);await payment('next-deposit','next-month',3000,'2027-01-25','deposit');
 await add('cancelled','2027-01-25',8000,'confirmed',0);await payment('cancel-deposit','cancelled',4000,'2027-01-01','deposit');await payment('cancel-refund','cancelled',-4000,'2027-01-26','refund');
 await add('pending','2027-01-28',9000,'pending');await add('other-person','2027-01-15',3000,'confirmed',1,other);await payment('other-pay','other-person',3000,'2027-01-15');
 await add('old','2026-12-20',2000);await payment('old-pay','old',2000,'2026-12-20');await payment('old-refund','old',-1000,'2027-01-31','refund');
 const r=await worker.fetch(req('/api/admin/customers?month=2027-01'),e);assert.equal(r.status,200);const data=await r.json();assert.equal(data.from,'2027-01-01');assert.equal(data.to,'2027-01-31');assert.equal(data.customers.length,2);
 const customer=data.customers.find(c=>c.phone===phone),second=data.customers.find(c=>c.phone===other);
 assert.deepEqual(customer.summary,{receipts:16000,refunds:7000,net:9000,confirmedTotal:18000,outstanding:7000,confirmedCount:2});assert.equal(customer.monthBookings.length,4);assert.ok(customer.bookings.some(b=>b.name==='Ana Silva'));assert.equal(customer.payments.length,7);assert.equal(second.summary.net,3000);
 assert.equal((await worker.fetch(req('/api/admin/customers?month=2027-01','GET',null,''),e)).status,403);
 assert.equal((await worker.fetch(req('/api/admin/customers?month=2027-01','GET',null,'other@example.test'),e)).status,403);
 for(const invalid of ['2027-13','2027-00','2027-1','2027-01%27','bad'])assert.equal((await worker.fetch(req('/api/admin/customers?month='+invalid),e)).status,400);
 const leap=await (await worker.fetch(req('/api/admin/customers?month=2028-02'),e)).json();assert.equal(leap.to,'2028-02-29');assert.ok(leap.customers.every(c=>c.summary.net===0&&c.monthBookings.length===0));
 const pub=await (await worker.fetch(req('/api/availability?service=manicure&date=2027-01-15','GET',null,''),e)).json();assert.ok(!JSON.stringify(pub).includes('Ana'));assert.ok(!JSON.stringify(pub).includes('receipts'));
});

test('a month with only a refund has a negative net and missing payments are never invented',async()=>{
 const e=env();await e.DB.prepare("INSERT INTO schedule_entries(id,date,start,end,kind,client,client_phone,created_at,status,total) VALUES('refund-only','2027-01-14',600,650,'appointment','Cliente','5511987654321','2026-12-01','confirmed',8000)").run();
 let customer=(await (await worker.fetch(req('/api/admin/customers?month=2027-01'),e)).json()).customers[0];assert.equal(customer.summary.net,0);assert.equal(customer.summary.outstanding,8000);
 await e.DB.prepare("INSERT INTO payments(id,entry_id,amount,kind,paid_on,created_at) VALUES('refund-only-payment','refund-only',-2000,'refund','2027-02-01','2027-02-01')").run();
 customer=(await (await worker.fetch(req('/api/admin/customers?month=2027-02'),e)).json()).customers[0];assert.equal(customer.summary.net,-2000);assert.equal(customer.summary.refunds,2000);assert.equal(customer.summary.outstanding,0);
});

const queryMyBooking=(token)=>new Request('https://agenda.test/api/my-booking',{method:'POST',headers:token?{Authorization:'Bearer '+token}:{}});
test('private booking access reveals only the matching reservation and never accepts a name, phone or booking id',async()=>{
 const e=env(),first={requestId:crypto.randomUUID(),name:'Ana',phone:'11987654321',date,time:'09:00',services:['manicure'],accessToken:'a'.repeat(64)};
 const second={...first,requestId:crypto.randomUUID(),name:'Bia',phone:'11987654322',time:'11:00',accessToken:'b'.repeat(64)};
 const saved=await (await worker.fetch(req('/api/bookings','POST',first,''),e)).json();assert.equal(saved.accessToken,first.accessToken);
 assert.equal((await worker.fetch(req('/api/bookings','POST',second,''),e)).status,201);
 const data=await (await worker.fetch(queryMyBooking(first.accessToken),e)).json();assert.equal(data.booking.client,'Ana');assert.equal(data.booking.date,date);assert.equal(data.booking.status,'pending');assert.equal(data.booking.services[0].name,'Manicure tradicional');assert.equal(data.booking.total,4000);
 for(const privateField of ['client_phone','note','created_at','reminder_opt_in'])assert.ok(!Object.hasOwn(data.booking,privateField));assert.ok(!JSON.stringify(data).includes('Bia'));
 const stored=(await e.DB.prepare('SELECT token_hash FROM booking_access').all()).results;assert.equal(stored.length,2);assert.ok(stored.every(r=>r.token_hash!==first.accessToken&&r.token_hash!==second.accessToken));
 for(const invalid of ['',first.requestId,first.phone,'Ana','c'.repeat(64),first.accessToken+'x'])assert.equal((await worker.fetch(queryMyBooking(invalid),e)).status,403);
 assert.equal((await worker.fetch(req('/api/my-booking?token='+first.accessToken,'GET',null,''),e)).status,403);
 const legitimate=await (await worker.fetch(req('/api/bookings','POST',first,''),e)).json();assert.equal(legitimate.accessToken,first.accessToken);
 const knownIdentity=await (await worker.fetch(req('/api/bookings','POST',{...first,accessToken:'d'.repeat(64)},''),e)).json();assert.ok(!knownIdentity.accessToken);assert.equal((await worker.fetch(queryMyBooking('d'.repeat(64)),e)).status,403);
 assert.equal((await worker.fetch(req('/api/admin/entries','GET',null,''),e)).status,403);
});
test('customer consultation tracks confirmation, actual payments, edits and cancellation without granting write access',async()=>{
 const e=env(),booking={requestId:crypto.randomUUID(),name:'Ana',phone:'11987654321',date,time:'09:00',services:['manicure']};
 const saved=await (await worker.fetch(req('/api/bookings','POST',booking,''),e)).json();assert.match(saved.accessToken,/^[a-f0-9]{64}$/);
 await worker.fetch(req('/api/admin/entries/'+booking.requestId,'PATCH',{action:'confirm'}),e);
 let data=await (await worker.fetch(queryMyBooking(saved.accessToken),e)).json();assert.equal(data.booking.status,'confirmed');assert.equal(data.booking.paid,2000);
 assert.equal((await worker.fetch(req('/api/admin/entries/'+booking.requestId,'PATCH',{action:'edit',client:'Ana',phone:booking.phone,date,start:600,end:650,note:'Segredo interno'}),e)).status,200);
 data=await (await worker.fetch(queryMyBooking(saved.accessToken),e)).json();assert.equal(data.booking.start,600);assert.ok(!JSON.stringify(data).includes('Segredo interno'));
 await worker.fetch(req('/api/admin/entries/'+booking.requestId,'PATCH',{action:'remove'}),e);assert.equal((await (await worker.fetch(queryMyBooking(saved.accessToken),e)).json()).booking.status,'cancelled');
 const write=req('/api/admin/entries/'+booking.requestId,'PATCH',{action:'restore'},'');write.headers.set('Authorization','Bearer '+saved.accessToken);assert.equal((await worker.fetch(write,e)).status,403);
});
test('admin can issue private links for old manual reservations; public users cannot issue them',async()=>{
 const e=env(),entry=await (await worker.fetch(req('/api/admin/entries','POST',{date,start:600,end:650,kind:'appointment',client:'Manual',note:'Privado',total:6000}),e)).json();
 assert.equal((await worker.fetch(req('/api/admin/booking-access','POST',{entryId:entry.id},''),e)).status,403);
 assert.equal((await worker.fetch(req('/api/admin/booking-access','POST',{entryId:entry.id},'owner@example.test','https://evil.test'),e)).status,403);
 const result=await (await worker.fetch(req('/api/admin/booking-access','POST',{entryId:entry.id}),e)).json();const token=new URL(result.url).hash.slice(1);assert.match(token,/^[a-f0-9]{64}$/);assert.ok(result.url.includes('/meus-agendamentos.html#'));
 const own=await (await worker.fetch(queryMyBooking(token),e)).json();assert.equal(own.booking.client,'Manual');assert.equal(own.booking.status,'confirmed');assert.equal(own.booking.paid,0);assert.ok(!JSON.stringify(own).includes('Privado'));
});
test('failed bookings produce no private access and pending expiry remains visible without extending the deadline',async()=>{
 const e=env(),booking={requestId:crypto.randomUUID(),name:'Ana',phone:'11987654321',date,time:'09:00',services:['manicure']};const saved=await (await worker.fetch(req('/api/bookings','POST',booking,''),e)).json();
 const conflict=await worker.fetch(req('/api/bookings','POST',{...booking,requestId:crypto.randomUUID(),accessToken:'e'.repeat(64)},''),e);assert.equal(conflict.status,409);assert.equal((await worker.fetch(queryMyBooking('e'.repeat(64)),e)).status,403);
 const deadline=saved.paymentDeadline;await e.DB.prepare('UPDATE schedule_entries SET created_at=? WHERE id=?').bind(new Date(Date.now()-7200001).toISOString(),booking.requestId).run();
 const expired=await (await worker.fetch(queryMyBooking(saved.accessToken),e)).json();assert.equal(expired.booking.status,'expired');assert.ok(Date.parse(expired.booking.paymentDeadline)<Date.now());
 const available=await (await worker.fetch(req('/api/availability?service=manicure&date='+date,'GET',null,''),e)).json();assert.ok(available.days[0].slots.includes('09:00'));
});

test('changing the booking owner revokes old private links and requires a fresh admin-issued link',async()=>{
 const e=env(),booking={requestId:crypto.randomUUID(),name:'Ana',phone:'11987654321',date,time:'09:00',services:['manicure']};const saved=await (await worker.fetch(req('/api/bookings','POST',booking,''),e)).json();
 const edit=await worker.fetch(req('/api/admin/entries/'+booking.requestId,'PATCH',{action:'edit',client:'Outra cliente',phone:'11987654322',date,start:540,end:590,note:''}),e);assert.equal(edit.status,200);assert.equal((await worker.fetch(queryMyBooking(saved.accessToken),e)).status,403);
 const link=await (await worker.fetch(req('/api/admin/booking-access','POST',{entryId:booking.requestId}),e)).json();const data=await (await worker.fetch(queryMyBooking(new URL(link.url).hash.slice(1)),e)).json();assert.equal(data.booking.client,'Outra cliente');
});

test('manual time moves preserve duration and Brazilian dates are ISO across day boundaries',async()=>{
 const {movedRangeEnd,saoPauloDate}=await import('../public/time.js');
 assert.equal(movedRangeEnd('09:00','16:00','10:00'),'17:00');assert.equal(movedRangeEnd('09:00','16:00','09:50'),'16:50');assert.equal(movedRangeEnd('16:00','17:00','17:00'),'18:00');assert.equal(movedRangeEnd('09:00','17:00','10:50'),'18:50');assert.equal(movedRangeEnd('16:00','15:00','17:00'),'16:00');assert.equal(movedRangeEnd('','12:00',''),'13:00');
 assert.equal(saoPauloDate(new Date('2026-12-06T02:59:59Z')),'2026-12-05');assert.equal(saoPauloDate(new Date('2026-12-06T03:00:00Z')),'2026-12-06');
});
test('unavailable public days distinguish notice limits from closed dates and excessive duration',async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-05T13:00:00.001-03:00')});
 const e=env();const data=await (await worker.fetch(req('/api/availability?service=manicure&date=2026-12-05&days=2','GET',null,''),e)).json();assert.equal(data.days[0].unavailableReason,'notice');assert.equal(data.days[1].unavailableReason,'closed');
});

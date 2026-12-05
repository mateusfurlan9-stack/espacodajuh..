import {test} from 'node:test';
import assert from 'node:assert/strict';
import {monthCells,daySummary,selectEntries} from '../public/admin-calendar.js';
test('month calendar includes correct weekday positions, adjacent months, year rollover and leap day',()=>{
 const november=monthCells('2026-11');assert.equal(november.length,35);assert.equal(november[0].date,'2026-11-01');assert.equal(november.filter(d=>d.current).length,30);assert.equal(november[34].date,'2026-12-05');
 const feb=monthCells('2028-02');assert.equal(feb.filter(d=>d.current).length,29);assert.ok(feb.some(d=>d.date==='2028-02-29'));assert.equal(new Date(feb[0].date+'T12:00:00Z').getUTCDay(),0);
 assert.ok(monthCells('2027-01').some(d=>d.date==='2026-12-31'));
});
const date='2026-11-26';
const rows=[{id:'pending',date,start:660,kind:'appointment',active:1,status:'pending',total:6000},{id:'confirmed',date,start:540,kind:'appointment',active:1,status:'confirmed',total:8000},{id:'cancelled',date,start:600,kind:'appointment',active:0,status:'confirmed',total:20000},{id:'expired',date,start:720,kind:'appointment',active:0,status:'expired',total:30000},{id:'block',date,start:780,kind:'block',active:1,status:'confirmed',total:0},{id:'other',date:'2026-11-27',start:540,kind:'appointment',active:1,status:'pending',total:12000}];
test('calendar counts active orders and blocks without treating forecasts as received revenue',()=>{
 assert.deepEqual(daySummary(rows,date),{count:2,pending:1,blocks:1,forecast:8000});assert.equal(daySummary(rows,'2026-11-28').count,0);
});
test('daily list is chronological, filters preserve history and global pending orders remain reachable',()=>{
 assert.deepEqual(selectEntries(rows,date,'day','all').map(r=>r.id),['confirmed','cancelled','pending','expired','block']);
 assert.deepEqual(selectEntries(rows,date,'day','confirmed').map(r=>r.id),['confirmed']);assert.deepEqual(selectEntries(rows,date,'day','expired').map(r=>r.id),['expired']);assert.deepEqual(selectEntries(rows,date,'day','cancelled').map(r=>r.id),['cancelled']);
 assert.deepEqual(selectEntries(rows,date,'all','pending').map(r=>r.id),['other','pending']);assert.equal(selectEntries(rows,'2026-11-28','day','all').length,0);
});

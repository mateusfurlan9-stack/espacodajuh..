// Date-only values use UTC so month navigation never shifts with the browser timezone.
export function monthCells(month){
 const [year,m]=month.split('-').map(Number),first=new Date(Date.UTC(year,m-1,1,12));
 const start=new Date(first);start.setUTCDate(1-first.getUTCDay());
 const length=Math.ceil((first.getUTCDay()+new Date(Date.UTC(year,m,0,12)).getUTCDate())/7)*7;
 return Array.from({length},(_,i)=>{const d=new Date(start);d.setUTCDate(start.getUTCDate()+i);return {date:d.toISOString().slice(0,10),day:d.getUTCDate(),current:d.getUTCMonth()===m-1};});
}
export function daySummary(rows,date){
 const active=rows.filter(r=>r.date===date&&r.active),appointments=active.filter(r=>r.kind==='appointment');
 return {count:appointments.length,pending:appointments.filter(r=>r.status==='pending').length,blocks:active.filter(r=>r.kind==='block').length,forecast:appointments.filter(r=>r.status==='confirmed').reduce((n,r)=>n+Number(r.total||0),0)};
}
export function selectEntries(rows,date,scope,mode){
 return rows.filter(r=>(scope==='all'||r.date===date)&&(mode==='all'||mode==='pending'&&r.active&&r.kind==='appointment'&&r.status==='pending'||mode==='confirmed'&&r.active&&r.kind==='appointment'&&r.status==='confirmed'||mode==='blocks'&&r.active&&r.kind==='block'||mode==='expired'&&r.status==='expired'||mode==='cancelled'&&!r.active&&r.status!=='expired')).sort((a,b)=>scope==='all'?b.date.localeCompare(a.date)||a.start-b.start:a.start-b.start);
}

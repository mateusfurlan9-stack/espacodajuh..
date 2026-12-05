export function durationLabel(minutes) {
  const hours = Math.floor(minutes / 60), remainder = minutes % 60;
  return hours ? `${hours}h${remainder ? String(remainder).padStart(2,'0') : ''}` : `${remainder} min`;
}
export function endTime(start, minutes) {
  const [hour, minute] = start.split(':').map(Number);
  const end = hour * 60 + minute + minutes;
  return `${String(Math.floor((end % 1440) / 60)).padStart(2,'0')}:${String(end % 60).padStart(2,'0')}${end>=1440?' (+'+Math.floor(end/1440)+' dia'+(end>=2880?'s':'')+')':''}`;
}

// Show the fixed business day even when the earliest slots have passed.
export function dailyStarts() {
  return Array.from({length:9},(_,i)=>String(i+9).padStart(2,'0')+':00');
}

export function saoPauloDate(at=new Date()) {
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(at).map(p=>[p.type,p.value]));
 return `${parts.year}-${parts.month}-${parts.day}`;
}
export function movedRangeEnd(previousStart,newStart,end) {
 const minutes=value=>{if(!/^\d{2}:\d{2}$/.test(value||''))return NaN;const [h,m]=value.split(':').map(Number);return h*60+m;};
 const duration=minutes(end)-minutes(previousStart),start=minutes(newStart);
 if(!Number.isFinite(start))return end;
 const result=start+(duration>0?duration:60);
 if(result>=1440)return '';
 return `${String(Math.floor(result/60)).padStart(2,'0')}:${String(result%60).padStart(2,'0')}`;
}

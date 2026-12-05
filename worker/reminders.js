// Official WhatsApp Cloud API only. Disabled until server configuration is complete.
const DAY=86400000,WINDOW=10*60000;
export function reminderConfiguration(env){
 const missing=[];
 if(!env.WHATSAPP_ACCESS_TOKEN)missing.push('WHATSAPP_ACCESS_TOKEN');
 if(!/^\d+$/.test(env.WHATSAPP_PHONE_NUMBER_ID||''))missing.push('WHATSAPP_PHONE_NUMBER_ID');
 if(!/^v\d+\.\d+$/.test(env.WHATSAPP_API_VERSION||''))missing.push('WHATSAPP_API_VERSION');
 if(!/^[a-z0-9_]+$/.test(env.WHATSAPP_TEMPLATE_NAME||''))missing.push('WHATSAPP_TEMPLATE_NAME');
 if(!env.REMINDER_JOB_SECRET||env.REMINDER_JOB_SECRET.length<32)missing.push('REMINDER_JOB_SECRET');
 return {enabled:env.REMINDERS_ENABLED==='true'&&!missing.length,requested:env.REMINDERS_ENABLED==='true',missing,leadHours:24,timezone:'America/Sao_Paulo'};
}
export async function validReminderJob(request,env){
 if(!env.REMINDER_JOB_SECRET||env.REMINDER_JOB_SECRET.length<32)return false;
 const value=request.headers.get('authorization')||'';
 if(value.length>512)return false;
 const digest=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
 const a=await digest(value),b=await digest('Bearer '+env.REMINDER_JOB_SECRET);
 let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
export function appointmentInstant(row){return Date.parse(row.date+'T'+String(Math.floor(row.start/60)).padStart(2,'0')+':'+String(row.start%60).padStart(2,'0')+':00-03:00');}
export function reminderPayload(row,env){
 let names=[];try{names=JSON.parse(row.services).map(s=>s.name).filter(s=>typeof s==='string');}catch{}
 const date=row.date.split('-').reverse().join('/'),time=String(Math.floor(row.start/60)).padStart(2,'0')+':'+String(row.start%60).padStart(2,'0');
 const clean=s=>String(s).replace(/[\r\n\t]+/g,' ').replace(/\s+/g,' ').trim().slice(0,700)||'Atendimento';
 return {messaging_product:'whatsapp',to:row.client_phone,type:'template',template:{name:env.WHATSAPP_TEMPLATE_NAME,language:{code:'pt_BR'},components:[{type:'body',parameters:[row.client,date,time,names.join(', ')||'Atendimento'].map(s=>({type:'text',text:clean(s)}))}]}};
}
export async function runReminders(env,{now=Date.now(),send=fetch}={}){
 const config=reminderConfiguration(env);if(!config.enabled)return {enabled:false,accepted:0,failed:0,unknown:0,skipped:0};
 const nowISO=new Date(now).toISOString();
 await env.DB.prepare("INSERT INTO settings(key,value) VALUES('reminder_last_run',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(nowISO).run();
 // A crashed/aborted send may already have reached Meta. Never retry it automatically.
 await env.DB.prepare("UPDATE reminder_deliveries SET status='unknown',error_code='CHECK_DELIVERY',updated_at=? WHERE status='sending' AND julianday(updated_at)<julianday(?,'-5 minutes')").bind(nowISO,nowISO).run();
 const target=new Date(now+DAY).toISOString().slice(0,10);
 const rows=await env.DB.prepare(`SELECT * FROM schedule_entries WHERE kind='appointment' AND active=1 AND status='confirmed' AND reminder_opt_in=1 AND client_phone<>'' AND date>=date(?,'-1 day') AND date<=date(?,'+1 day') AND NOT EXISTS(SELECT 1 FROM customer_blocks WHERE phone=schedule_entries.client_phone AND blocked=1) ORDER BY date,start`).bind(target,target).all();
 const result={enabled:true,accepted:0,failed:0,unknown:0,skipped:0};let attempts=0;
 for(const row of rows.results){
  const until=appointmentInstant(row)-now;
  if(until>DAY||until<=DAY-WINDOW||!/^55\d{10,11}$/.test(row.client_phone))continue;
  const claimed=await env.DB.prepare(`INSERT INTO reminder_deliveries(entry_id,date,start,phone,status,updated_at) SELECT id,date,start,client_phone,'sending',? FROM schedule_entries WHERE id=? AND date=? AND start=? AND client_phone=? AND services=? AND client=? AND reminder_opt_in=1 AND active=1 AND status='confirmed' AND NOT EXISTS(SELECT 1 FROM customer_blocks WHERE phone=schedule_entries.client_phone AND blocked=1) ON CONFLICT(entry_id,date,start,phone) DO NOTHING`).bind(nowISO,row.id,row.date,row.start,row.client_phone,row.services,row.client).run();
  if(!claimed.meta.changes)continue;
  let state='unknown',messageId='',code='CHECK_DELIVERY';
  try{
   const fresh=await env.DB.prepare(`SELECT id FROM schedule_entries WHERE id=? AND date=? AND start=? AND client_phone=? AND services=? AND client=? AND active=1 AND status='confirmed' AND reminder_opt_in=1 AND NOT EXISTS(SELECT 1 FROM customer_blocks WHERE phone=schedule_entries.client_phone AND blocked=1)`).bind(row.id,row.date,row.start,row.client_phone,row.services,row.client).first();
   if(!fresh){state='skipped';code='CHANGED_BEFORE_SEND';}
   else{
    const response=await send('https://graph.facebook.com/'+env.WHATSAPP_API_VERSION+'/'+env.WHATSAPP_PHONE_NUMBER_ID+'/messages',{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+env.WHATSAPP_ACCESS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify(reminderPayload(row,env)),signal:AbortSignal.timeout(15000)});
    const data=await response.json().catch(()=>null);
    if(response.ok&&typeof data?.messages?.[0]?.id==='string'){state='accepted';messageId=data.messages[0].id;code='';}
    else if(!response.ok&&data?.error){state='failed';code=String(data.error.code||response.status).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,40);}
   }
  }catch{/* No blind retry: an uncertain request could already have sent a message. */}
  await env.DB.prepare('UPDATE reminder_deliveries SET status=?,message_id=?,error_code=?,updated_at=? WHERE entry_id=? AND date=? AND start=? AND phone=?').bind(state,messageId,code,nowISO,row.id,row.date,row.start,row.client_phone).run();
  result[state]++;if(++attempts>=20)break;
 }
 return result;
}

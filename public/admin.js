import {saoPauloDate,movedRangeEnd} from './time.js';
import {manualReminder} from './admin-whatsapp.js';
import {monthCells,daySummary,selectEntries} from './admin-calendar.js';
const q=s=>document.querySelector(s);const errorBox=q('#admin-error'),successBox=q('#admin-success');
function error(message){if(q('#entry-dialog')?.open){const box=q('#dialog-error');box.hidden=false;box.textContent=message;box.focus();box.scrollIntoView({block:'nearest'});return;}errorBox.hidden=false;errorBox.textContent=message;errorBox.scrollIntoView({block:'nearest'});}
function success(message,undo){errorBox.hidden=true;successBox.hidden=false;successBox.textContent=message;if(undo){const b=document.createElement('button');b.className='small-button';b.type='button';b.textContent='Desfazer';b.onclick=undo;successBox.append(document.createTextNode(' '),b);}}
async function api(path,method='GET',data){const res=await fetch(path,{method,headers:method==='GET'?{}:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined,cache:'no-store'});const body=await res.json();if(!res.ok)throw new Error(body.error||'Não foi possível concluir.');return body;}
const today=saoPauloDate;q('#entry-date').min=today();q('#entry-date').value=today();
const toMinutes=s=>{const [h,m]=s.split(':').map(Number);return h*60+m;};const hhmm=n=>`${String(Math.floor((n%1440)/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}${n>=1440?' (+'+Math.floor(n/1440)+' dia)':''}`;
q('#entry-date').oninput=()=>q('#entry-date').setCustomValidity('');
let calendarDate=today(),calendarMonth=calendarDate.slice(0,7),allEntries=[],entryVersion=0;
const chosenBlocks=new Set();
function renderBlockSlots(){
const container=q('#block-slots');container.replaceChildren();
for(let start=540;start<=1020;start+=60){const b=document.createElement('button');b.type='button';b.className='block-slot';b.setAttribute('aria-pressed',String(chosenBlocks.has(start)));b.textContent=hhmm(start)+' – '+hhmm(Math.min(start+60,1080));b.onclick=()=>{chosenBlocks.has(start)?chosenBlocks.delete(start):chosenBlocks.add(start);renderBlockSlots();};container.append(b);}
q('#slot-summary').textContent=chosenBlocks.size?`${chosenBlocks.size} ${chosenBlocks.size===1?'horário selecionado':'horários selecionados'}. Os demais continuam disponíveis.`:'Selecione os horários em que não vai trabalhar.';
}
function kindChanged(){const appt=q('#kind').value==='appointment',whole=q('#whole-day').checked;
if(appt)q('#whole-day').checked=false;
q('#whole-day').disabled=appt;q('#block-options').hidden=appt||whole;
q('#block-slots').hidden=q('#block-mode').value!=='slots';q('#slot-summary').hidden=q('#block-mode').value!=='slots';
q('#entry-times').hidden=!(appt||(!whole&&q('#block-mode').value==='custom'));
q('#entry-start').disabled=q('#entry-times').hidden;q('#entry-end').disabled=q('#entry-times').hidden;q('#entry-start').required=!q('#entry-times').hidden;q('#entry-end').required=!q('#entry-times').hidden;q('#entry-end').max='18:00';
q('#client-field').hidden=!appt;for(const field of q('#client-field').querySelectorAll('input'))field.disabled=!appt;q('#client').required=appt;q('#biweekly').disabled=!appt;q('#save-entry').textContent=appt?'Salvar atendimento confirmado':'Salvar horários indisponíveis';}
q('#kind').onchange=kindChanged;q('#whole-day').onchange=kindChanged;q('#block-mode').onchange=kindChanged;
renderBlockSlots();kindChanged();
let previousManualStart=q('#entry-start').value;
q('#entry-start').oninput=()=>{q('#entry-end').value=movedRangeEnd(previousManualStart,q('#entry-start').value,q('#entry-end').value);previousManualStart=q('#entry-start').value;q('#dialog-error').hidden=true;};
q('#entry-form').onsubmit=async e=>{e.preventDefault();if(!e.target.reportValidity())return;const b=q('#save-entry'),appt=q('#kind').value==='appointment',whole=q('#whole-day').checked;let ranges=[];
if(whole&&!appt)ranges=[{start:540,end:1080}];
else if(appt||q('#block-mode').value==='custom')ranges=[{start:toMinutes(q('#entry-start').value),end:toMinutes(q('#entry-end').value)}];
else{const starts=[...chosenBlocks].sort((a,b)=>a-b);if(!starts.length){error('Marque pelo menos um horário ou selecione “Todos os horários”.');return;}for(const start of starts){const last=ranges.at(-1);if(last&&last.end===start)last.end=Math.min(start+60,1080);else ranges.push({start,end:Math.min(start+60,1080)});}}
if(ranges.some(r=>r.start>=r.end)){error('O horário final deve ser depois do horário inicial.');return;}
b.disabled=true;let saved=0;const biweekly=appt&&q('#biweekly').checked;try{for(const range of ranges){await api('/api/admin/entries','POST',{date:q('#entry-date').value,...range,biweekly,kind:q('#kind').value,note:q('#note').value.trim(),client:appt?q('#client').value.trim():'',phone:appt?q('#client-phone').value.trim():'',reminderOptIn:appt&&q('#entry-reminder-consent').checked,total:appt?Math.round(Number(q('#entry-total').value||0)*100):0});saved++;}
success(biweekly?'Reservas quinzenais salvas.':appt?'Atendimento salvo. Esse intervalo já está indisponível para as clientes.':whole?'Dia inteiro bloqueado. Todos os horários ficaram indisponíveis.':'Horários selecionados bloqueados. Os demais continuam disponíveis.');q('#note').value='';q('#client').value='';q('#client-phone').value='';q('#entry-total').value='';q('#biweekly').checked=false;q('#entry-reminder-consent').checked=false;chosenBlocks.clear();renderBlockSlots();calendarDate=q('#entry-date').value;calendarMonth=calendarDate.slice(0,7);q('#entry-scope').value='day';q('#entry-dialog').close();await loadEntries();}catch(e){error(saved?`${saved} de ${ranges.length} intervalos já foram salvos. Confira a lista antes de tentar novamente. ${e.message}`:e.message);await loadEntries();}finally{b.disabled=false;}};
function formatDay(date){return new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));}
function renderCalendar(){
q('#month-heading').textContent=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(calendarMonth+'-01T12:00:00Z'));q('#calendar-month-input').value=calendarMonth;
const grid=q('#month-days');grid.replaceChildren();
for(const day of monthCells(calendarMonth)){const summary=daySummary(allEntries,day.date),button=document.createElement('button');button.type='button';button.className='month-day'+(!day.current?' other-month':'')+(day.date===today()?' is-today':'');button.setAttribute('aria-pressed',String(day.date===calendarDate));if(day.date===today())button.setAttribute('aria-current','date');button.setAttribute('aria-label',formatDay(day.date)+', '+summary.count+' agendamentos, '+summary.blocks+' bloqueios');button.append(textNode('span',String(day.day),'month-day-number'));
const badges=document.createElement('span');badges.className='day-badges';if(summary.count)badges.append(textNode('span',String(summary.count),'day-appointment-count'));if(summary.blocks){const dot=textNode('span','', 'day-block-dot');dot.setAttribute('aria-hidden','true');badges.append(dot);}button.append(badges);button.onclick=()=>{calendarDate=day.date;calendarMonth=day.date.slice(0,7);q('#entry-scope').value='day';renderSchedule();};grid.append(button);}
const pending=allEntries.filter(r=>r.active&&r.kind==='appointment'&&r.status==='pending').length;const alert=q('#pending-alert');alert.hidden=!pending;alert.textContent=pending+' pedido'+(pending===1?'':'s')+' aguardando sinal · ver todos';
const summary=daySummary(allEntries,calendarDate);q('#selected-day-heading').textContent=formatDay(calendarDate);q('#day-count').textContent=String(summary.count);q('#day-forecast').textContent=cash(summary.forecast);q('#day-pending').textContent=summary.pending?summary.pending+' pedido(s) aguardando sinal de 50% · prazo de 2 horas.':summary.blocks?summary.blocks+' bloqueio(s) nesta data.':'Toque em um pedido para ver os detalhes e as ações.';
}
function renderSchedule(){renderCalendar();renderEntries();}
function renderEntries(){
const scope=q('#entry-scope').value,mode=q('#entry-filter').value,rows=selectEntries(allEntries,calendarDate,scope,mode),list=q('#entries');list.replaceChildren();q('#entries-info').textContent=rows.length+' registro(s) · '+(scope==='all'?'todas as datas':formatDay(calendarDate));
if(!rows.length){list.append(textNode('p',mode==='all'&&scope==='day'?'Nenhum pedido nesta data. Escolha outro dia ou crie um novo agendamento.':'Nenhum registro neste filtro.','empty-day'));return;}
for(const row of rows){
const card=document.createElement('article');card.className='entry schedule-entry '+(!row.active?'record-inactive':row.kind==='block'?'record-block':row.status==='pending'?'record-pending':'record-confirmed');
const top=document.createElement('div');top.className='entry-top';top.append(textNode('strong',row.kind==='block'?'Horário bloqueado':row.client||'Cliente sem nome','entry-customer'));top.append(textNode('strong',row.kind==='appointment'?cash(row.total):'Bloqueio','entry-amount'));card.append(top);
let booked=[];try{booked=JSON.parse(row.services||'[]');}catch{}if(booked.length)card.append(textNode('p',booked.map(s=>s.name).join(' · '),'entry-services'));
const full=row.kind==='block'&&row.start===540&&[1020,1035,1080,1200].includes(row.end);card.append(textNode('p',(scope==='all'?dateLabel(row.date)+' · ':'')+(full?'Dia inteiro':hhmm(row.start)+' às '+hhmm(row.end)),'entry-interval'));
const label=row.status==='expired'?'Expirado · prazo de 2 horas':!row.active?'Cancelado / removido':row.kind==='block'?'Bloqueio ativo':row.status==='pending'?'Aguardando sinal de 50%':'Confirmado';card.append(textNode('p',label,'entry-label '+(row.status==='pending'&&row.active?'pending':'')));
if(row.paymentDeadline&&row.status==='pending'&&row.active){card.append(textNode('p','Confirmar até '+new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(row.paymentDeadline)),'payment-deadline'));
const confirm=document.createElement('button');confirm.type='button';confirm.className='confirm-payment';confirm.textContent='Confirmar comprovante recebido';confirm.onclick=async()=>{confirm.disabled=true;try{await api('/api/admin/entries/'+row.id,'PATCH',{action:'confirm'});success('Sinal de 50% registrado e atendimento confirmado.');await loadEntries();}catch(e){error(e.message);confirm.disabled=false;}};card.append(confirm);}
const reminder=manualReminder(row);
if(reminder){const group=document.createElement('div');group.className='manual-reminder';const link=document.createElement('a');link.href=reminder.url;link.target='_blank';link.rel='noopener noreferrer';link.className='small-button reminder-whatsapp';link.textContent='Enviar lembrete pelo WhatsApp';link.setAttribute('aria-label','Enviar lembrete pelo WhatsApp para '+(row.client||'cliente'));group.append(link,textNode('small','Abre a conversa com a mensagem pronta. Confira e toque em Enviar no WhatsApp.'));card.append(group);}
else if(row.kind==='appointment'&&row.active&&row.status==='confirmed'&&!row.client_phone){card.append(textNode('p','Para enviar um lembrete, informe o WhatsApp em Editar agendamento.','fine'));}
const details=document.createElement('details');details.className='entry-more';details.append(textNode('summary','Detalhes e ações'));details.append(textNode('p',formatDay(row.date)));
if(row.client_phone)details.append(textNode('p','WhatsApp: +'+row.client_phone));if(row.note)details.append(textNode('p',row.note));
if(row.kind==='appointment'&&row.active&&row.end>1080)details.append(textNode('p','Registro anterior ultrapassa as 18h. Cancele e refaça mais cedo.','notice'));
if(row.kind==='appointment')appendFinancialControls(row,details);
if(row.kind==='appointment')appendClientAccess(row,details);
if(row.status==='expired')details.append(textNode('p','Horário liberado automaticamente. Para remarcar, faça um novo agendamento.'));
else{const action=document.createElement('button');action.type='button';action.className='record-action';action.textContent=!row.active?'Restaurar registro':row.kind==='block'?'Remover bloqueio':'Cancelar pedido e liberar horário';action.onclick=async()=>{action.disabled=true;const operation=row.active?'remove':'restore';try{await api('/api/admin/entries/'+row.id,'PATCH',{action:operation});await loadEntries();success(operation==='remove'?'Registro cancelado. Confira a disponibilidade antes de marcar novamente.':'Registro restaurado.',operation==='remove'?async()=>{try{await api('/api/admin/entries/'+row.id,'PATCH',{action:'restore'});success('Registro restaurado.');await loadEntries();}catch(e){error(e.message);}}:undefined);}catch(e){error(e.message);action.disabled=false;}};details.append(action);}
if(row.kind==='appointment'&&row.active)appendAppointmentControls(row,card);
card.append(details);list.append(card);
}}
async function loadEntries(){const version=++entryVersion;try{const data=await api('/api/admin/entries');if(version!==entryVersion)return;allEntries=data.entries;renderSchedule();}catch(e){error(e.message);q('#entries').textContent='Não foi possível carregar a agenda. Toque em Atualizar.';}}
function openEntry(kind){q('#dialog-error').hidden=true;q('#entry-date').min=today();previousManualStart=q('#entry-start').value;const dialog=q('#entry-dialog');q('#kind').value=kind;q('#whole-day').checked=false;q('#entry-date').value=calendarDate<today()?today():calendarDate;q('#entry-dialog-title').textContent=kind==='appointment'?'Novo agendamento':'Bloquear horários';kindChanged();dialog.showModal();if(kind==='appointment')q('#client').focus();else q('#entry-date').focus();}
q('#new-booking-fab').onclick=()=>openEntry('appointment');q('#new-block').onclick=()=>openEntry('block');q('#close-entry-dialog').onclick=()=>q('#entry-dialog').close();
q('#entry-scope').onchange=renderEntries;q('#entry-filter').onchange=renderEntries;
q('#pending-alert').onclick=()=>{q('#entry-scope').value='all';q('#entry-filter').value='pending';renderEntries();q('#entries').scrollIntoView({block:'start'});};
function shiftMonth(delta){const [year,month]=calendarMonth.split('-').map(Number),d=new Date(Date.UTC(year,month-1+delta,1,12)),value=d.toISOString().slice(0,7);if(value<'2000-01'||value>'2100-12')return;calendarMonth=value;calendarDate=value+'-01';q('#entry-scope').value='day';renderSchedule();}
q('#month-prev').onclick=()=>shiftMonth(-1);q('#month-next').onclick=()=>shiftMonth(1);q('#calendar-today').onclick=()=>{calendarDate=today();calendarMonth=calendarDate.slice(0,7);q('#entry-scope').value='day';q('#entry-filter').value='all';renderSchedule();};
q('#calendar-month-input').onchange=e=>{if(/^\d{4}-\d{2}$/.test(e.target.value)&&e.target.value>='2000-01'&&e.target.value<='2100-12'){calendarMonth=e.target.value;calendarDate=calendarMonth+'-01';q('#entry-scope').value='day';renderSchedule();}};
q('#refresh').onclick=loadEntries;setInterval(()=>{if(!document.hidden&&!q('#entry-dialog').open&&!q('#entries details[open]'))loadEntries();},15000);
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(other=>{const active=other===b;other.setAttribute('aria-pressed',String(active));q('#panel-'+other.dataset.tab).hidden=!active;});if(b.dataset.tab==='customers')loadCustomers();if(b.dataset.tab==='revenue')loadRevenue();if(b.dataset.tab==='reminders')loadReminders();});
q('#access-form').onsubmit=async e=>{e.preventDefault();const email=q('#admin-email').value.trim().toLowerCase(),confirm=q('#confirm-email').value.trim().toLowerCase();if(email!==confirm){error('Os dois e-mails precisam ser iguais.');return;}const b=q('#save-access');b.disabled=true;try{const result=await api('/api/admin/access','PUT',{email,confirm});if(result.transferred){q('#panel-access').replaceChildren();const note=document.createElement('div');note.className='notice';note.textContent='Acesso definido para '+email+'. Sua conta não pode mais alterar a agenda. Envie à Juh apenas o link deste painel (/admin); ela deve entrar com a conta ChatGPT desse e-mail. Se a prévia do site ainda estiver privada, libere o acesso dela antes de usar o painel.';q('#panel-access').append(note);success('A conta autorizada foi atualizada.');}else{success('Sua conta foi mantida como administradora.');} }catch(e){error(e.message);}finally{b.disabled=false;}};
async function init(){try{const user=await api('/api/admin/me');q('#account').textContent='Conta conectada: '+user.email;q('#admin-email').value=user.email;if(!user.configured)success('Primeiro acesso: você administra a configuração inicial. Em “Acesso da Juh”, defina o e-mail dela quando estiver pronta para assumir o painel.');await loadEntries();}catch(e){error(e.message);q('#entry-form').hidden=true;q('#access-form').hidden=true;}}
init();

let customerRows=[],customerLoadVersion=0;
q('#customer-month').value=today().slice(0,7);
function renderCustomers(){
const list=q('#customers'),term=q('#customer-search').value.trim().toLocaleLowerCase('pt-BR');list.replaceChildren();
const customers=customerRows.filter(c=>[c.name,...c.bookings.map(b=>b.name)].some(name=>name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').includes(term.normalize('NFD').replace(/[\u0300-\u036f]/g,'')))||(c.phone||'').includes(term.replace(/[^0-9]/g,''))&&/[0-9]/.test(term));
if(!customers.length){const p=document.createElement('p');p.className='fine';p.textContent='Nenhuma cliente encontrada.';list.append(p);return;}
for(const c of customers){const card=document.createElement('article');card.className='entry';const name=document.createElement('strong');name.textContent=c.name;const state=document.createElement('p');state.className='entry-label '+(c.blocked?'pending':'confirmed');state.textContent=c.blocked?'Cliente bloqueada para novos agendamentos':c.phone?'Agendamento permitido':'Registro antigo · WhatsApp não informado';const phone=document.createElement('p');phone.textContent=c.phone?'WhatsApp: +'+c.phone:'Sem telefone: histórico e gastos agrupados pelo nome; cadastre o WhatsApp para distinguir clientes.';card.append(name,state,phone);
const totals=document.createElement('div');totals.className='customer-month-totals';
for(const [label,value] of [['Total pago no mês',c.summary.net],['Devolvido no mês',c.summary.refunds],['Saldo dos atendimentos do mês',c.summary.outstanding]]){const box=document.createElement('div');box.append(textNode('span',label),textNode('strong',cash(value)));totals.append(box);}card.append(totals);
const monthHistory=document.createElement('details');monthHistory.append(textNode('summary',c.monthBookings.length+' atendimento(s) no mês selecionado'));
if(!c.monthBookings.length)monthHistory.append(textNode('p','Nenhum atendimento neste mês.','fine'));
for(const booking of c.monthBookings){let names=[];try{names=JSON.parse(booking.services).map(s=>s.name);}catch{}monthHistory.append(textNode('p',dateLabel(booking.date)+' · '+hhmm(booking.start)+' · '+(names.join(', ')||'Atendimento registrado pela Ju')+' · '+cash(booking.total)+' · '+(booking.status==='expired'?'Expirado':!booking.active?'Cancelado':booking.status==='pending'?'Aguardando sinal':'Confirmado'),'fine'));}card.append(monthHistory);
const paidHistory=document.createElement('details');paidHistory.append(textNode('summary','Ver pagamentos do mês'));
if(!c.payments.length)paidHistory.append(textNode('p','Nenhum pagamento registrado neste mês.','fine'));
for(const payment of c.payments)paidHistory.append(textNode('p',dateLabel(payment.paid_on)+' · '+(payment.amount<0?'Devolução':payment.kind==='deposit'?'Sinal':'Pagamento')+' · '+cash(payment.amount)+' · atendimento de '+dateLabel(payment.appointment_date),'fine'));card.append(paidHistory);
const history=document.createElement('details'),summary=document.createElement('summary');summary.textContent=c.bookings.length+' agendamento(s) · ver histórico';history.append(summary);for(const b of c.bookings){const line=document.createElement('p');line.className='fine';line.textContent=b.date.split('-').reverse().join('/')+' · '+hhmm(b.start)+' às '+hhmm(b.end)+' · '+b.name+' · '+(b.status==='expired'?'Expirado':!b.active?'Cancelado':b.status==='pending'?'Aguardando sinal':'Confirmado');history.append(line);}card.append(history);
if(c.phone){const button=document.createElement('button');button.type='button';button.className='small-button';button.textContent=c.blocked?'Desbloquear cliente':'Bloquear cliente';button.onclick=async()=>{button.disabled=true;try{await api('/api/admin/customers/'+c.phone,'PATCH',{blocked:!c.blocked});success(c.blocked?'Cliente desbloqueada. Pode fazer novos pedidos.':'Cliente bloqueada. Novos pedidos com esse WhatsApp serão impedidos.');await loadCustomers();}catch(e){error(e.message);button.disabled=false;}};card.append(button);}list.append(card);}}
async function loadCustomers(){const version=++customerLoadVersion,month=q('#customer-month').value;if(!q('#customer-month').reportValidity())return;q('#customer-month-status').textContent='Consultando gastos…';try{const data=await api('/api/admin/customers?month='+encodeURIComponent(month));if(version!==customerLoadVersion)return;customerRows=data.customers;renderCustomers();q('#customer-month-status').textContent='Valores de '+month.slice(5)+'/'+month.slice(0,4)+' · pagamentos registrados no painel';}catch(e){if(version!==customerLoadVersion)return;error(e.message);q('#customers').textContent='Não foi possível carregar. Toque em Atualizar.';q('#customer-month-status').textContent='Consulta indisponível.';}}
q('#customer-month').onchange=loadCustomers;
q('#customer-block-form').onsubmit=async event=>{
  event.preventDefault();
  const field=q('#block-phone'),button=event.currentTarget.querySelector('button');
  const phone=field.value.trim();
  if(!window.confirm('Bloquear novos agendamentos pelo WhatsApp '+phone+'?'))return;
  button.disabled=true;
  try{
    await api('/api/admin/customers/'+encodeURIComponent(phone),'PATCH',{blocked:true});
    field.value='';
    q('#customer-search').value='';
    success('WhatsApp bloqueado para novos agendamentos de todos os serviços.');
    await loadCustomers();
  }catch(e){error(e.message);}finally{button.disabled=false;}
};
q('#refresh-customers').onclick=loadCustomers;q('#customer-search').oninput=renderCustomers;
setInterval(()=>{if(!document.hidden&&!q('#panel-customers').hidden&&!q('#customers details[open]'))loadCustomers();},15000);

const cash=cents=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const dateLabel=value=>value.split('-').reverse().join('/');
function textNode(tag,text,cls){const node=document.createElement(tag);node.textContent=text;if(cls)node.className=cls;return node;}
function appendFinancialControls(row,item){
const paid=Number(row.paid||0),due=Math.max(0,row.total-paid);
item.append(textNode('p','Valor total: '+cash(row.total)+' · Recebido líquido: '+cash(paid)+' · Saldo: '+cash(due),'payment-details'));
if(row.status!=='confirmed'&&paid<=0)return;
const details=document.createElement('details');details.className='payment-editor';details.append(textNode('summary','Registrar pagamento / devolução'));
const form=document.createElement('form');form.innerHTML='<label>Tipo<select name="kind"><option value="balance">Pagamento recebido / restante</option><option value="deposit">Sinal recebido anteriormente</option><option value="refund">Devolução realizada</option></select></label><label>Valor (R$)<input name="amount" type="number" min="0.01" max="1000000" step="0.01" required></label><label>Data em que recebeu ou devolveu<input name="paidOn" type="date" required></label><button type="submit" class="small-button">Salvar lançamento conferido</button>';
form.elements.amount.value=due>0?(due/100).toFixed(2):'';form.elements.paidOn.value=today();form.elements.paidOn.max=today();
if(!row.active){form.elements.kind.value='refund';for(const option of form.elements.kind.options)if(option.value!=='refund')option.disabled=true;form.elements.amount.value=paid>0?(paid/100).toFixed(2):'';}
let requestId=crypto.randomUUID();form.oninput=()=>requestId=crypto.randomUUID();
form.onsubmit=async e=>{e.preventDefault();const button=form.querySelector('button');button.disabled=true;try{await api('/api/admin/payments','POST',{requestId,entryId:row.id,amount:Math.round(Number(form.elements.amount.value)*100),kind:form.elements.kind.value,paidOn:form.elements.paidOn.value});success('Lançamento salvo no faturamento.');await loadEntries();if(!q('#panel-revenue').hidden)await loadRevenue();}catch(e){error(e.message);button.disabled=false;}};
details.append(form,textNode('p','Lance somente valores que você já conferiu. Uma devolução reduz o recebido e mantém o histórico.','fine'));item.append(details);
if(row.status==='confirmed'){
const edit=document.createElement('details');edit.append(textNode('summary','Ajustar valor total'));
const price=document.createElement('form');price.innerHTML='<label>Total combinado com a cliente (R$)<input name="total" type="number" min="0" max="1000000" step="0.01" required></label><button type="submit" class="small-button">Salvar valor total</button>';price.elements.total.value=(row.total/100).toFixed(2);price.onsubmit=async e=>{e.preventDefault();const button=price.querySelector('button');button.disabled=true;try{await api('/api/admin/entries/'+row.id,'PATCH',{action:'set_total',total:Math.round(Number(price.elements.total.value)*100)});success('Valor total atualizado. Nenhum pagamento foi criado.');await loadEntries();}catch(e){error(e.message);button.disabled=false;}};edit.append(price);item.append(edit);}
}
q('#revenue-month').value=today().slice(0,7);q('#revenue-day').value=today();
q('#revenue-period').onchange=()=>{const daily=q('#revenue-period').value==='day';q('#revenue-day-field').hidden=!daily;q('#revenue-month-field').hidden=daily;q('#revenue-day').required=daily;q('#revenue-month').required=!daily;loadRevenue();};
q('#revenue-filter').onsubmit=e=>{e.preventDefault();loadRevenue();};
let revenueVersion=0;
async function loadRevenue(){
let from,to;if(q('#revenue-period').value==='day'){from=to=q('#revenue-day').value;}else{const month=q('#revenue-month').value;if(!/^\d{4}-\d{2}$/.test(month))return;from=month+'-01';const [year,m]=month.split('-').map(Number);to=new Date(Date.UTC(year,m,0,12)).toISOString().slice(0,10);}if(!from)return;
const version=++revenueVersion;try{const data=await api('/api/admin/revenue?from='+from+'&to='+to);if(version!==revenueVersion)return;const summary=q('#revenue-summary');summary.replaceChildren();
for(const [label,value] of [['Recebido líquido',data.summary.net],['Sinais recebidos',data.summary.deposits],['Outros pagamentos recebidos',data.summary.balanceReceipts],['Devolvido',data.summary.refunds],['Saldo a receber · confirmados',data.summary.outstanding],['Pedidos ainda sem confirmação',data.summary.pendingValue]]){const card=document.createElement('div');card.append(textNode('span',label),textNode('strong',cash(value)));summary.append(card);}
if(data.summary.unpriced)summary.append(textNode('p',data.summary.unpriced+' atendimento(s) sem valor total informado. Ajuste o total na Agenda.','fine'));
const list=q('#revenue-payments');list.replaceChildren();if(!data.payments.length)list.append(textNode('p','Nenhum pagamento registrado neste período.','fine'));
for(const p of data.payments){const card=document.createElement('article');card.className='entry';card.append(textNode('strong',p.client),textNode('p',dateLabel(p.paid_on)+' · '+({deposit:'Sinal',balance:'Pagamento recebido',refund:'Devolução'}[p.kind])+' · '+cash(p.amount)));list.append(card);}
const remaining=q('#revenue-outstanding');remaining.replaceChildren();if(!data.outstanding.length)remaining.append(textNode('p','Nenhum saldo pendente nos atendimentos confirmados deste período.','fine'));
for(const row of data.outstanding){const card=document.createElement('article');card.className='entry';card.append(textNode('strong',row.client),textNode('p',dateLabel(row.date)+' · '+(row.total?'Saldo: '+cash(Math.max(0,row.total-row.paid)):'Valor total não informado')),textNode('p','Abra Agenda para registrar o pagamento ou ajustar o valor.','fine'));remaining.append(card);}
}catch(e){error(e.message);q('#revenue-summary').textContent='Não foi possível carregar o faturamento.';}}
setInterval(()=>{if(!document.hidden&&!q('#panel-revenue').hidden)loadRevenue();},30000);

function appendAppointmentControls(row,item){
  const editor=document.createElement('details');
  editor.append(textNode('summary','Editar agendamento'));
  const form=document.createElement('form');
  form.innerHTML='<label>Nome da cliente<input name="client" required maxlength="80"></label><label>WhatsApp com DDD<input name="phone" type="tel" maxlength="30"></label><label class="check-label"><input name="reminderOptIn" type="checkbox"> A cliente autorizou receber lembretes pelo WhatsApp</label><label>Data<input name="date" type="date" required></label><label>Das<input name="start" type="time" required></label><label>Até<input name="end" type="time" required></label><label>Observação particular<input name="note" maxlength="120"></label><button type="submit" class="small-button">Salvar alterações</button>';
  const fields=form.elements;
  fields.client.value=row.client;
  fields.phone.value=row.client_phone||'';fields.reminderOptIn.checked=row.reminder_opt_in===1;fields.phone.oninput=()=>{fields.reminderOptIn.checked=false;};
  fields.date.value=row.date;
  fields.start.value=hhmm(row.start);
  fields.end.value=hhmm(row.end%1440);
  fields.note.value=row.note;
  const fixedDuration=row.services&&row.services!=='[]';
  if(fixedDuration){
    fields.end.readOnly=true;
    fields.start.oninput=()=>{
      const end=toMinutes(fields.start.value)+row.end-row.start;
      fields.end.value=Number.isFinite(end)&&end<1440?hhmm(end):'';
    };
  }
  form.onsubmit=async event=>{
    event.preventDefault();
    const button=form.querySelector('button');
    const start=toMinutes(fields.start.value);
    const end=fields.end.value===hhmm(row.end%1440)&&start===row.start?row.end:toMinutes(fields.end.value);
    button.disabled=true;
    try{
      await api('/api/admin/entries/'+row.id,'PATCH',{
        action:'edit',client:fields.client.value.trim(),phone:fields.phone.value.trim(),reminderOptIn:fields.reminderOptIn.checked,
        date:fields.date.value,start,end,note:fields.note.value.trim()
      });
      success('Agendamento atualizado.');
      await loadEntries();
    }catch(e){error(e.message);button.disabled=false;}
  };
  editor.append(form);
  item.append(editor);
  const biweekly=row.id.startsWith('biweekly:');
  if(!biweekly&&!row.id.startsWith('weekly:'))return;
  item.append(textNode('p',biweekly?'Cliente fixa · repetição quinzenal':'Cliente fixa · repetição semanal','fine'));
  const stop=textNode('button','Cancelar próximos horários da série','small-button');
  stop.type='button';
  stop.onclick=async()=>{
    if(!window.confirm('Cancelar todos os horários futuros desta série?'))return;
    stop.disabled=true;
    try{
      await api('/api/admin/entries/'+row.id,'PATCH',{action:'stop_weekly'});
      success('Os horários futuros da série foram liberados.');
      await loadEntries();
    }catch(e){error(e.message);stop.disabled=false;}
  };
  item.append(stop);
}

async function loadReminders(){
 const status=q('#reminder-status'),history=q('#reminder-history');
 try{const data=await api('/api/admin/reminders');
 status.textContent=data.configuration.enabled?'Envio habilitado no servidor. A rotina automática deve estar funcionando para enviar os lembretes.':'Envio automático ainda não ativado. Falta concluir a conexão oficial do WhatsApp e configurar a rotina de envio.';
 const last=data.lastRun?new Date(data.lastRun).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'Nenhuma execução registrada';
 status.append(textNode('p','Última verificação: '+last));history.replaceChildren();
 if(!data.deliveries.length)history.append(textNode('p','Nenhum lembrete enviado ou tentado.'));
 const labels={sending:'Envio em processamento',accepted:'Aceito pelo WhatsApp',failed:'Falha no envio',unknown:'Conferir envio · não repetido automaticamente',skipped:'Ignorado · agendamento alterado'};
 for(const row of data.deliveries){const card=document.createElement('article');card.className='entry';card.append(textNode('strong',row.client||'Cliente'),textNode('p',dateLabel(row.date)+' às '+hhmm(row.start)),textNode('p',labels[row.status]||row.status));if(row.error_code)card.append(textNode('p','Código: '+row.error_code,'fine'));history.append(card);}
 }catch(e){status.textContent='Não foi possível consultar os lembretes.';error(e.message);}
}
q('#refresh-reminders').onclick=loadReminders;

function appendClientAccess(row,container){
 const box=document.createElement('div'),button=document.createElement('button');button.type='button';button.className='small-button';button.textContent='Gerar link de consulta para a cliente';box.append(button);container.append(box);
 button.onclick=async()=>{button.disabled=true;try{const data=await api('/api/admin/booking-access','POST',{entryId:row.id});const label=textNode('p','Envie somente à cliente desta reserva. O link dá acesso aos dados do atendimento.','fine');const field=document.createElement('input');field.readOnly=true;field.value=data.url;field.setAttribute('aria-label','Link particular da cliente');const copy=document.createElement('button');copy.type='button';copy.className='small-button';copy.textContent='Copiar link da cliente';copy.onclick=async()=>{try{await navigator.clipboard.writeText(data.url);success('Link copiado. Envie apenas à cliente desta reserva.');}catch{field.focus();field.select();success('Selecione e copie o link acima.');}};box.replaceChildren(label,field,copy);if(/^55\d{10,11}$/.test(row.client_phone||'')){const wa=document.createElement('a');wa.className='small-button';wa.target='_blank';wa.rel='noopener noreferrer';wa.href='https://wa.me/'+row.client_phone+'?text='+encodeURIComponent('Olá! Este é o link particular para consultar seu agendamento no Espaço da Juh: '+data.url+' Guarde e não compartilhe com outras pessoas.');wa.textContent='Abrir WhatsApp com o link';box.append(wa);}}catch(e){error(e.message);button.disabled=false;}};
}

import {validToken,savedTokens,rememberToken,consultationURL} from './booking-access.js';
const list=document.querySelector('#my-bookings'),status=document.querySelector('#self-status'),form=document.querySelector('#access-form');
const tokens=new Set(savedTokens());let version=0;
const text=(tag,value)=>{const el=document.createElement(tag);el.textContent=value;return el;};
const money=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const labels={pending:'Aguardando confirmação do pagamento',confirmed:'Confirmado pela Ju',expired:'Expirado · prazo de pagamento encerrado',cancelled:'Cancelado'};
function parseToken(value){if(validToken(value))return value;try{return new URL(value).hash.slice(1);}catch{return '';}}
const initial=location.hash.slice(1);if(validToken(initial)){tokens.add(initial);rememberToken(initial);history.replaceState(null,'',location.pathname);}
function renderCard(booking,token){
 const card=document.createElement('article');card.className='self-booking-card';
 const time=String(Math.floor(booking.start/60)).padStart(2,'0')+':'+String(booking.start%60).padStart(2,'0');
 card.append(text('h2',booking.date.split('-').reverse().join('/')+' às '+time),text('strong',labels[booking.status]||'Consulte a Ju'),text('p',booking.client));
 for(const service of booking.services)card.append(text('p',service.name+' · '+(service.priceFrom?'A partir de ':'')+money(Math.round(service.price*100))));
 if(!booking.services.length)card.append(text('p','Atendimento registrado pela Ju'));
 card.append(text('p','Total '+(booking.services.some(s=>s.priceFrom)?'inicial ':'')+money(booking.total)),text('p','Pagamento registrado pela Ju: '+money(booking.paid)));
 if(booking.status==='confirmed')card.append(text('p','Saldo registrado: '+money(Math.max(0,booking.total-booking.paid))));
 if(booking.status==='pending'){const deadline=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}).format(new Date(booking.paymentDeadline));card.append(text('p','Confirmação do sinal de 50% até '+deadline+'. Envie o comprovante pelo WhatsApp e aguarde a confirmação da Ju.'));}
 if(booking.status==='expired')card.append(text('p','O prazo de pagamento terminou e o horário foi liberado. Fale com a Ju ou faça um novo agendamento.'));
 const copy=document.createElement('button');copy.type='button';copy.className='small-button';copy.textContent='Copiar meu link de consulta';
 const field=document.createElement('input');field.readOnly=true;field.hidden=true;field.setAttribute('aria-label','Seu link particular');
 copy.onclick=async()=>{field.value=consultationURL(token);try{await navigator.clipboard.writeText(field.value);status.textContent='Link copiado. Guarde para consultar sua reserva em outro aparelho.';}catch{field.hidden=false;field.focus();field.select();status.textContent='Selecione e copie seu link particular.';}};card.append(copy,field);return card;
}
async function load(){const current=++version;status.textContent='Consultando suas reservas…';const results=await Promise.all([...tokens].map(async token=>{try{const response=await fetch('/api/my-booking',{method:'POST',headers:{Authorization:'Bearer '+token},cache:'no-store'});const body=await response.json();return response.ok?{booking:body.booking,token}:null;}catch{return null;}}));if(current!==version)return;list.replaceChildren();const found=results.filter(Boolean).sort((a,b)=>b.booking.date.localeCompare(a.booking.date)||a.booking.start-b.booking.start);for(const result of found)list.append(renderCard(result.booking,result.token));status.textContent=!tokens.size?'Nenhuma reserva salva neste aparelho. Cole seu link particular acima ou peça à Ju.':found.length===tokens.size?found.length+' reserva(s) encontrada(s).':found.length+' reserva(s) encontrada(s). Não foi possível consultar algum acesso. Confira seu link ou tente atualizar.';}
form.onsubmit=event=>{event.preventDefault();const token=parseToken(form.querySelector('input').value.trim());if(!validToken(token)){status.textContent='Confira o link particular ou código recebido. Nome e telefone não dão acesso às reservas.';return;}tokens.add(token);rememberToken(token);form.reset();load();};
document.querySelector('#refresh-bookings').onclick=load;setInterval(()=>{if(!document.hidden)load();},30000);load();

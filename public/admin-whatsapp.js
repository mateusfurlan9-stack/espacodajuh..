// Builds a link only: the administrator reviews and sends inside WhatsApp.
export function manualReminder(row,now=new Date()){
 if(row.kind!=='appointment'||!row.active||row.status!=='confirmed')return null;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(row.date||'')||!Number.isInteger(row.start)||row.start<0||row.start>=1440)return null;
 const time=String(Math.floor(row.start/60)).padStart(2,'0')+':'+String(row.start%60).padStart(2,'0');
 const instant=Date.parse(row.date+'T'+time+':00-03:00');
 if(!Number.isFinite(instant)||instant<=now.getTime())return null;
 const raw=String(row.client_phone||'');if(!/^[+\d\s().-]+$/.test(raw))return null;
 let phone=raw.replace(/\D/g,'');if(phone.length===10||phone.length===11)phone='55'+phone;
 if(!/^55[1-9][0-9](?:9[0-9]{8}|[2-5][0-9]{7})$/.test(phone))return null;
 let services=[],priceFrom=false;try{const parsed=JSON.parse(row.services||'[]');if(Array.isArray(parsed)){priceFrom=parsed.some(s=>s?.priceFrom);services=parsed.filter(s=>typeof s?.name==='string'&&s.name.trim()).map(s=>s.name.trim());}}catch{}
 const price=Number.isSafeInteger(row.total)&&row.total>0?(row.total/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}).replace(/\u00a0/g,' '):null;
 const selected=services.join(', ')||'Atendimento';
 const depositConfirmed=price&&Number(row.paid)>=Math.ceil(row.total/2);
 const message=`Oi, maravilhosa! Tudo bem? 💖 Aqui é do Espaço da Juh!
Confirmando o seu agendamento para ${row.date.split('-').reverse().join('/')} às ${time} (${selected}${price?' — '+(priceFrom?'a partir de ':'')+price:''})${depositConfirmed?', com o sinal de 50% já confirmado.':'.'}
Combinados importantes:
⏰ Atrasos: tolerância de 10 minutos apenas.
❌ Cancelamento / Não comparecimento: com mais de 4 horas de antecedência, sem perda do sinal. A partir de 4 horas antes do horário (ex.: 4h, 3h antes) ou em caso de não comparecimento, o sinal fica retido.
Conto com sua colaboração! Estamos te esperando.
📍 Av. Prestes Maia, 221 - Jardim D'Abril - SP, 06040-010 (em cima da Cacau Show).
Até breve!
Juh`;
 return {url:'https://wa.me/'+phone+'?text='+encodeURIComponent(message),message};
}

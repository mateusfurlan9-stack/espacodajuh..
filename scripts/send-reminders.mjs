// Run from a secure cloud scheduler every 5 minutes; never from the client's browser.
const secret=process.env.REMINDER_JOB_SECRET;
if(!secret||secret.length<32)throw new Error('Configure REMINDER_JOB_SECRET no agendador.');
const response=await fetch('https://espaco-da-juh-agenda.wiseraven8.chatgpt.site/api/jobs/reminders',{
 method:'POST',headers:{Authorization:'Bearer '+secret},signal:AbortSignal.timeout(120000)
});
if(!response.ok)throw new Error('Verificação de lembretes recusada: HTTP '+response.status);
const result=await response.json();
console.log(JSON.stringify(result));
if(!result.enabled){console.error('Envio ainda desativado no servidor.');process.exitCode=1;}

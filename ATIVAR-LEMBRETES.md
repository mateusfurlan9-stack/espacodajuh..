# Lembretes do Espaço da Juh

## O que já foi preparado

- Autorização opcional na agenda pública para receber um lembrete pelo WhatsApp.
- Na criação e edição pelo painel, a Ju pode registrar a autorização da cliente.
- Aba **Lembretes**: mostra configuração, última execução e últimas tentativas.
- Apenas atendimentos confirmados, ativos e autorizados, de clientes não bloqueadas, são elegíveis.
- Envio previsto para **24 horas antes**, usando o fuso **America/Sao_Paulo**. Uma rotina a cada 5 minutos pode enviar com alguns minutos de diferença.
- Nenhuma mensagem real foi enviada no desenvolvimento. Não há conexão automática com a conta da Meta neste arquivo.

## Para a Ju

1. Autorize a conexão do número do salão com a plataforma oficial do WhatsApp. Faça o login na própria conta; não envie senha nem código pelo chat.
2. Antes de qualquer contratação, confira os custos apresentados pela Meta e, se usar uma plataforma intermediária, por essa plataforma.
3. Confirme normalmente os pagamentos no painel. Marque a autorização do lembrete apenas se a cliente concordar. Desmarque se ela pedir para parar.
4. A aba **Lembretes** informa o estado da função. Ela não envia sozinha enquanto a integração e a rotina não estiverem ativas.

## Para quem configura a agenda

### 1. Conectar a conta oficial

Este código usa diretamente a **WhatsApp Cloud API da Meta**, sem automação por WhatsApp Web. Configure a conta empresarial, o número e as permissões de envio. Para um número que já usa o aplicativo Business, verifique as opções oficiais de coexistência e a elegibilidade antes de fazer qualquer migração. Não desconecte o número atual só para testar.

Documentação: https://developers.facebook.com/docs/whatsapp/cloud-api/get-started

### 2. Aprovar o modelo

Crie um modelo com parâmetros **posicionais**, idioma **pt_BR**, nome `lembrete_juh`, corpo sem cabeçalho nem botões. Submeta na categoria de utilidade adequada e aguarde a aprovação da Meta:

> Olá, {{1}}! Lembramos do seu atendimento no Espaço da Juh em {{2}}, às {{3}}, para {{4}}. Se precisar de ajuda, responda esta mensagem.

Ordem das variáveis: nome, data em DD/MM/AAAA, horário em HH:MM, serviços. Atendimentos manuais sem catálogo usam “Atendimento”; observações privadas nunca entram na mensagem.

Referência: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview

### 3. Configurar o servidor principal

As rotas `/api` da Vercel encaminham as reservas ao servidor principal. **Configurar apenas variáveis na Vercel não configura o servidor compartilhado.** Cadastre as variáveis no ambiente que executa o Worker da agenda:

| Variável | Valor |
| --- | --- |
| `WHATSAPP_ACCESS_TOKEN` | Credencial de servidor com permissão de envio e validade apropriada para produção |
| `WHATSAPP_PHONE_NUMBER_ID` | ID do número na Meta; não é o telefone com DDD |
| `WHATSAPP_API_VERSION` | Versão atualmente suportada escolhida no painel da Meta, no formato vNN.N |
| `WHATSAPP_TEMPLATE_NAME` | Nome exato do modelo aprovado |
| `REMINDER_JOB_SECRET` | Segredo aleatório de pelo menos 32 caracteres |
| `REMINDERS_ENABLED` | Manter `false` até concluir a configuração e os testes; `true` para habilitar |

Não colocar tokens em HTML, JavaScript público, ZIP, Git, prompts de tarefas ou mensagens. `.env.example` contém apenas nomes de variáveis. Este arquivo não cria credenciais nem adiciona meio de pagamento.

### 4. Configurar a rotina automática

Configure uma rotina segura na nuvem para executar **a cada 5 minutos**, mesmo com o painel fechado:

- Método: **POST**.
- URL: `https://espaco-da-juh-agenda.wiseraven8.chatgpt.site/api/jobs/reminders`.
- Header `Authorization`: `Bearer ` seguido do valor secreto `REMINDER_JOB_SECRET`, guardado no cofre do agendador.
- Não usar chave em URL. A Vercel não precisa encaminhar esta rota.
- Alternativa: execute `node scripts/send-reminders.mjs` numa rotina na nuvem com o segredo configurado no ambiente.

**Nenhum agendador foi criado ou ativado junto com este arquivo.** Um cron nativo em outro provedor também exige configuração de autenticação equivalente.

### 5. Validar antes de ativar para clientes

Use ambiente de teste e número autorizado que seja seu, com consentimento. Valide modelo, número, hora e resposta da API antes de habilitar na produção. Os testes automatizados do projeto usam respostas simuladas e não enviam mensagens reais.

Após ativar, execute a rotina autenticada e confira a aba **Lembretes**. O resultado informa `enabled`, `accepted`, `failed`, `unknown`, `skipped`. A última verificação deve continuar se atualizando mesmo com o painel fechado. Confirme recebimento no número de teste.

### 6. Atualizar a página da Vercel

Publique o ZIP atualizado no projeto existente da Vercel para exibir a autorização de lembrete na página das clientes. Preserve o domínio atual e as reescritas. Não envie outro link para as clientes. O painel e o banco ficam no servidor principal.

## Regras e limites

- Clientes antigas começam **sem autorização**; não autorizar automaticamente o histórico.
- Pedidos pendentes e expirados não recebem lembretes. É necessário estar confirmado quando chegar a hora do lembrete.
- Agendamentos com menos de 24 horas de antecedência, ou confirmados depois da janela, não recebem esse lembrete de um dia antes.
- A rotina trabalha na janela de 24 horas até 23h50 antes. Não dispara lembretes atrasados após uma parada prolongada. São processadas até 20 tentativas por execução.
- Cancelamentos e alterações são conferidos novamente antes do envio. Uma mensagem já aceita pela Meta não pode ser desfeita ao cancelar depois. Uma alteração feita enquanto a requisição já está em trânsito também não consegue recolhê-la.
- O controle evita repetir o mesmo atendimento, data, hora e telefone. Um agendamento remarcado pode gerar um novo lembrete para o novo horário.
- Ao alterar o telefone no formulário de edição, confirme novamente a autorização. A recorrência recebe a autorização informada para as ocorrências criadas; edições são por ocorrência.
- Erros, interrupções e respostas incertas não são repetidos automaticamente para evitar duplicação. A Ju deve conferir a entrega e, se necessário, contatar a cliente manualmente. Não apague o histórico para forçar outro disparo.
- “Aceito pelo WhatsApp” não significa entregue ou lido. Este pacote não implementa webhook de confirmação de entrega ou respostas das clientes.
- Não há cobrança nem pagamento automático. As condições comerciais da Meta ou de uma plataforma escolhida precisam ser verificadas na conta antes da ativação.

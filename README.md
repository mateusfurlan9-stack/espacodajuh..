# Espaço da Juh — Agenda

Página das clientes: `/`. Painel administrativo protegido: `/admin`.

## Serviços e disponibilidade

O catálogo compartilhado de nomes, valores e durações está em `public/catalog.js`.
- Manicure premium: R$ 60,00, 60 minutos.
- Pedicure premium: R$ 80,00, 60 minutos.
- Combo manicure e pedicure premium: R$ 100,00, 115 minutos.
- Podologia: a partir de R$ 120,00; valor final combinado com a Juh.
- Reflexologia: R$ 85,00, 45 minutos.
- Os demais serviços e preços foram preservados.

Inícios em horas cheias, de quarta a sábado, das 9h às 17h. Término de todos os serviços até as 18h, no fuso America/Sao_Paulo.
A cliente pode escolher vários serviços. A soma das durações considera todo o intervalo ocupado. A grade disponível respeita a duração: nenhum novo atendimento pode terminar depois das 18h.

## Pedidos e Pix

Ao usar “Salvar pedido e continuar no WhatsApp”, nome, serviços, data e horário são registrados no banco como “Aguardando comprovante Pix”. O intervalo fica reservado e desaparece da seleção de outras clientes. A gravação confere conflitos no servidor e evita duplicar o mesmo pedido em novas tentativas.

Chave Pix: ju.santtos@icloud.com. A cliente paga somente 50% do valor via Pix para confirmar e envia o comprovante pelo WhatsApp. Os outros 50% são pagos pessoalmente no dia do atendimento. Para podologia com preço a partir de R$ 120,00, o valor final deve ser combinado com a Juh antes do sinal. Os valores do sinal e do saldo aparecem na agenda, na mensagem e no painel. O site não realiza nem verifica transferências bancárias automaticamente.

No painel, a administradora confere o comprovante e escolhe “Confirmar comprovante recebido”. Se a cliente desistir, é possível cancelar o pedido antes do prazo para liberar o horário. Pedidos pendentes expiram 2 horas após a criação, sem renovação ao atualizar a página. Sem confirmação manual do sinal pela Juh dentro desse prazo, a reserva é desativada automaticamente e o horário é liberado.

## Painel

Mostra nomes, serviços, datas, horários, valores e status, incluindo histórico e registros cancelados. Filtros: todos, aguardando comprovante, confirmados, bloqueios e cancelados. A consulta é exclusiva da conta autorizada. A API de disponibilidade pública nunca retorna nomes ou observações.

Também permite bloquear um ou vários intervalos, bloquear todos os horários de um dia, registrar atendimentos feitos fora do site, cancelar e restaurar registros. Não há sincronização com a InfinitePay.

O painel usa a autenticação do ChatGPT fornecida pelo Sites e confere a conta no servidor. Inicialmente a conta proprietária é autorizada pela configuração `ADMIN_BOOTSTRAP_EMAIL`. Em “Acesso da Juh” é possível transferir o painel para o e-mail da conta ChatGPT dela. A conta anterior perde acesso. O acesso externo ao site depende também da audiência configurada na hospedagem.

## Desenvolvimento e publicação

Requer Node.js 24 ou superior. Não há dependências externas para instalar.
- `npm run dev`: testes locais em http://localhost:4173/ e /admin.
- `npm test`: testes de disponibilidade, autenticação, reservas, conflitos e confirmação.
- `npm run build`: gera o Worker ESM em dist/server/index.js e embute arquivos públicos.

Edite `public/` e `worker/`, não os arquivos gerados de `dist/`. O catálogo é compartilhado entre página e servidor. As migrações de banco estão em `drizzle/` e são aplicadas na publicação pelo Sites.

A prévia local usa uma conta fictícia e um banco separado em `.preview/`. Essa pasta, senhas e credenciais não fazem parte do ZIP. Nunca publique o servidor de testes como servidor de produção. O ZIP agora inclui uma configuração própria para Vercel. Consulte PUBLICAR-NA-VERCEL.txt. O frontend da Vercel consulta o mesmo servidor e banco do site principal; o painel continua no servidor autenticado. Não exclua nem torne privado o site principal enquanto a Vercel estiver usando a agenda.

## Vercel

`vercel.json` define `node scripts/build-vercel.mjs` e saída `dist`. Esse build gera HTML/CSS/JS, sem o Worker e sem os arquivos do painel. Duas reescritas externas encaminham disponibilidade e reservas ao servidor principal. As respostas da agenda não são armazenadas em cache. As rotas /admin e /admin.html redirecionam ao painel autenticado. Nenhuma senha ou chave de acesso é incluída no frontend.

O servidor aceita reservas vindas de https://espacodajuh.vercel.app, https://espa-odajuh.vercel.app e do próprio domínio. Ao mudar o domínio público, atualize CLIENT_ORIGINS em worker/index.js e publique o backend. As URLs temporárias de preview podem consultar horários, mas só os domínios autorizados podem enviar reservas.

O botão de comprovante salva a reserva antes de navegar ao WhatsApp na mesma aba, evitando bloqueios de pop-up. Mantém um link de reabertura na página. Falhas de gravação aparecem junto do botão, sem declarar uma reserva como salva.

Correção do domínio em produção (confirmado nos registros do servidor): https://espa-odajuhh.vercel.app, com dois h no final de juhh. Este endereço está autorizado a salvar reservas. O ajuste de origem é feito no servidor compartilhado, sem exigir republicação da Vercel. Endereços anteriores permanecem autorizados.

Atualização de catálogo: esmaltação R$ 25,00, duração provisória de 30 minutos. As descrições completas e a ordem dos serviços estão em public/catalog.js. O sinal no crédito exige solicitar o link de pagamento à Juh pelo WhatsApp; não há cobrança automática de cartão neste site. Fundo rosa quase branco, mantendo detalhes rosa e dourado.

Grade fixa: 33 opções de início, 09:00, 09:20, 09:30, 09:50 ... 16:50, 17:00, para todos os serviços e combinações. Horários passados e intervalos ocupados continuam desativados. O bloqueio de dia inteiro inclui a opção das 17h. A migração 0002 preserva os registros existentes e permite término posterior às 17h.

Atualização: manicure tradicional e pedicure tradicional duram 50 minutos; premium dura 1 hora (manicure R$ 60, pedicure R$ 80); peeling R$ 350. Atendimento extra em 14, 15, 21, 22, 28 e 29 de dezembro de 2026. Outros dias extras não são abertos automaticamente.

Prazo do sinal: o servidor calcula created_at + 2 horas. Consultas da agenda, novas reservas e operações do painel desativam pedidos vencidos; as consultas também ignoram pendências vencidas por relógio do servidor. Não depende de aba aberta nem de temporizador do celular. O estado de expiração é gravado ao receber uma consulta. Confirmados e bloqueios não expiram. O prazo aparece na resposta da reserva, no WhatsApp e no painel, em horário de Brasília. A Juh deve conferir o pagamento e confirmar antes do vencimento: não há confirmação bancária automática. Restaurar ou confirmar uma pendência vencida é recusado; precisa de novo pedido.

## Clientes e bloqueios
Novos pedidos exigem nome e WhatsApp brasileiro com DDD. O painel /admin tem a aba Clientes, com histórico, busca e Bloquear / Desbloquear. O servidor normaliza o número e impede novos pedidos de números bloqueados mesmo com outro nome. Não cancela reservas existentes. O telefone é informado pela cliente, sem código de verificação, portanto outro número pode ser usado. Registros anteriores sem telefone continuam visíveis, sem bloqueio pelo nome. O atendimento manual pode receber telefone opcional. Dados e bloqueios ficam exclusivamente na API administrativa autenticada.

## Horários e limite de término
Os inícios são em horas cheias de 9h a 17h. Todo atendimento deve terminar até as 18h, inclusive a soma de vários serviços. Às 17h, somente até 60 minutos. Não é possível liberar 18h ou 19h, mesmo havendo liberações antigas salvas. A regra vale na agenda pública e no painel. Registros antigos são mantidos, sinalizados quando ultrapassam 18h, sem cancelamento automático.

## Faturamento e recebimentos
A aba Faturamento mostra o dia ou mês, com recebimentos, sinais, devoluções, valor líquido e saldo a receber. A data do pagamento determina os recebimentos; a data do atendimento determina o saldo previsto. Ao confirmar um pedido novo ainda pendente, o sistema registra o sinal de 50% uma única vez. O saldo é lançado manualmente após a Ju conferir o pagamento. Registros antigos e atendimentos inseridos manualmente não são considerados pagos automaticamente. Use Registrar pagamento / devolução para registrar valores e datas passados. Cancelar não apaga recebimentos: registre uma devolução se houver. Ajustar valor total permite informar o preço final combinado (inclusive podologia e serviços manuais), sem baixar do total já recebido. Não há integração bancária.

## Painel com calendário mensal
A aba Agenda abre com o calendário do mês e os pedidos do dia selecionado. Os números contam pedidos ativos, incluindo aguardando sinal; o ponto escuro indica bloqueios. Toque em um dia para ver sua lista em ordem de horário. Faturamento previsto soma o valor dos atendimentos confirmados daquela data, não pagamentos recebidos. Use Faturamento para recebimentos reais. “Todas as datas” mantém acesso ao histórico e filtros; o aviso de pendências mostra pedidos aguardando sinal em todas as datas. Novo agendamento e Bloquear horários abrem o formulário em uma janela, com a data selecionada. Detalhes, pagamentos e cancelamentos ficam em cada cartão.


## Meus agendamentos

- A página pública `/meus-agendamentos.html` consulta reservas por link particular. Não permite buscar nome, telefone ou ID para obter dados.
- Cada nova reserva recebe um código aleatório de 256 bits. Só o hash SHA-256 fica no banco. O código fica no fragmento do link, nunca em query string, e vai à API no header Authorization.
- O navegador guarda apenas os códigos de acesso localmente. No mesmo aparelho, Meus agendamentos mostra as reservas salvas ali; em outro aparelho, importe o link particular. Quem possuir o link poderá consultar aquela reserva: não o publique ou compartilhe com terceiros.
- A Ju pode gerar um link para qualquer atendimento antigo ou manual em Agenda > Detalhes e ações > Gerar link de consulta para a cliente. Essa operação exige a conta administradora e a origem do painel.
- A cliente vê os serviços, data, hora, total, pagamentos registrados e situação (pendente, confirmada, cancelada ou expirada). Não vê notas internas, telefone, histórico financeiro de outras reservas ou dados de outras clientes. Não pode cancelar nem editar por esse acesso.
- A consulta não envia WhatsApp nem SMS e não altera a reserva. Não exige cadastro ou senha. Sem o código salvo, a cliente pede o link à Ju.
- A página e a nova reescrita `/api/my-booking` precisam ser publicadas também no projeto existente da Vercel. O domínio continua o mesmo. O servidor e o painel usam a publicação principal.

Se o nome ou telefone da cliente for alterado na edição, os links anteriores da reserva são revogados. A Ju deve gerar e enviar um novo link. Alterar apenas data/horário mantém o acesso da mesma cliente.


## Correções de agendamento — dezembro de 2026

- Ao mover o início do atendimento manual, o formulário move o término preservando a duração. A Ju pode ajustar o término, respeitando 18h.
- Campos de seções ocultas são desativados para não bloquear o salvamento por validação de campos que não estão em uso.
- Datas do Brasil usam formatToParts e formato ISO, sem depender da ordem de data retornada pelo navegador.
- Durante o salvamento público, a atualização periódica dos horários pausa. A mensagem usa a data e hora capturadas ao enviar o pedido.
- Uma falha ao abrir o WhatsApp não transforma um pedido já salvo em “não salvo”. Em respostas incertas por rede, a cliente é orientada a repetir na mesma página, usando o mesmo identificador para evitar duplicação.
- Dias indisponíveis pelo limite de quatro horas são identificados pela antecedência, em vez de simplesmente “sem vaga”.
- Mantidas as restrições de antecedência, duração, conflito e dias abertos. Nenhum bloqueio ou agendamento real foi apagado para liberar horários.

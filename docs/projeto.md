# Caderno de refeições: projeto final

Restaurante Explosão do Sabor · desenvolvido pela DevCore · 29/12/2026

## Para que serve
A dona do restaurante anota no papel as refeições do contrato. Às vezes esquece, fica em dúvida, e a planilha do mês depende de outra pessoa e atrasa. O app deve deixar cada dia registrado em segundos e a cobrança pronta no dia 1º, sem ajuda.

**Deu certo se:** ela usa sozinha todos os dias, nenhum mês é enviado com dia em branco e a planilha sai no dia 1º.
**Deu errado se:** ela precisa digitar, lembrar senha, ou se um número errado vai para a cobrança sem ela ver.

## Regras
| Assunto | Regra |
|---|---|
| Preços | Cadastrados pelo administrador, fora do código. Mudança de preço vale dali em diante; mês já enviado não muda. |
| Mês | Do dia 1 ao último dia. No dia 1º o novo mês começa e o anterior fica pronto para envio. |
| Data | Automática, no horário de Brasília. Das 0h às 4h o app pergunta se é de hoje ou de ontem. |
| Fala | Aceita quantidades por extenso ou em número, "ontem", "anteontem" e "dia 12". |
| Fala parcial | Falar só o almoço não apaga merenda e janta. "Mais um almoço" soma; sem "mais", substitui. |
| Não entendeu | Não grava nada e oferece falar de novo ou usar + e −. |
| Confirmação | "Foi isso?" → "Sim, cadastrar". Sem confirmar, fica guardado só no celular como pendente e não entra na planilha. |
| Dia sem refeição | Precisa ser marcado como "Não teve refeição"; é diferente de dia esquecido. |

## Telas
As do protótipo: início, ouvindo, "Foi isso?", "Cadastrado!", mês, conferir planilha.

Diferenças em relação ao protótipo:
- **Dia 1º:** a tela inicial mostra "Enviar planilha de dezembro" e continua mostrando até ela enviar.
- **Lembrete:** aviso às 21h, somente se o dia não estiver confirmado. No iPhone só funciona com o app na tela inicial.
- **Sem internet:** o ajuste com + e − fica guardado no celular e a tela diz "Vai salvar quando a internet voltar". Só aparece "Cadastrado!" depois que o servidor gravou.
- **Ícone:** recorte da panela com fogo da placa.

## Envio
1. Se houver dia em branco ou pendente, o app pede para resolver antes.
2. Ela confere o total e toca em "Enviar no WhatsApp".
3. O WhatsApp abre na conversa do contratante com resumo, total e link da planilha. Ela toca em enviar.
4. O link baixa um Excel com logo, dia, quantidades, valor por dia e totais. O endereço é longo e impossível de adivinhar.
5. O app não consegue saber se a mensagem foi enviada; ao voltar, pergunta "Você enviou?".
6. A planilha enviada fica congelada. Uma correção gera nova versão, com novo link.

## Acesso
- **Ela:** digita um código uma única vez, na instalação, e nunca mais.
- **Administrador:** login próprio para ver, corrigir, trocar preço e contato do contratante.
- Toda alteração guarda o valor anterior, a hora e quem fez.

## Caminhos avaliados para a voz
| Caminho | Prós | Contras |
|---|---|---|
| Reconhecimento do navegador | Grátis | Varia por aparelho; instável em app instalado no iPhone |
| **Gravar e transcrever no servidor (escolhido)** | Mesmo comportamento em qualquer celular; lida melhor com ruído | Precisa de internet e tem custo por uso, baixo neste volume |
| Microfone do teclado | Grátis e simples | Mais toques; foge do botão único |

O áudio é apagado logo após a transcrição. A separação das quantidades é feita por regras fixas, sem IA, para não inventar números.

## Escolhas técnicas
Site instalável em Next.js na Vercel, banco Postgres no Supabase, transcrição por serviço compatível com o padrão `/audio/transcriptions` (Groq por padrão). Os números ficam no servidor, então trocar de celular não perde nada.

## Fora desta versão
Controle de pagamento, vários contratantes, nota fiscal, estoque e envio automático pelo WhatsApp.

## Teste antes de aposentar o caderno
Duas semanas usando app e caderno juntos. Se os números baterem todos os dias, o caderno sai.

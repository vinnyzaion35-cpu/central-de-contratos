# Caderno de refeições

App de celular para um restaurante anotar, por voz, as merendas, almoços e jantas do dia e enviar a planilha do mês pelo WhatsApp. Feito pela DevCore.

O que ele faz e por quê: [docs/projeto.md](docs/projeto.md).

## Rodar
1. `npm install`
2. Copie `.env.example` para `.env.local` e preencha.
3. `node --env-file=.env.local sql/aplicar.mjs` cria as tabelas.
4. `npm run dev`

## Testar
`npm test` roda o núcleo. Para incluir o banco, aponte `TESTE_DATABASE_URL` para um Postgres **local e descartável**: o teste apaga o esquema `caderno`.

## Onde fica cada coisa
- `src/lib/fala.ts`: transforma a frase em quantidades, com regras fixas.
- `src/lib/conta.ts` e `datas.ts`: preços, totais, dias faltando e horário de Brasília.
- `src/lib/dados.ts`: leitura e gravação no banco.
- `src/telas`: telas do celular. `public/sw.js`: abertura sem internet e lembrete.
- `vercel.json`: lembrete diário às 21h.

Este repositório não deve conter preços, contatos nem códigos de acesso. Preços e contato são cadastrados em Administração, dentro do app.

Foto de fundo: Unsplash. Fonte: Rubik (SIL Open Font License).

# RemoveBG Studio

## Chave da API
Crie uma conta em https://www.remove.bg/api e copie a chave. Nunca a coloque no código nem no GitHub.

## Publicar pelo celular (GitHub + Render)
1. Em github.com, crie um repositório e use "Add file > Upload files" para enviar todos estes arquivos.
2. Em render.com: New > Web Service > conecte o repositório.
3. Build Command: `npm install` | Start Command: `npm start`
4. Em Environment, adicione `REMOVEBG_API_KEY` com sua chave.
5. Deploy. Abra o link gerado.

## Rodar no computador (Node 20.12+)
Crie um arquivo `.env` com `REMOVEBG_API_KEY=sua_chave`, depois `npm install && npm start` e abra http://localhost:3000.

## Observações
- Sem créditos pagos, a API devolve uma prévia pequena. O app aplica o recorte na foto original,
  mantendo a resolução, mas as bordas ficam menos precisas.
- Há um limite de 10 imagens por hora por IP (ajuste em server.js).

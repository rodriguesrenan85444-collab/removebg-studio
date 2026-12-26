const express = require('express'), multer = require('multer'), path = require('path');
try { process.loadEnvFile(); } catch {}
const app = express();
app.set('trust proxy', 1);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024 } });
// Só estes arquivos são públicos
for (const [url, file] of [['/', 'index.html'], ['/style.css', 'style.css'], ['/app.js', 'app.js']])
  app.get(url, (req, res) => res.sendFile(path.join(__dirname, file)));
app.get('/api/status', (req, res) => res.json({ configured: !!process.env.REMOVEBG_API_KEY }));
const hits = new Map(); // limite: 10 imagens por hora por IP (protege seus créditos)
function limit(req, res, next) {
  const now = Date.now(), list = (hits.get(req.ip) || []).filter(t => now - t < 3600000);
  if (list.length >= 10) return res.status(429).json({ error: 'Limite de 10 imagens por hora atingido.' });
  hits.set(req.ip, [...list, now]); next();
}
app.post('/api/remove', limit, upload.single('image'), async (req, res) => {
  const key = process.env.REMOVEBG_API_KEY, f = req.file;
  if (!key) return res.status(503).json({ error: 'API não configurada: defina REMOVEBG_API_KEY no servidor.' });
  if (!f || !['image/jpeg', 'image/png', 'image/webp'].includes(f.mimetype))
    return res.status(415).json({ error: 'Envie uma imagem JPG, PNG ou WEBP.' });
  try {
    const form = new FormData();
    form.append('image_file', new Blob([f.buffer], { type: f.mimetype }), 'imagem');
    form.append('size', 'auto');
    form.append('format', 'png');
    const r = await fetch('https://api.remove.bg/v1.0/removebg', {
      method: 'POST', headers: { 'X-Api-Key': key }, body: form, signal: AbortSignal.timeout(60000) });
    if (!r.ok) {
      const msg = { 400: 'A IA não conseguiu identificar o objeto nesta imagem.', 402: 'Créditos da API esgotados.',
        403: 'Chave de API inválida.', 429: 'Muitas requisições. Aguarde um pouco.' }[r.status] || 'Falha na API de remoção.';
      return res.status(r.status).json({ error: msg });
    }
    res.type('png').send(Buffer.from(await r.arrayBuffer()));
  } catch { res.status(502).json({ error: 'Não foi possível falar com a API. Tente novamente.' }); }
});
app.use((err, req, res, next) => res.status(413).json({ error: 'Arquivo inválido ou maior que 12 MB.' }));
app.listen(process.env.PORT || 3000, () => console.log('RemoveBG Studio no ar'));

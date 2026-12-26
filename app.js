const $ = s => document.querySelector(s), view = $('#view'), vx = view.getContext('2d');
const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
let orig, ai, mask, cut, bg = '', tool = 'move', strokes = [], redo = [], z = 1, px = 0, py = 0, busy = false, job = 0;
const say = t => { $('#msg').textContent = t || ''; $('#msg').hidden = !t; };
fetch('/api/status').then(r => r.json()).then(s => s.configured || say('A API de remoção de fundo ainda não está configurada no servidor.'))
  .catch(() => say('Servidor indisponível. Abra o app pelo endereço do servidor.'));
const load = blob => new Promise((ok, no) => {
  const i = new Image(), u = URL.createObjectURL(blob);
  i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = no; i.src = u;
});
async function open(file) {
  if (!file || busy) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return say('Formato não suportado. Use JPG, PNG ou WEBP.');
  if (file.size > 12 * 1024 * 1024) return say('A imagem passa de 12 MB.');
  say(); busy = true; const id = ++job;
  try {
    const img = await load(file);
    const k = Math.min(1, Math.sqrt(16e6 / (img.width * img.height))); // limite de canvas em celulares
    orig = mk(Math.round(img.width * k), Math.round(img.height * k));
    orig.getContext('2d').drawImage(img, 0, 0, orig.width, orig.height);
    ai = null; strokes = []; redo = []; bg = ''; $('#compare').value = 0;
    view.width = orig.width; view.height = orig.height; vx.drawImage(orig, 0, 0);
    screen(true); fit(); $('#load').hidden = false; controls(false);
    const fd = new FormData(); fd.append('image', file);
    const r = await fetch('/api/remove', { method: 'POST', body: fd });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Erro no servidor.');
    const result = await load(await r.blob());
    if (id !== job) return;
    ai = result; mask = mk(orig.width, orig.height); cut = mk(orig.width, orig.height);
    rebuild(); controls(true);
    if (k < 1) say('Imagem muito grande: reduzida para 16 megapixels.');
  } catch (e) { screen(false); say(e.message || 'Não foi possível abrir a imagem.'); }
  finally { busy = false; $('#load').hidden = true; }
}
function screen(edit) { $('#editor').hidden = !edit; $('#home').hidden = edit; $('#new').hidden = !edit; }
function controls(on) { document.querySelectorAll('#panel button,#panel input,#export button').forEach(e => e.disabled = !on); if (on) history(); }
function history() { $('#undo').disabled = !strokes.length; $('#redo').disabled = !redo.length; }
// A máscara da IA é aplicada sobre os pixels originais: mantém a resolução
function rebuild() {
  const m = mask.getContext('2d');
  m.globalCompositeOperation = 'source-over'; m.clearRect(0, 0, mask.width, mask.height);
  m.drawImage(ai, 0, 0, mask.width, mask.height);
  strokes.forEach(s => paint(s, 0)); compose(); history();
}
function paint(s, from) {
  const m = mask.getContext('2d');
  m.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
  m.lineCap = m.lineJoin = 'round'; m.lineWidth = s.w; m.strokeStyle = '#000';
  m.beginPath(); const p = s.p.slice(from); m.moveTo(...p[0]); p.forEach(q => m.lineTo(...q)); m.stroke();
}
function compose() {
  const c = cut.getContext('2d');
  c.globalCompositeOperation = 'copy'; c.drawImage(orig, 0, 0);
  c.globalCompositeOperation = 'destination-in'; c.drawImage(mask, 0, 0);
  draw();
}
function background(x, w, h) {
  if (typeof bg === 'string') { if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); } return; }
  const k = Math.max(w / bg.width, h / bg.height);
  x.drawImage(bg, (w - bg.width * k) / 2, (h - bg.height * k) / 2, bg.width * k, bg.height * k);
}
function draw() {
  if (!ai) return;
  const w = view.width, h = view.height, split = w * $('#compare').value / 100;
  vx.clearRect(0, 0, w, h); background(vx, w, h); vx.drawImage(cut, 0, 0);
  if (split > 0) {
    vx.clearRect(0, 0, split, h); vx.drawImage(orig, 0, 0, split, h, 0, 0, split, h);
    vx.fillStyle = '#8b5cf6'; vx.fillRect(split - w / 300, 0, w / 150, h);
  }
}
const move = () => view.style.transform = `translate(${px}px,${py}px) scale(${z})`;
const zoom = f => { z = Math.min(8, Math.max(.5, z * f)); move(); };
function fit() { z = 1; px = py = 0; move(); }
const pts = new Map(); let stroke = null;
const point = e => { const r = view.getBoundingClientRect(); return [(e.clientX - r.left) * view.width / r.width, (e.clientY - r.top) * view.height / r.height]; };
const stage = $('#stage');
stage.onpointerdown = e => {
  if (!ai) return;
  stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, e);
  if (pts.size > 1) { if (stroke) { strokes.pop(); stroke = null; rebuild(); } return; }
  if (tool === 'move') return;
  $('#compare').value = 0;
  stroke = { erase: tool === 'erase', w: $('#size').value * view.width / view.getBoundingClientRect().width, p: [point(e)] };
  strokes.push(stroke); redo = []; paint(stroke, 0); compose(); history();
};
stage.onpointermove = e => {
  const old = pts.get(e.pointerId); if (!old) return;
  const other = [...pts.values()].find(p => p.pointerId !== e.pointerId);
  pts.set(e.pointerId, e);
  if (other) { // pinça com dois dedos
    const d = p => Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY);
    px += (e.clientX - old.clientX) / 2; py += (e.clientY - old.clientY) / 2; zoom(d(e) / (d(old) || 1));
  } else if (stroke) { stroke.p.push(point(e)); paint(stroke, stroke.p.length - 2); compose(); }
  else if (tool === 'move') { px += e.clientX - old.clientX; py += e.clientY - old.clientY; move(); }
};
stage.onpointerup = stage.onpointercancel = e => { pts.delete(e.pointerId); stroke = null; };
stage.onwheel = e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.1 : .9); };
document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => {
  tool = b.dataset.tool; document.querySelectorAll('[data-tool]').forEach(x => x.classList.toggle('on', x === b)); });
document.querySelectorAll('[data-bg]').forEach(b => b.onclick = () => { bg = b.dataset.bg; draw(); });
$('#color').oninput = e => { bg = e.target.value; draw(); };
$('#bgfile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { bg = await load(f); say(); draw(); } catch { say('Imagem de fundo inválida.'); }
};
$('#compare').oninput = draw;
$('#undo').onclick = () => { redo.push(strokes.pop()); rebuild(); };
$('#redo').onclick = () => { strokes.push(redo.pop()); rebuild(); };
$('#in').onclick = () => zoom(1.25); $('#out').onclick = () => zoom(.8); $('#fit').onclick = fit;
function download(type) {
  const c = mk(orig.width, orig.height), x = c.getContext('2d');
  if (type === 'jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); background(x, c.width, c.height); }
  x.drawImage(cut, 0, 0);
  c.toBlob(b => {
    if (!b) return say('Não foi possível gerar o arquivo.');
    const a = document.createElement('a'); a.href = URL.createObjectURL(b);
    a.download = 'sem-fundo.' + (type === 'png' ? 'png' : 'jpg'); a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }, 'image/' + type, .95);
}
$('#png').onclick = () => download('png'); $('#jpg').onclick = () => download('jpeg');
$('#file').onchange = e => { open(e.target.files[0]); e.target.value = ''; };
$('#new').onclick = () => { job++; screen(false); say(); };
const drop = $('#drop');
drop.onkeydown = e => { if (e.key === 'Enter') $('#file').click(); };
addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
addEventListener('dragleave', () => drop.classList.remove('over'));
addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); open(e.dataTransfer.files[0]); });

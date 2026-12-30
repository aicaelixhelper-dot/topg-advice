// The chat. His brain is Google Gemini on the owner's own free key. The key and the talk stay in this app's storage.
const $ = (q) => document.querySelector(q), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MODELS = [['gemini-3.8-flash', 'LOW'], ['gemini-3.6-flash', 'LOW'], ['gemini-3.5-flash-lite', 'MINIMAL'], ['gemini-3.1-flash-lite', 'MINIMAL']], KEEP = 400, SEND = 80;
const START = { 'Она не отвечает': 'Она не отвечает мне. ', 'Мы поссорились': 'Мы поссорились. ', 'Я ревную': 'Я ревную. ', 'Что ей написать?': 'Помоги написать ей. Ситуация такая: ', 'Как поставить границу?': 'Хочу поставить границу. Мне не нравится, что ' };
const get = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, put = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
let M = [], busy = false, turn = 0; try { M = JSON.parse(get('talk') || '[]'); } catch {}
const save = () => put('talk', JSON.stringify(M = M.slice(-KEEP))), date = (t) => new Date(t).toLocaleDateString('ru', { day: 'numeric', month: 'long' });
let hush; const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(hush); hush = setTimeout(() => e.classList.remove('on'), 2200); };
const sheet = $('#sheet'), text = $('#text'), open = (h) => { sheet.innerHTML = h; if (!sheet.open) sheet.showModal(); };

// "> words" is a message for her: it gets its own block and a copy button
function his(x) {
  const out = []; for (const l of x.split('\n')) { const s = l.match(/^\s*>\s*(.+)/); if (s) out.push({ s: s[1] }); else if (out.length && out.at(-1).t != null) out.at(-1).t += '\n' + l; else out.push({ t: l }); }
  return out.map((o) => (o.s ? `<div class="send"><p>${esc(o.s)}</p><button data-a="copy">Скопировать</button></div>` : o.t.trim() ? `<div class="m him">${esc(o.t.trim())}</div>` : '')).join('');
}
function draw() {
  const e = $('#log'); document.body.classList.toggle('new', !M.length);
  if (!M.length) { e.innerHTML = `<div class="hi"><img src="g.webp" alt="Top G в тёмных очках"><div><h2>Рассказывай. Разберём.</h2><ul>${Object.keys(START).map((k) => `<li><button data-a="start">${k}</button></li>`).join('')}</ul></div></div>`; return; }
  let d = ''; e.innerHTML = M.map((m) => { const n = date(m.t), h = n === d ? '' : `<small>${n === date(Date.now()) ? 'Сегодня' : n}</small>`; d = n; return h + (m.me ? `<div class="m me">${esc(m.x)}</div>` : his(m.x)); }).join('') + (busy ? '<p class="wait">Думает над ходом</p>' : '');
  e.scrollTop = e.scrollHeight;
}
function contents() {
  const c = []; let d = '';
  for (const m of M.slice(-SEND)) {
    const role = m.me ? 'user' : 'model'; if (!c.length && !m.me) continue;
    let x = m.x; if (m.me && date(m.t) !== d) x = `(${d = date(m.t)}) ${x}`;
    if (c.at(-1)?.role === role) c.at(-1).parts[0].text += '\n' + x; else c.push({ role, parts: [{ text: x }] });
  }
  return c;
}
// One model hangs or is busy: the next one is asked too, the first good answer wins. All failed: a pause and again, up to three rounds and about a minute.
let good = null, tries = [];                                            // the model that answered last, and what Google said (shown in the settings)
const tell = (t) => { const w = $('.wait'); if (w) w.textContent = t; };
async function ask() {
  const end = Date.now() + 60000, full = new Set(); let r; tries = [];
  for (const pause of [0, 1500, 4000]) {
    if (pause) { tell('Google занят, пробую ещё раз'); await new Promise((ok) => setTimeout(ok, pause + Math.random() * 500)); }
    const list = MODELS.filter((m) => !full.has(m[0])); if (good && Date.now() - good.t < 6e5) list.sort((x, y) => (y[0] === good.name) - (x[0] === good.name));
    if (!list.length) break;
    r = await race(list, full, end); if (!r.again || Date.now() > end) break;
  }
  return r;
}
function race(list, full, end) {
  return new Promise((done) => {
    const stop = new AbortController(); let i = 0, live = 0, over = false, timer, bad = null;
    const finish = (r) => { over = true; clearTimeout(timer); stop.abort(); done(r); };
    const next = () => {
      clearTimeout(timer); if (over) return;
      if (i >= list.length || Date.now() > end) { if (!live) finish(bad); return; }
      const m = list[i++]; live++; if (live > 1) tell('Google тормозит, спрашиваю ещё одну модель');
      one(m, stop.signal).then((r) => {
        live--; if (over) return;
        if (r.x) good = { name: m[0], t: Date.now() };
        if (r.x || r.stop) return finish(r);
        if (r.full) full.add(m[0]); if (!bad || r.again) bad = r; next();
      });
      timer = setTimeout(next, 4000);
    };
    next();
  });
}
async function one([name, level], signal) {
  const own = new AbortController(), t0 = Date.now(), quit = () => own.abort(), timer = setTimeout(quit, 25000); signal.addEventListener('abort', quit);
  const mark = (w) => tries.push(name.replace('gemini-', '') + ': ' + w + ', ' + ((Date.now() - t0) / 1000).toFixed(1) + ' с');
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${name}:generateContent`, { method: 'POST', signal: own.signal, headers: { 'content-type': 'application/json', 'x-goog-api-key': get('key') }, body: JSON.stringify({ systemInstruction: { parts: [{ text: G(new Date().toLocaleString('ru', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })) }] }, contents: contents(), generationConfig: { maxOutputTokens: 2000, thinkingConfig: { thinkingLevel: level } } }) });
    const j = await r.json(), g = j.error?.message || '';
    if (r.ok) { const x = (j.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('').trim(); mark(x ? 'ответил' : 'пусто'); return x ? { x } : { stop: 1, why: 'Google не дал ему ответить на это. Скажи другими словами.' }; }
    mark(r.status);
    if (/api.?key|credential|unauthenti/i.test(g) || r.status === 401) return { stop: 1, why: 'Google не принял ключ. Скопируй его ещё раз целиком и вставь в настройках.' };
    if (/location|region|country/i.test(g)) return { stop: 1, why: 'Google не даёт этот сервис в твоей стране.' };
    if (r.status === 429) return { full: 1, why: 'Бесплатный лимит на сейчас кончился. Попробуй позже.' };
    if (r.status >= 500) return { again: 1, why: `Google сейчас перегружен (${r.status}). Текст не пропал, нажми «Отправить» через пару минут.` };
    return { full: 1, why: 'Google отвечает: ' + (g.slice(0, 160) || r.status) };
  } catch (e) {
    if (signal.aborted) return {};
    if (e.name === 'AbortError') { mark('молчит'); return { why: 'Слишком долго нет ответа. Попробуй ещё раз.' }; }
    if (e instanceof SyntaxError) { mark('обрыв'); return { again: 1, why: 'Google ответил с ошибкой. Попробуй ещё раз.' }; }
    mark('нет связи'); return { stop: 1, why: 'Нет связи. Проверь интернет.' };
  } finally { clearTimeout(timer); signal.removeEventListener('abort', quit); }
}
const size = () => { text.style.height = ''; text.style.height = Math.min(text.scrollHeight, 150) + 'px'; put('draft', text.value); };
async function send() {
  const x = text.value.trim(); if (!x || busy) return; if (!get('key')) return A.key();
  const my = ++turn, mine = { t: Date.now(), me: 1, x }; busy = true; $('#write button').disabled = true; $('#err').textContent = ''; M.push(mine); save(); text.value = ''; size(); draw();
  const r = await ask(); busy = false; $('#write button').disabled = false;
  if (my !== turn) return draw();                                      // the talk was erased meanwhile
  if (r.x) M.push({ t: Date.now(), x: r.x }); else { M = M.filter((m) => m !== mine); if (!text.value) { text.value = x; size(); } $('#err').textContent = r.why; }
  save(); draw();
}
const newApp = () => window.Phone?.newApp?.() || '';
// new files are here: load them when he is not in the middle of something
let fresh = false; const renew = () => { if (fresh && !busy && !sheet.open && document.activeElement !== text) { put('fresh', '1'); location.reload(); } };
window.phoneUpdated = () => { fresh = true; renew(); }; window.phoneNewApp = () => toast('Есть новая версия. Она в настройках');
sheet.addEventListener('close', renew); text.addEventListener('blur', () => setTimeout(renew, 300)); document.addEventListener('visibilitychange', renew);
const A = {
  start(b) { text.value = START[b.textContent]; size(); text.focus(); text.setSelectionRange(text.value.length, text.value.length); },
  copy(b) { const t = b.previousElementSibling.textContent; if (window.Phone) Phone.copy(t); else navigator.clipboard?.writeText(t); toast('Скопировано'); },
  close: () => sheet.close(),
  menu: () => open(`<h2>Настройки</h2><p>Он помнит последние ${SEND} сообщений. Вся переписка лежит только на этом телефоне, а при ответе уходит в Google.</p>${newApp() ? `<button class="go" data-a="getapp">Скачать версию ${esc(newApp())}</button>` : ''}<button class="go" data-a="key">${get('key') ? 'Сменить ключ' : 'Вставить ключ'}</button><button class="bad" data-a="wipe">Стереть переписку</button><button data-a="close">Закрыть</button>${window.Phone?.version ? `<p class="ver">Версия ${esc(Phone.version())}. Обновляется сам.</p>` : ''}${tries.length ? `<p class="ver">Последний ответ Google:<br>${tries.slice(-8).map(esc).join('<br>')}</p>` : ''}`),
  getapp() { Phone.getApp(); sheet.close(); },
  key: () => open(`<h2>Нужен ключ Google</h2><p>Он бесплатный, вставить надо один раз. Подойдёт и тот, что уже стоит в Prokachka.</p><ol><li>Нажми «Получить ключ» и войди в Google.</li><li>Нажми Create API key и скопируй ключ.</li><li>Вернись сюда и вставь.</li></ol><label for="k">Ключ</label><input id="k" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"><p style="margin-top:12px">Google даёт ключ с 18 лет. На бесплатном тарифе переписку могут читать люди в Google, поэтому пиши без имён, паролей и интимного.</p><button class="go" data-a="savekey">Сохранить ключ</button><button data-a="getkey">Получить ключ</button>${get('key') ? '<button class="bad" data-a="dropkey">Удалить ключ</button>' : ''}<button data-a="close">Закрыть</button>`),
  getkey() { if (window.Phone) Phone.openKey(); else window.open('https://aistudio.google.com/apikey'); },
  savekey() { const v = $('#k').value.trim(); if (!/^[\w.-]{20,}$/.test(v)) return toast('Это не ключ. Скопируй его целиком'); if (!put('key', v)) return toast('Не сохранилось. Проверь память телефона'); sheet.close(); if (text.value.trim()) send(); else toast('Ключ сохранён'); },
  dropkey() { try { localStorage.removeItem('key'); } catch {} sheet.close(); toast('Ключ удалён'); },
  wipe: () => open('<h2>Стереть всю переписку?</h2><p>Он забудет всё, что ты рассказал. Вернуть нельзя.</p><button class="go" data-a="wiped">Стереть переписку</button><button data-a="close">Оставить</button>'),
  wiped() { turn++; M = []; save(); sheet.close(); $('#err').textContent = ''; draw(); toast('Переписка стёрта'); },
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a](b); });
$('#menu').onclick = A.menu; $('#write').onsubmit = (e) => { e.preventDefault(); send(); }; text.oninput = size;
text.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } };
window.onresize = () => { if (M.length) $('#log').scrollTop = 1e9; };
window.phoneBack = () => (sheet.open ? (sheet.close(), true) : false);
text.value = get('draft'); size(); draw();
if (get('fresh')) { put('fresh', ''); toast('Обновился'); }
window.Phone?.alive?.();

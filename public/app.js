const app = document.getElementById('app');
const who = document.getElementById('who');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function api(path, opts = {}) {
  const r = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Erro inesperado.');
  return d;
}
const post = (path, body) => api(path, { method: 'POST', body: JSON.stringify(body || {}) });

/* ---------------- MENUS SUSPENSOS (ACORDEÃO) ---------------- */
function accState() {
  try { return JSON.parse(sessionStorage.getItem('lj-acc') || '{}'); } catch { return {}; }
}
function accIsOpen(id, openDefault) {
  const state = accState();
  return Object.prototype.hasOwnProperty.call(state, id) ? !!state[id] : !!openDefault;
}
window.saveAcc = el => {
  try {
    const state = accState();
    state[el.dataset.acc] = el.open;
    sessionStorage.setItem('lj-acc', JSON.stringify(state));
  } catch { /* sem armazenamento, o menu apenas não persiste */ }
};
function accordion(id, title, summary, body, openDefault = false, sub = false) {
  return `<details class="acc${sub ? ' acc-sub' : ' card'}" data-acc="${id}"${accIsOpen(id, openDefault) ? ' open' : ''} ontoggle="saveAcc(this)">
    <summary><span class="acc-title">${title}</span>${summary ? `<span class="acc-sum">${summary}</span>` : ''}<span class="acc-arrow" aria-hidden="true">▾</span></summary>
    <div class="acc-body">${body}</div></details>`;
}

async function boot() {
  const me = await api('/api/me');
  if (me.role === 'mentor') return mentor();
  if (me.role === 'student') return student();
  who.innerHTML = '';
  app.innerHTML = `
    <div class="card"><h2>Acesso do aluno</h2>
      <p class="muted">Entre só com o seu código de acesso. Sem instalar nada.</p>
      <label>Código de acesso</label><input id="code" placeholder="LJ-XXXXXXXX" autocomplete="off">
      <button id="loginStudent">Entrar</button><p class="err" id="e1"></p></div>
    <div class="card"><h2>Área do mentor</h2>
      <label>Senha do mentor</label><input id="pwd" type="password">
      <button class="dark" id="loginMentor">Entrar como mentor</button><p class="err" id="e2"></p></div>`;
  document.getElementById('loginStudent').onclick = async () => {
    try { await post('/api/student/login', { code: document.getElementById('code').value.trim() }); boot(); }
    catch (e) { document.getElementById('e1').textContent = e.message; }
  };
  document.getElementById('loginMentor').onclick = async () => {
    try { await post('/api/mentor/login', { password: document.getElementById('pwd').value }); boot(); }
    catch (e) { document.getElementById('e2').textContent = e.message; }
  };
}
/* ---------------- GRÁFICOS (HTML/CSS puro) ---------------- */
const pctOf = (hits, total) => total ? Math.round(100 * hits / total) : 0;
const byDate = attempts => [...(attempts || [])].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
function evolutionChart(attempts) {
  const list = byDate(attempts);
  if (!list.length) return '<p class="muted">Entregue um simulado para ver sua evolução em gráfico.</p>';
  return `<div class="chart-wrap" role="img" aria-label="Gráfico de evolução do aproveitamento por simulado">
    <h3 class="chart-title">Evolução por simulado</h3>
    <div class="chart-cols">${list.map((a, i) => {
      const pct = pctOf(a.hits, a.total);
      const date = new Date(a.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      return `<div class="chart-col" title="${esc(a.examTitle)} — ${a.hits}/${a.total} (${pct}%)">
        <span class="chart-pct">${pct}%</span>
        <div class="chart-track"><div class="chart-bar${i === list.length - 1 ? ' latest' : ''}" style="height:${Math.max(pct, 2)}%"></div></div>
        <span class="chart-label">${esc(a.examTitle)}</span>
        <span class="chart-date">${date} · ${a.hits}/${a.total}</span>
      </div>`;
    }).join('')}</div>
    <p class="muted chart-note">Barra preta = simulado mais recente.</p></div>`;
}
function subjectTotals(attempts) {
  const totals = {};
  for (const a of attempts || []) {
    const src = a.bySubject && Object.keys(a.bySubject).length ? a.bySubject : null;
    if (src) {
      for (const [subject, v] of Object.entries(src)) {
        totals[subject] = totals[subject] || { hits: 0, total: 0 };
        totals[subject].hits += v.hits || 0; totals[subject].total += v.total || 0;
      }
    } else {
      for (const i of a.items || []) {
        totals[i.subject || 'Geral'] = totals[i.subject || 'Geral'] || { hits: 0, total: 0 };
        totals[i.subject || 'Geral'].total++; if (i.hit) totals[i.subject || 'Geral'].hits++;
      }
    }
  }
  return Object.entries(totals).map(([subject, v]) => ({ subject, ...v, pct: pctOf(v.hits, v.total) }))
    .sort((a, b) => a.pct - b.pct || a.subject.localeCompare(b.subject, 'pt-BR'));
}
function subjectChart(attempts) {
  const rows = subjectTotals(attempts);
  if (!rows.length) return '';
  return `<div class="chart-wrap" role="img" aria-label="Gráfico de desempenho por disciplina">
    <h3 class="chart-title">Desempenho por disciplina</h3>
    ${rows.map(r => `<div class="hbar-row">
      <div class="hbar-head"><span>${esc(r.subject)}</span><b>${r.pct}%</b><span class="muted">${r.hits}/${r.total}</span></div>
      <div class="hbar-track"><div class="hbar-fill${r.pct < 50 ? ' weak' : ''}" style="width:${Math.max(r.pct, 2)}%"></div></div>
    </div>`).join('')}
    <p class="muted chart-note">Da menor para a maior: comece a revisão pelas disciplinas do topo.</p></div>`;
}
function performanceCharts(attempts) { return evolutionChart(attempts) + subjectChart(attempts); }

/* ---------------- METAS: LEI SECA E REVISÕES ---------------- */
const fmtDate = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR') : 'sem prazo';
function goalsCardStudent(goals) {
  const list = goals || [];
  const done = list.filter(g => g.done).length;
  const overdue = list.filter(g => g.overdue);
  const pending = list.filter(g => !g.done);
  const pct = list.length ? Math.round(100 * done / list.length) : 0;
  return accordion('aluno-metas', 'Metas da semana — lei seca e revisões',
    list.length ? `${done}/${list.length} cumprida(s) · ${pct}%${overdue.length ? ` · ${overdue.length} atrasada(s)` : ''}` : 'nenhuma meta',
    `${list.length ? `<p><b>${done}/${list.length}</b> meta(s) cumprida(s) · <b>${pct}%</b>${overdue.length ? ` · <span class="goal-late-text">${overdue.length} atrasada(s)</span>` : ''}</p>
    <div class="hbar-track"><div class="hbar-fill" style="width:${Math.max(pct, 2)}%"></div></div>
    ${pending.length ? `<p class="muted">Falta cumprir: ${pending.map(g => esc(g.title)).join(' · ')}</p>` : '<p class="ok">Todas as metas cumpridas. Constância, guerreiro!</p>'}
    ${list.map(g => `<div class="goal${g.overdue ? ' overdue' : ''}${g.done ? ' done' : ''}">
      <p><span class="goal-badge">${esc(g.type)}</span> <b>${esc(g.title)}</b>${g.overdue ? ' <span class="goal-late">ATRASADA</span>' : ''}${g.done ? ' <span class="ok">✓ cumprida</span>' : ''}</p>
      ${g.description ? `<p>${esc(g.description)}</p>` : ''}
      <p class="muted">Prazo: ${fmtDate(g.dueDate)}</p>
      <button class="${g.done ? 'ghost' : ''}" onclick="toggleGoal('${g.id}', ${g.done ? 'false' : 'true'})">${g.done ? 'Desmarcar' : 'Marcar cumprida'}</button>
    </div>`).join('')}` : '<p class="muted">Nenhuma meta lançada ainda. O mentor lança as metas de lei seca e revisões da semana aqui.</p>'}`);
}
window.toggleGoal = async (goalId, done) => {
  try { await post(`/api/student/goals/${goalId}/toggle`, { done }); student(); }
  catch (e) { alert(e.message); }
};
function studentGoalSummary(goals, student) {
  const mine = (goals || []).filter(g => !g.mentoriaId || g.mentoriaId === student.mentoriaId);
  const done = mine.filter(g => g.doneBy && g.doneBy[student.id]).length;
  const late = mine.filter(g => g.overdue && !(g.doneBy && g.doneBy[student.id])).length;
  return { total: mine.length, done, late, pct: mine.length ? Math.round(100 * done / mine.length) : null };
}

/* ---------------- CRONOGRAMAS SEMANAIS ---------------- */
const SCHED_DAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const SCHED_TYPES = ['Lei seca', 'Questões comentadas', 'Revisão', 'Simulado', 'Teoria', 'Outra'];
const dayOpts = sel => SCHED_DAYS.map(d => `<option${d === sel ? ' selected' : ''}>${d}</option>`).join('');
const typeOpts = sel => SCHED_TYPES.map(t => `<option${t === sel ? ' selected' : ''}>${t}</option>`).join('');
// Agrupa itens na ordem recebida: por data quando houver (Semana Zero começa
// no sábado), senão por dia da semana, segunda a domingo.
function schedGroups(sc) {
  const groups = [];
  for (const i of (sc.items || [])) {
    const key = i.date || i.day;
    let g = groups.find(x => x.key === key);
    if (!g) {
      const label = i.date ? `${i.day}, ${i.date.slice(8, 10)}/${i.date.slice(5, 7)}/${i.date.slice(0, 4)}` : i.day;
      g = { key, label, items: [] }; groups.push(g);
    }
    g.items.push(i);
  }
  if (!(sc.items || []).some(i => i.date)) {
    groups.sort((a, b) => SCHED_DAYS.indexOf(a.key) - SCHED_DAYS.indexOf(b.key));
  }
  return groups;
}
function schedulesCardStudent(schedules) {
  const list = schedules || [];
  if (!list.length) return accordion('aluno-cronogramas', 'Cronograma semanal', 'nenhum cronograma',
    '<p class="muted">Nenhum cronograma lançado ainda. O mentor consigna aqui o cronograma da semana para você acompanhar e marcar o que cumpriu.</p>');
  const latest = list[list.length - 1];
  const body = list.map((sc, idx) => accordion('aluno-crono-' + sc.id,
    esc(sc.title), `${sc.doneCount}/${sc.totalItems} · ${sc.pct}%`,
    `<p><b>${sc.doneCount}/${sc.totalItems}</b> item(ns) cumprido(s) · <b>${sc.pct}%</b> da semana</p>
    <div class="hbar-track"><div class="hbar-fill" style="width:${Math.max(sc.pct, 2)}%"></div></div>
    ${sc.totalItems && sc.doneCount === sc.totalItems ? '<p class="ok">Semana completa. Constância, guerreiro!</p>' : ''}
    ${schedGroups(sc).map(g => {
      return `<h3 class="sched-day">${esc(g.label)}</h3>${g.items.map(i => `<div class="sched-item${i.done ? ' done' : ''}">
        <p><span class="goal-badge">${esc(i.type)}</span> <b>${esc(i.content)}</b>${i.time ? ` <span class="muted">· ${esc(i.time)}</span>` : ''}${i.done ? ' <span class="ok">✓ cumprido</span>' : ''}</p>
        <button class="${i.done ? 'ghost' : ''}" onclick="toggleSchedItem('${sc.id}','${i.id}',${i.done ? 'false' : 'true'})">${i.done ? 'Desmarcar' : 'Marcar cumprido'}</button>
      </div>`).join('')}`;
    }).join('') || '<p class="muted">Cronograma sem itens ainda.</p>'}`,
    idx === list.length - 1, true)).join('');
  return accordion('aluno-cronogramas', 'Cronogramas semanais',
    `${list.length} cronograma(s) · atual ${latest.pct}%`, body, true);
}
window.toggleSchedItem = async (scheduleId, itemId, done) => {
  try { await post(`/api/student/schedules/${scheduleId}/items/${itemId}/toggle`, { done }); student(); }
  catch (e) { alert(e.message); }
};
function studentScheduleSummary(schedules, student) {
  const mine = (schedules || []).filter(sc => !sc.mentoriaId || sc.mentoriaId === student.mentoriaId);
  let done = 0, total = 0;
  for (const sc of mine) {
    const p = (sc.studentProgress || []).find(x => x.id === student.id);
    if (p) { done += p.done; total += p.total; }
  }
  return { total, done, pct: total ? Math.round(100 * done / total) : null };
}

/* ---------------- MATERIAIS DE LEI SECA E RESUMOS ---------------- */
const fmtSize = n => n ? (n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB') : '';
function materialsCardStudent(materials) {
  const list = materials || [];
  return accordion('aluno-materiais', 'Materiais de lei seca e resumos para revisão',
    list.length ? `${list.length} material(is) para baixar` : 'nenhum material',
    `${list.length ? list.map(m => `<div class="sched-item">
      <p><span class="goal-badge">${esc(m.type)}</span> <b>${esc(m.title)}</b>${m.size ? ` <span class="muted">· ${fmtSize(m.size)}</span>` : ''}</p>
      <p>📄 <a href="/api/materials/${m.id}">Baixar ${esc(m.name)}</a></p>
    </div>`).join('') : '<p class="muted">Nenhum material lançado ainda. O mentor coloca aqui os PDFs de lei seca e os resumos para revisão.</p>'}`);
}
/* ---------------- FICHA, CONSTÂNCIA, TREINO E ERROS ---------------- */
const REASON_OPTS = sel => `<option value="">Classificar motivo do erro</option>` +
  ['conteúdo', 'leitura', 'palavra trocada', 'outro'].map(r => `<option value="${r}"${r === sel ? ' selected' : ''}>${r}</option>`).join('');
function profileCardStudent(profile) {
  const pf = profile || {};
  const filled = [pf.hoursPerDay, pf.studyDays, pf.subjectGoals].filter(Boolean).length;
  return accordion('aluno-ficha', 'Minha ficha da semana zero',
    filled ? `${pf.hoursPerDay ? pf.hoursPerDay + ' por dia' : 'ficha preenchida'}` : 'aguardando preenchimento do mentor',
    `<p><b>Horas de estudo por dia:</b> ${esc(pf.hoursPerDay || 'a definir com o mentor')}</p>
     <p><b>Dias de estudo na semana:</b> ${esc(pf.studyDays || 'a definir com o mentor')}</p>
     <p><b>Meta de acertos por disciplina:</b> ${esc(pf.subjectGoals || 'a definir com o mentor')}</p>
     <p class="muted">Esta ficha nasce na semana zero e guia o cronograma, as metas e a cobrança semanal.</p>`);
}
function checkinCardStudent(checkin) {
  const c = checkin || { week: [], daysStudied: 0, totalHours: 0, totalQuestions: 0, todayEntry: null };
  const dayNames = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
  return accordion('aluno-constancia', 'Constância — check diário',
    `${c.daysStudied} dia(s) estudado(s) na semana · ${c.totalHours}h · ${c.totalQuestions} questões`,
    `<p>Semana atual: <b>${c.daysStudied} dia(s) estudado(s)</b> · <b>${c.totalHours} hora(s)</b> · <b>${c.totalQuestions} questão(ões)</b></p>
     <div class="checkin-week">${(c.week || []).map((d, i) => `<div class="checkin-day${d.launched ? ' done' : ''}${d.date === c.today ? ' today' : ''}">
       <b>${dayNames[i].slice(0, 3)}</b><span>${d.launched ? `${d.hours}h · ${d.questions}q` : '—'}</span></div>`).join('')}</div>
     <label>Horas estudadas hoje</label><input id="ckHours" type="number" min="0" max="24" step="0.5" value="${c.todayEntry ? c.todayEntry.hours : ''}" placeholder="Ex.: 3">
     <label>Questões feitas hoje</label><input id="ckQuestions" type="number" min="0" step="1" value="${c.todayEntry ? c.todayEntry.questions : ''}" placeholder="Ex.: 40">
     <button id="saveCheckin">${c.todayEntry ? 'Corrigir o lançamento de hoje' : 'Lançar o estudo de hoje'}</button>
     <p class="msg" id="ckMsg"></p>`, true);
}
function trainingsCardStudent(trainings, attempts) {
  const list = trainings || [];
  const doneIds = new Set((attempts || []).filter(a => a.kind === 'treino').map(a => a.examId));
  return accordion('aluno-treinos', 'Treino diário de questões comentadas',
    list.length ? `${list.length} bloco(s) · ${list.filter(t => doneIds.has(t.id)).length} entregue(s)` : 'nenhum bloco',
    `<p class="muted">Questões comentadas todos os dias: responda marcando certeza, dúvida ou chute. O comentário aparece depois da entrega.</p>
     ${list.map(t => accordion('aluno-treino-' + t.id, esc(t.title),
       `${t.questions.length} questão(ões)${doneIds.has(t.id) ? ' · entregue' : ''}`,
       `<p class="muted">${t.questions.length} questão(ões) comentada(s)</p>
        <button onclick="answerTraining('${t.id}')">${doneIds.has(t.id) ? 'Refazer o treino' : 'Responder o treino'}</button>`,
       false, true)).join('') || '<p class="muted">Nenhum treino lançado ainda. O mentor lança o bloco do dia aqui.</p>'}`);
}
function errorNotebookBody(nb, owner) {
  const book = nb || { items: [], recurrentThemes: [] };
  if (!book.items.length) return '<p class="muted">Nada aqui ainda. Erro, dúvida e chute caem neste caderno para revisão.</p>';
  const recurrent = book.recurrentThemes.length
    ? `<div class="goal overdue"><p><b>Errou 2 vezes ou mais — volta na semana seguinte:</b></p>
       ${book.recurrentThemes.map(r => `<p><span class="goal-late">${r.misses}x</span> <b>${esc(r.theme)}</b></p>`).join('')}</div>` : '';
  const rows = book.items.map(i => `<div class="sched-item${i.recurrent ? ' recurrent' : ''}">
    <p><b>${esc(i.theme)}</b> <span class="muted">· ${esc(i.subject)} · ${esc(i.examTitle)} · questão ${i.n}</span>
    ${i.recurrent ? ` <span class="goal-late">errou ${i.themeMisses}x</span>` : ''}</p>
    <p>Sua letra: <b>${esc(i.letter || '—')}</b> · Correta: <b>${esc(i.correct)}</b> · Marcação: ${esc(i.confidence === 'duvida' ? 'dúvida' : i.confidence)}${i.hit ? ' · <span class="ok">acertou</span>' : ''}</p>
    ${i.explanation ? `<p class="muted">${esc(i.explanation)}</p>` : ''}
    <label>Motivo do erro</label>
    <select id="err-reason-${owner}-${i.attemptId}-${i.n}">${REASON_OPTS(i.reason)}</select>
    <button class="ghost" onclick="saveErrorReason('${owner}','${i.attemptId}',${i.n})">Salvar motivo</button>
  </div>`).join('');
  return recurrent + rows;
}
window.saveErrorReason = async (owner, attemptId, n) => {
  const sel = document.getElementById(`err-reason-${owner}-${attemptId}-${n}`);
  try {
    if (owner === 'aluno') await post('/api/student/errors/reason', { attemptId, n, reason: sel.value });
    else await post(`/api/mentor/students/${owner}/errors/reason`, { attemptId, n, reason: sel.value });
    window._flash = 'Motivo do erro salvo no caderno de erros.';
    boot();
  } catch (e) { alert(e.message); }
};
function headerWho(text) {
  who.innerHTML = `<span>${esc(text)}</span> <button class="ghost" id="out">Sair</button>`;
  document.getElementById('out').onclick = async () => { await post('/api/logout'); boot(); };
}

/* ---------------- ALUNO ---------------- */
async function student() {
  const st = await api('/api/student/state');
  headerWho(`Olá, ${st.name}${st.mentoria ? ' · ' + st.mentoria : ''}`);
  const avg = st.attempts.length ? Math.round(100 * st.attempts.reduce((a, x) => a + x.hits, 0) / st.attempts.reduce((a, x) => a + x.total, 0)) : 0;
  const flash = window._flash; window._flash = '';
  app.innerHTML = `${flash ? `<div class="card flash-ok">${esc(flash)}</div>` : ''}
    <div class="card"><h2>Meu desempenho</h2>
      <p>${st.attempts.length} simulado(s) entregue(s) · aproveitamento médio <b>${avg}%</b></p>
      ${performanceCharts(st.attempts)}
      ${byDate(st.attempts).map(a => `<p>${esc(a.examTitle)} — <b>${a.hits}/${a.total}</b> (${pctOf(a.hits, a.total)}% · ${new Date(a.createdAt).toLocaleDateString('pt-BR')})</p>`).join('') || '<p class="muted">Nenhum simulado entregue ainda.</p>'}</div>
    ${profileCardStudent(st.profile)}
    ${checkinCardStudent(st.checkin)}
    ${schedulesCardStudent(st.schedules)}
    ${goalsCardStudent(st.goals)}
    ${trainingsCardStudent(st.trainings, st.attempts)}
    ${materialsCardStudent(st.materials)}
    ${accordion('aluno-simulados', 'Simulados da mentoria',
      st.exams.length ? `${st.exams.length} simulado(s) · ${st.attempts.length} entregue(s)` : 'nenhum simulado',
      `<p class="muted">Responda no tempo da banca, sem pausar, marcando certeza, dúvida ou chute. O gabarito comentado aparece depois da entrega.</p>
    ${st.exams.map(e => accordion('aluno-simulado-' + e.id, esc(e.title),
      `${e.totalQuestions} questão(ões) · ${e.minutes}min${e.keyReleased ? '' : ' · gabarito não liberado'}`,
      `
      <p class="muted">${e.totalQuestions} questão(ões) · tempo ${e.minutes}min</p>
      ${e.discursive ? `<div class="sched-item"><p><b>Prova discursiva</b> · até ${e.discursive.lines} linhas · ${e.discursive.points} pontos</p><p style="white-space:pre-line">${esc(e.discursive.prompt)}</p></div>` : ''}
      ${(e.materials || []).map(m => `<p>📄 <a href="/api/materials/${m.id}">${esc(m.kind)} — ${esc(m.name)}</a></p>`).join('')}
      <div class="row">
        <button ${e.keyReleased ? '' : 'disabled style="opacity:.45"'} onclick="markKey('${e.id}')">Marcar gabarito</button>
        ${e.questions.length ? `<button class="ghost" onclick="answerOnline('${e.id}')">Responder na plataforma</button>` : ''}
      </div>
      ${e.keyReleased ? '' : '<p class="muted">O gabarito para marcação ainda não foi liberado pelo mentor.</p>'}`,
      false, true)).join('') || '<p class="muted">Nenhum simulado liberado ainda.</p>'}`)}
    ${accordion('aluno-erros', 'Caderno de erros',
      st.errorNotebook && st.errorNotebook.items.length
        ? `${st.errorNotebook.items.length} item(ns) para revisar${st.errorNotebook.recurrentThemes.length ? ` · ${st.errorNotebook.recurrentThemes.length} tema(s) reincidente(s)` : ''}`
        : 'nada para revisar',
      errorNotebookBody(st.errorNotebook, 'aluno'))}`;
  window._exams = st.exams;
  window._trainings = st.trainings || [];
  const ckBtn = document.getElementById('saveCheckin');
  if (ckBtn) ckBtn.onclick = async () => {
    const msg = (text, ok) => { const el = document.getElementById('ckMsg'); el.textContent = text; el.className = 'msg ' + (ok ? 'ok' : 'err'); };
    try {
      await post('/api/student/checkin', {
        hours: document.getElementById('ckHours').value,
        questions: document.getElementById('ckQuestions').value,
      });
      window._flash = 'Check diário lançado. Constância registrada, guerreiro!';
      student();
    } catch (e) { msg('Não foi possível lançar: ' + e.message, false); }
  };
}
function markGrid(total, letters, onSubmit, labels) {
  const answers = Array.from({ length: total }, (_, i) => ({ n: i + 1, letter: '', confidence: 'certeza' }));
  app.innerHTML = `<div class="card"><h2>${labels.title}</h2><p class="muted">${labels.help}</p>
    ${answers.map((a, i) => `<div class="qrow"><b>Q${a.n}</b>
      ${letters.split('').map(L => `<button class="letter" data-i="${i}" data-l="${L}">${L}</button>`).join('')}
      ${['certeza', 'duvida', 'chute'].map(c => `<button class="conf ${c === 'certeza' ? 'on' : ''}" data-i="${i}" data-c="${c}">${c === 'duvida' ? 'dúvida' : c}</button>`).join('')}
    </div>`).join('')}
    <p style="margin-top:16px"><button id="send">Entregar e corrigir</button> <button class="ghost" onclick="boot()">Voltar</button></p>
    <div id="result"></div></div>`;
  app.querySelectorAll('.letter').forEach(b => b.onclick = () => {
    answers[b.dataset.i].letter = b.dataset.l;
    app.querySelectorAll(`.letter[data-i="${b.dataset.i}"]`).forEach(x => x.classList.toggle('on', x === b));
  });
  app.querySelectorAll('.conf').forEach(b => b.onclick = () => {
    answers[b.dataset.i].confidence = b.dataset.c;
    app.querySelectorAll(`.conf[data-i="${b.dataset.i}"]`).forEach(x => x.classList.toggle('on', x === b));
  });
  document.getElementById('send').onclick = () => onSubmit(answers);
}
function showResult(a) {
  const commented = (a.items || []).filter(i => i.explanation || i.origin);
  document.getElementById('result').innerHTML = `<h3>Resultado: ${a.hits}/${a.total} (${pctOf(a.hits, a.total)}%)</h3>
    ${subjectChart([a])}
    <table><tr><th>Matéria</th><th>Acertos</th></tr>
    ${Object.entries(a.bySubject).map(([s, v]) => `<tr><td>${esc(s)}</td><td>${v.hits}/${v.total}</td></tr>`).join('')}</table>
    ${commented.length ? `<h3>Comentário das questões</h3>${commented.map(i => `<div class="sched-item">
      <p><b>Questão ${i.n}</b> · ${esc(i.theme || i.subject)}${i.origin ? ` <span class="muted">· ${esc(i.origin)}${i.originType ? ' · questão ' + esc(i.originType) : ''}</span>` : ''}
      <br>Sua letra: <b>${esc(i.letter || '—')}</b> · Correta: <b>${esc(i.correct)}</b> ${i.hit ? '<span class="ok">✓</span>' : '<span class="goal-late-text">✗</span>'}</p>
      ${i.explanation ? `<p>${esc(i.explanation)}</p>` : ''}
    </div>`).join('')}` : ''}
    <p class="muted">Erro, dúvida e chute foram para o seu caderno de erros. Classifique o motivo de cada erro por lá.</p>
    <button onclick="boot()">Voltar</button>`;
}
window.answerTraining = trainingId => {
  const t = (window._trainings || []).find(x => x.id === trainingId);
  if (!t) return alert('Treino não encontrado. Recarregue a página.');
  const answers = t.questions.map(q => ({ questionId: q.id, letter: '', confidence: 'certeza' }));
  app.innerHTML = `<div class="card"><h2>${esc(t.title)}</h2>
    <p class="muted">Marque a letra e se foi certeza, dúvida ou chute. O comentário aparece depois da entrega.</p>
    ${t.questions.map((q, i) => `<div style="border-bottom:1px solid #f0e8dc;padding:14px 0"><p><b>Q${i + 1}</b> · ${esc(q.subject)}${q.theme && q.theme !== q.subject ? ` · ${esc(q.theme)}` : ''}${q.origin ? ` <span class="muted">· ${esc(q.origin)}${q.originType ? ' · questão ' + esc(q.originType) : ''}</span>` : ''}</p><p>${esc(q.statement)}</p>
      ${q.options.map((o, j) => `<p><button class="letter" data-i="${i}" data-l="${'ABCDE'[j]}">${'ABCDE'[j]}</button> ${esc(o)}</p>`).join('')}
      ${['certeza', 'duvida', 'chute'].map(c => `<button class="conf ${c === 'certeza' ? 'on' : ''}" data-i="${i}" data-c="${c}">${c === 'duvida' ? 'dúvida' : c}</button>`).join(' ')}
    </div>`).join('')}
    <p style="margin-top:16px"><button id="send">Entregar e ver o comentário</button> <button class="ghost" onclick="boot()">Voltar</button></p><div id="result"></div></div>`;
  app.querySelectorAll('.letter').forEach(b => b.onclick = () => { answers[b.dataset.i].letter = b.dataset.l; app.querySelectorAll(`.letter[data-i="${b.dataset.i}"]`).forEach(x => x.classList.toggle('on', x === b)); });
  app.querySelectorAll('.conf').forEach(b => b.onclick = () => { answers[b.dataset.i].confidence = b.dataset.c; app.querySelectorAll(`.conf[data-i="${b.dataset.i}"]`).forEach(x => x.classList.toggle('on', x === b)); });
  document.getElementById('send').onclick = async () => {
    try { showResult(await post(`/api/student/trainings/${trainingId}/submit`, { answers })); }
    catch (err) { alert(err.message); }
  };
};
window.markKey = examId => {
  const e = window._exams.find(x => x.id === examId);
  markGrid(e.totalQuestions, e.alternatives, async answers => {
    try { showResult(await post(`/api/student/exams/${examId}/submit`, { type: 'gabarito', answers })); }
    catch (err) { alert(err.message); }
  }, { title: 'Marcar gabarito — ' + e.title, help: 'Marque a letra de cada questão e se foi certeza, dúvida ou chute. Essa marcação é obrigatória para medir seu desempenho.' });
};
window.answerOnline = examId => {
  const e = window._exams.find(x => x.id === examId);
  const answers = e.questions.map(q => ({ questionId: q.id, letter: '', confidence: 'certeza' }));
  app.innerHTML = `<div class="card"><h2>${esc(e.title)}</h2>
    ${e.questions.map((q, i) => `<div style="border-bottom:1px solid #f0e8dc;padding:14px 0"><p><b>Q${i + 1}</b> · ${esc(q.subject)}${q.level ? ` · nível ${esc(q.level)}` : ''}</p><p style="white-space:pre-line">${esc(q.statement)}</p>
      ${q.options.map((o, j) => `<p><button class="letter" data-i="${i}" data-l="${'ABCDE'[j]}">${'ABCDE'[j]}</button> ${esc(o)}</p>`).join('')}
      ${['certeza', 'duvida', 'chute'].map(c => `<button class="conf ${c === 'certeza' ? 'on' : ''}" data-i="${i}" data-c="${c}">${c === 'duvida' ? 'dúvida' : c}</button>`).join(' ')}
    </div>`).join('')}
    <p style="margin-top:16px"><button id="send">Entregar e corrigir</button> <button class="ghost" onclick="boot()">Voltar</button></p><div id="result"></div></div>`;
  app.querySelectorAll('.letter').forEach(b => b.onclick = () => { answers[b.dataset.i].letter = b.dataset.l; app.querySelectorAll(`.letter[data-i="${b.dataset.i}"]`).forEach(x => x.classList.toggle('on', x === b)); });
  app.querySelectorAll('.conf').forEach(b => b.onclick = () => { answers[b.dataset.i].confidence = b.dataset.c; app.querySelectorAll(`.conf[data-i="${b.dataset.i}"]`).forEach(x => x.classList.toggle('on', x === b)); });
  document.getElementById('send').onclick = async () => {
    try { showResult(await post(`/api/student/exams/${examId}/submit`, { type: 'plataforma', answers })); }
    catch (err) { alert(err.message); }
  };
};

/* ---------------- MENTOR ---------------- */
async function mentor() {
  const st = await api('/api/mentor/state');
  headerWho('Área do mentor');
  const mentOpts = st.mentorias.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join('');
  const flash = window._flash; window._flash = '';
  app.innerHTML = `${flash ? `<div class="card flash-ok">${esc(flash)}</div>` : ''}
  <div class="card"><h2>Painel</h2><p>${st.students.length} aluno(s) · ${st.exams.length} simulado(s) · ${st.attempts.length} entrega(s)</p>
    ${(() => { const active = st.students.filter(s => s.active);
      const noToday = active.filter(s => s.checkin && s.checkin.missingToday);
      const noYesterday = active.filter(s => s.checkin && s.checkin.missingYesterday);
      return active.length ? `<p><b>Constância:</b> ${noToday.length ? `<span class="goal-late-text">sem check hoje:</span> ${noToday.map(s => esc(s.name)).join(', ')}` : '<span class="ok">todos lançaram o check de hoje.</span>'}
      ${noYesterday.length ? `<br><span class="goal-late-text">Sem check ontem, cobrar:</span> ${noYesterday.map(s => esc(s.name)).join(', ')}` : ''}</p>` : ''; })()}
    ${st.attempts.slice(-8).reverse().map(a => { const s = st.students.find(x => x.id === a.studentId); return `<p>${esc(s ? s.name : 'Aluno')} — ${esc(a.examTitle)}: <b>${a.hits}/${a.total}</b></p>`; }).join('')}</div>

  ${accordion('mentor-mentorias', 'Mentorias por concurso', `${st.mentorias.length} mentoria(s)`,
    `${st.mentorias.map(m => `<p><b>${esc(m.name)}</b> · ${esc(m.banca)} · prova ${esc(m.examDate)}</p>`).join('')}
    ${accordion('mentor-nova-mentoria', 'Nova mentoria', '', `
    <label>Nome da nova mentoria</label><input id="mName" placeholder="Mentoria PPPE">
    <label>Banca</label><input id="mBanca"><label>Data da prova</label><input id="mDate" type="date">
    <button id="addMentoria">Criar mentoria</button>`, false, true)}`)}

  ${accordion('mentor-alunos', 'Alunos', `${st.students.length} aluno(s)`,
    `${st.students.map(s => { const mine = st.attempts.filter(a => a.studentId === s.id); const avg = mine.length ? pctOf(mine.reduce((x, a) => x + a.hits, 0), mine.reduce((x, a) => x + a.total, 0)) : null; return `<div style="border-bottom:1px solid #f0e8dc;padding:10px 0"><p><b>${esc(s.name)}</b> · ${esc((st.mentorias.find(m => m.id === s.mentoriaId) || {}).name || '')} ${s.active ? '' : '(acesso revogado)'}${avg === null ? '' : ` · média <b>${avg}%</b> em ${mine.length} entrega(s)`}${(() => { const gs = studentGoalSummary(st.goals, s); return gs.total ? ` · metas <b>${gs.pct}%</b> (${gs.done}/${gs.total})${gs.late ? ` · <span class="goal-late-text">${gs.late} atrasada(s)</span>` : ''}` : ''; })()}${(() => { const ss = studentScheduleSummary(st.schedules, s); return ss.total ? ` · cronograma <b>${ss.pct}%</b> (${ss.done}/${ss.total})` : ''; })()}
      <br>Constância na semana: <b>${s.checkin ? s.checkin.daysStudied : 0} dia(s)</b> · ${s.checkin ? s.checkin.totalHours : 0}h · ${s.checkin ? s.checkin.totalQuestions : 0} questões${s.checkin && s.checkin.missingToday ? ' · <span class="goal-late-text">sem check hoje</span>' : ''}
      <br><button class="ghost" onclick="newCode('${s.id}')">Novo código</button>
      <button class="ghost" onclick="revoke('${s.id}')">Revogar</button></p>
      ${accordion('mentor-ficha-' + s.id, 'Ficha da semana zero', s.profile && s.profile.hoursPerDay ? esc(s.profile.hoursPerDay) + ' por dia' : 'a preencher', `
        <label>Horas de estudo por dia</label><input id="pf-hours-${s.id}" value="${esc((s.profile || {}).hoursPerDay || '')}" placeholder="Ex.: 3 horas">
        <label>Dias de estudo na semana</label><input id="pf-days-${s.id}" value="${esc((s.profile || {}).studyDays || '')}" placeholder="Ex.: segunda a sábado">
        <label>Meta de acertos por disciplina</label><textarea id="pf-goals-${s.id}" rows="2" placeholder="Ex.: Português 12/15; Específicos 32/40">${esc((s.profile || {}).subjectGoals || '')}</textarea>
        <button onclick="saveProfile('${s.id}')">Salvar ficha</button>`, false, true)}
      ${accordion('mentor-erros-' + s.id, 'Caderno de erros', s.errorNotebook && s.errorNotebook.items.length ? s.errorNotebook.items.length + ' item(ns)' + (s.errorNotebook.recurrentThemes.length ? ' · ' + s.errorNotebook.recurrentThemes.length + ' tema(s) reincidente(s)' : '') : 'nada para revisar',
        errorNotebookBody(s.errorNotebook, s.id), false, true)}
      <details><summary>Desempenho em gráfico</summary>${mine.length ? performanceCharts(mine) : '<p class="muted">Nenhuma entrega ainda.</p>'}</details></div>`; }).join('') || '<p class="muted">Nenhum aluno ainda.</p>'}
    <div id="codeOut"></div>
    ${accordion('mentor-novo-aluno', 'Novo aluno', '', `
    <label>Nome do aluno</label><input id="sName">
    <label>Mentoria</label><select id="sMentoria">${mentOpts}</select>
    <label>Horas de estudo por dia (ficha da semana zero)</label><input id="sHours" placeholder="Ex.: 3 horas">
    <label>Dias de estudo na semana</label><input id="sDays" placeholder="Ex.: segunda a sábado">
    <label>Meta de acertos por disciplina</label><textarea id="sGoals" rows="2" placeholder="Ex.: Português 12/15; Específicos 32/40"></textarea>
    <button id="addStudent">Cadastrar aluno e gerar código</button>`, false, true)}`)}

  ${accordion('mentor-metas', 'Metas da semana — lei seca e revisões', `${(st.goals || []).length} meta(s)`,
    `${(st.goals || []).map(g => `<div class="goal${g.overdue && g.pendingNames.length ? ' overdue' : ''}">
      <p><span class="goal-badge">${esc(g.type)}</span> <b>${esc(g.title)}</b>
      <span class="muted">${esc(g.mentoriaId ? ((st.mentorias.find(m => m.id === g.mentoriaId) || {}).name || '') : 'Todas as mentorias')} · prazo ${fmtDate(g.dueDate)}</span></p>
      ${g.description ? `<p>${esc(g.description)}</p>` : ''}
      <p>Cumpriram: <b>${g.doneCount}/${g.totalStudents}</b>${g.totalStudents ? ` (${Math.round(100 * g.doneCount / g.totalStudents)}%)` : ''}
      ${g.overdueNames.length ? `<br><span class="goal-late-text">Atrasados, cobrar:</span> ${g.overdueNames.map(esc).join(', ')}` : (g.pendingNames.length ? `<br><span class="muted">Ainda faltam:</span> ${g.pendingNames.map(esc).join(', ')}` : (g.totalStudents ? '<br><span class="ok">Todos cumpriram.</span>' : ''))}</p>
      <button class="ghost" onclick="deleteGoal('${g.id}')">Excluir meta</button>
    </div>`).join('') || '<p class="muted">Nenhuma meta lançada ainda.</p>'}
    ${accordion('mentor-nova-meta', 'Nova meta', '', `
    <label>Título da meta</label><input id="gTitle" placeholder="Lei seca da semana">
    <label>Tipo</label><select id="gType"><option>Lei seca</option><option>Revisão 24h</option><option>Revisão 7d</option><option>Revisão 30d</option><option>Outra</option></select>
    <label>Mentoria</label><select id="gMentoria"><option value="">Todas</option>${mentOpts}</select>
    <label>Descrição / artigos</label><textarea id="gDesc" rows="2" placeholder="Ex.: arts. 5º e 144 da CF/88, leitura diária com bizu"></textarea>
    <label>Prazo</label><input id="gDue" type="date">
    <label class="check-line"><input type="checkbox" id="gRevisions" checked> Gerar revisões automáticas 24h, 7d e 30d a partir do prazo</label>
    <button id="addGoal">Lançar meta</button>
    <p class="msg" id="gMsg"></p>`, false, true)}`)}

  ${accordion('mentor-cronogramas', 'Cronogramas semanais', `${(st.schedules || []).length} cronograma(s)`,
    `${(st.schedules || []).map(sc => accordion('mentor-crono-' + sc.id, esc(sc.title),
      `${sc.totalItems} item(ns) · ${sc.totalStudents} aluno(s)`,
      `<p class="muted">${esc(sc.mentoriaId ? ((st.mentorias.find(m => m.id === sc.mentoriaId) || {}).name || '') : 'Todas as mentorias')}</p>
      ${sc.studentProgress.length ? `<p class="muted">Por aluno: ${sc.studentProgress.map(p => `${esc(p.name)} <b>${p.pct}%</b> (${p.done}/${p.total})`).join(' · ')}</p>` : ''}
      ${schedGroups(sc).map(g => {
        return `<h3 class="sched-day">${esc(g.label)}</h3>${g.items.map(i => `<div class="sched-item">
          <p><span class="goal-badge">${esc(i.type)}</span> <b>${esc(i.content)}</b>${i.time ? ` <span class="muted">· ${esc(i.time)}</span>` : ''}
          <br>Cumpriram: <b>${i.doneCount}/${i.totalStudents}</b>${i.pendingNames.length ? ` <span class="muted">· faltam: ${i.pendingNames.map(esc).join(', ')}</span>` : (i.totalStudents ? ' <span class="ok">· todos cumpriram</span>' : '')}</p>
          <details><summary>Editar item</summary>
            <label>Dia</label><select id="si-day-${i.id}">${dayOpts(i.day)}</select>
            <label>Disciplina / conteúdo</label><input id="si-content-${i.id}" value="${esc(i.content)}">
            <label>Tipo</label><select id="si-type-${i.id}">${typeOpts(i.type)}</select>
            <label>Tempo sugerido</label><input id="si-time-${i.id}" value="${esc(i.time)}" placeholder="Ex.: 40 min">
            <button onclick="updateSchedItem('${sc.id}','${i.id}')">Salvar alteração</button>
            <button class="ghost" onclick="deleteSchedItem('${sc.id}','${i.id}')">Remover item</button>
          </details>
        </div>`).join('')}`;
      }).join('') || '<p class="muted">Sem itens ainda. Adicione o primeiro item abaixo.</p>'}
      <details><summary>Adicionar item ao cronograma</summary>
        <label>Dia</label><select id="ns-day-${sc.id}">${dayOpts('Segunda')}</select>
        <label>Disciplina / conteúdo</label><input id="ns-content-${sc.id}" placeholder="Ex.: Direito Constitucional — art. 144 da CF/88">
        <label>Tipo</label><select id="ns-type-${sc.id}">${typeOpts('Lei seca')}</select>
        <label>Tempo sugerido (opcional)</label><input id="ns-time-${sc.id}" placeholder="Ex.: 40 min">
        <label class="check-line"><input type="checkbox" id="ns-revisions-${sc.id}" checked> Gerar revisões 24h, 7d e 30d se for Teoria ou Lei seca</label>
        <button onclick="addSchedItem('${sc.id}')">Adicionar item</button>
      </details>
      <details><summary>Editar cronograma</summary>
        <label>Título</label><input id="sc-title-${sc.id}" value="${esc(sc.title)}">
        <label>Mentoria</label><select id="sc-mentoria-${sc.id}"><option value="">Todas</option>${st.mentorias.map(m => `<option value="${m.id}"${m.id === sc.mentoriaId ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select>
        <button onclick="updateSchedule('${sc.id}')">Salvar cronograma</button>
      </details>
      <button class="ghost" onclick="deleteSchedule('${sc.id}')">Excluir cronograma</button>`,
      false, true)).join('') || '<p class="muted">Nenhum cronograma lançado ainda.</p>'}
    ${accordion('mentor-novo-cronograma', 'Novo cronograma', '', `
    <label>Título do cronograma</label><input id="scTitle" value="Cronograma da semana">
    <label>Mentoria</label><select id="scMentoria"><option value="">Todas</option>${mentOpts}</select>
    <label>Segunda-feira da semana (data base das revisões)</label><input id="scStart" type="date">
    <label class="check-line"><input type="checkbox" id="scRevisions" checked> Gerar revisões automáticas 24h, 7d e 30d dos itens de Teoria e Lei seca</label>
    <p class="muted">Monte item por item: escolha o dia e o tipo, escreva o conteúdo e toque em Adicionar item. Depois toque em Criar cronograma.</p>
    <label>Dia</label><select id="scDay">${dayOpts('Segunda')}</select>
    <label>Tipo</label><select id="scType">${typeOpts('Lei seca')}</select>
    <label>Conteúdo</label><input id="scContent" placeholder="Ex.: Arts. 144 da CF/88">
    <label>Tempo (opcional)</label><input id="scTime" placeholder="Ex.: 20 min">
    <button class="dark" id="addDraftItem">Adicionar item</button>
    <div id="scDraft"></div>
    <details><summary>Colar texto livre (opcional)</summary>
      <p class="muted">Também aceita texto corrido, por exemplo: Segunda - Lei Seca - Arts. 144 da CF/88 (20 min). Terça - Doutrina - 1h30min.</p>
      <textarea id="scItems" rows="3" placeholder="Segunda - Lei Seca - Arts. 144 da CF/88 (20 min). Terça - Doutrina - 1h30min."></textarea>
    </details>
    <button id="addSchedule">Criar cronograma</button>
    <p class="msg" id="scMsg"></p>`, false, true)}`)}

  ${accordion('mentor-materiais', 'Materiais de lei seca e resumos para revisão', `${(st.materials || []).length} material(is)`,
    `${(st.materials || []).map(m => `<div class="sched-item">
      <p><span class="goal-badge">${esc(m.type)}</span> <b>${esc(m.title)}</b>
      <span class="muted">${esc(m.mentoriaId ? ((st.mentorias.find(x => x.id === m.mentoriaId) || {}).name || '') : 'Todas as mentorias')}${m.size ? ` · ${fmtSize(m.size)}` : ''}</span></p>
      <p>📄 <a href="/api/materials/${m.id}">${esc(m.name)}</a></p>
      <button class="ghost" onclick="deleteMaterial('${m.id}')">Excluir material</button>
    </div>`).join('') || '<p class="muted">Nenhum material enviado ainda.</p>'}
    ${accordion('mentor-novo-material', 'Novo material', '', `
    <label>Título do material</label><input id="matTitle" placeholder="Ex.: Lei seca — CF/88, artigos mais cobrados">
    <label>Tipo</label><select id="matType"><option>Lei seca</option><option>Resumo para revisão</option><option>Outro</option></select>
    <label>Mentoria</label><select id="matMentoria"><option value="">Todas</option>${mentOpts}</select>
    <label>Arquivo em PDF (máximo de 20 MB)</label><input type="file" accept="application/pdf" id="matFile">
    <button id="addMaterial">Enviar material</button>
    <p class="msg" id="matMsg"></p>`, false, true)}`)}

  ${accordion('mentor-treinos', 'Treino diário de questões comentadas', `${(st.trainings || []).length} bloco(s)`,
    `${(st.trainings || []).map(t => accordion('mentor-treino-' + t.id, esc(t.title),
      `${t.questions.length} questão(ões) · ${t.attempts} entrega(s)`,
      `<p class="muted">${esc(t.mentoriaId ? ((st.mentorias.find(m => m.id === t.mentoriaId) || {}).name || '') : 'Todas as mentorias')}</p>
       ${t.questions.map((q, i) => `<div class="sched-item"><p><b>Q${i + 1}</b> · ${esc(q.subject)}${q.theme && q.theme !== q.subject ? ` · ${esc(q.theme)}` : ''}${q.origin ? ` <span class="muted">· ${esc(q.origin)}${q.originType ? ' · questão ' + esc(q.originType) : ''}</span>` : ''}</p>
       <p>${esc(q.statement)}</p><p class="muted">Correta: <b>${esc(q.correct)}</b>${q.explanation ? ' · ' + esc(q.explanation) : ''}</p></div>`).join('')}
       <button class="ghost" onclick="deleteTraining('${t.id}')">Excluir treino</button>`,
      false, true)).join('') || '<p class="muted">Nenhum treino lançado ainda.</p>'}
    ${accordion('mentor-novo-treino', 'Novo treino do dia', '', `
    <label>Título do bloco</label><input id="trTitle" placeholder="Ex.: Treino do dia — Direito Constitucional">
    <label>Mentoria</label><select id="trMentoria"><option value="">Todas</option>${mentOpts}</select>
    <p class="muted">Monte questão por questão no formulário. O comentário só aparece para o aluno depois da entrega.</p>
    <label>Disciplina</label><input id="trSubject" placeholder="Ex.: Direito Constitucional">
    <label>Tema</label><input id="trTheme" placeholder="Ex.: Segurança pública, art. 144 da CF/88">
    <label>Enunciado</label><textarea id="trStatement" rows="3"></textarea>
    <label>Alternativa A</label><input id="trOptA">
    <label>Alternativa B</label><input id="trOptB">
    <label>Alternativa C</label><input id="trOptC">
    <label>Alternativa D</label><input id="trOptD">
    <label>Alternativa E (opcional)</label><input id="trOptE">
    <label>Letra correta</label><select id="trCorrect"><option>A</option><option>B</option><option>C</option><option>D</option><option>E</option></select>
    <label>Comentário da questão</label><textarea id="trExplanation" rows="3" placeholder="Explique a regra e a pegadinha da banca"></textarea>
    <label>Origem (banca, concurso e ano, opcional)</label><input id="trOrigin" placeholder="Ex.: FSADU, GCM São Luís Gonzaga, 2024">
    <label>Questão real ou adaptada</label><select id="trOriginType"><option value="">Não informar</option><option value="real">Real</option><option value="adaptada">Adaptada</option></select>
    <button class="dark" id="addDraftQuestion">Adicionar questão ao bloco</button>
    <div id="trDraft"></div>
    <button id="addTraining">Lançar treino do dia</button>
    <p class="msg" id="trMsg"></p>`, false, true)}`)}

  ${accordion('mentor-disciplinas', 'Disciplinas', `${st.subjects.length} disciplina(s)`,
    `<p>${st.subjects.map(s => esc(s.name)).join(' · ') || '<span class="muted">Nenhuma ainda.</span>'}</p>
    <label>Nova disciplina</label><input id="subName"><button id="addSubject">Adicionar</button>`)}

  ${accordion('mentor-simulados', 'Simulados', `${st.exams.length} simulado(s) · ${st.attempts.length} entrega(s)`,
    `${st.exams.map(e => accordion('mentor-simulado-' + e.id, esc(e.title),
      `${e.totalQuestions} questões · gabarito ${e.keyReleased ? 'liberado' : 'não liberado'}`,
      `<p class="muted">${e.totalQuestions} questões · ${e.alternatives} · gabarito ${e.keyReleased ? 'liberado' : 'não liberado'} · ${(e.materials || []).length} material(is) · ${(e.questions || []).length} questão(ões) na plataforma</p>
      ${e.discursive ? `<details><summary>Discursiva: proposta e espelho de correção (só mentor)</summary><p style="white-space:pre-line">${esc(e.discursive.prompt)}</p><p style="white-space:pre-line">${esc(e.discursive.mirror || '')}</p></details>` : ''}
      ${(e.materials || []).map(m => `<p>📄 <a href="/api/materials/${m.id}">${esc(m.kind)} — ${esc(m.name)}</a>${m.releaseAfterAttempt ? ' <span class="muted">(aluno baixa após a entrega)</span>' : ''}</p>`).join('')}
      <details><summary>Cadastrar gabarito oficial (uma vez)</summary>
        <p class="muted">Uma linha por faixa: <code>1-15 Português: ABCDE...</code> ou letra por questão separada por espaço. Formato simples: cole as letras na ordem e informe as faixas.</p>
        <label>Letras do gabarito na ordem (ex.: ABCDEABCDE...)</label><textarea id="key-${e.id}" rows="3"></textarea>
        <label>Faixas de matéria (ex.: 1-15 Português; 16-60 Específicos)</label><input id="ranges-${e.id}">
        <button onclick="saveKey('${e.id}')">Salvar e liberar gabarito</button></details>
      <details><summary>Subir material em PDF</summary>
        <label>Tipo</label><select id="kind-${e.id}"><option value="prova">Prova</option><option value="folha de respostas">Folha de respostas</option><option value="discursiva/redação">Discursiva/redação</option><option value="material">Material</option></select>
        <input type="file" accept="application/pdf" id="file-${e.id}">
        <button onclick="uploadMat('${e.id}')">Enviar PDF</button></details>
      <details><summary>Questões na plataforma (JSON)</summary>
        <p class="muted">[{"subject":"Português","statement":"...","options":["a","b","c","d","e"],"correct":"A","explanation":"..."}]</p>
        <textarea id="qs-${e.id}" rows="4"></textarea>
        <button onclick="saveQs('${e.id}')">Salvar questões</button></details>`,
      false, true)).join('') || '<p class="muted">Nenhum simulado ainda.</p>'}
    ${accordion('mentor-novo-simulado', 'Novo simulado', '', `
    <label>Título do simulado</label><input id="eTitle" placeholder="Simulado diagnóstico">
    <label>Mentoria</label><select id="eMentoria"><option value="">Todas</option>${mentOpts}</select>
    <label>Total de questões</label><input id="eTotal" type="number" value="60">
    <label>Alternativas</label><select id="eAlt"><option>ABCDE</option><option>ABCD</option></select>
    <label>Tempo (minutos)</label><input id="eMin" type="number" value="240">
    <button id="addExam">Criar simulado</button>`, false, true)}`)}`;
  const v = id => document.getElementById(id).value.trim();
  document.getElementById('addMentoria').onclick = async () => { await post('/api/mentor/mentorias', { name: v('mName'), banca: v('mBanca'), examDate: v('mDate') }); mentor(); };
  document.getElementById('addStudent').onclick = async () => {
    const r = await post('/api/mentor/students', { name: v('sName'), mentoriaId: v('sMentoria'),
      profile: { hoursPerDay: v('sHours'), studyDays: v('sDays'), subjectGoals: v('sGoals') } });
    document.getElementById('codeOut').innerHTML = `<p class="ok">Código de ${esc(r.student.name)} (mostrado uma única vez, entregue ao aluno): <code>${esc(r.code)}</code></p>`;
    setTimeout(mentor, 60000);
  };
  document.getElementById('addSubject').onclick = async () => { await post('/api/mentor/subjects', { name: v('subName') }); mentor(); };
  document.getElementById('addExam').onclick = async () => {
    await post('/api/mentor/exams', { title: v('eTitle'), mentoriaId: v('eMentoria') || null, totalQuestions: v('eTotal'), alternatives: v('eAlt'), minutes: v('eMin') });
    mentor();
  };
  window._schedDraft = window._schedDraft || [];
  const scMsg = (text, ok) => { const el = document.getElementById('scMsg'); el.textContent = text; el.className = 'msg ' + (ok ? 'ok' : 'err'); };
  const renderDraft = () => {
    const box = document.getElementById('scDraft');
    box.innerHTML = window._schedDraft.length
      ? `<p><b>Itens do cronograma (${window._schedDraft.length}):</b></p>` + window._schedDraft.map((i, idx) => `<div class="sched-item draft-item">
          <p><b>${esc(i.day)}</b> · <span class="goal-badge">${esc(i.type)}</span> ${esc(i.content)}${i.time ? ` <span class="muted">· ${esc(i.time)}</span>` : ''}</p>
          <button class="ghost" onclick="removeDraftItem(${idx})">Remover</button></div>`).join('')
      : '<p class="muted">Nenhum item adicionado ainda.</p>';
  };
  window._renderDraft = renderDraft;
  renderDraft();
  document.getElementById('addDraftItem').onclick = () => {
    const content = v('scContent');
    if (!content) return scMsg('Escreva o conteúdo do item antes de adicionar.', false);
    window._schedDraft.push({ day: v('scDay'), type: v('scType'), content, time: v('scTime') });
    document.getElementById('scContent').value = '';
    document.getElementById('scTime').value = '';
    renderDraft();
    scMsg('Item adicionado. Adicione outro item ou toque em Criar cronograma.', true);
  };
  document.getElementById('addSchedule').onclick = async () => {
    try {
      const sc = await post('/api/mentor/schedules', {
        title: v('scTitle') || 'Cronograma da semana',
        mentoriaId: v('scMentoria') || null,
        startDate: v('scStart'),
        generateRevisions: document.getElementById('scRevisions').checked,
        items: window._schedDraft,
        itemsText: v('scItems'),
      });
      window._schedDraft = [];
      window._flash = `Cronograma "${sc.title}" criado com ${sc.totalItems} item(ns).${sc.revisions && sc.revisions.length ? ` ${sc.revisions.length} revisão(ões) automática(s) gerada(s) em Metas.` : ''} O aluno já pode ver e marcar o que cumpriu.`;
      mentor();
    } catch (e) { scMsg('Não foi possível criar o cronograma: ' + e.message, false); }
  };
  document.getElementById('addMaterial').onclick = async () => {
    const msg = (text, ok) => { const el = document.getElementById('matMsg'); el.textContent = text; el.className = 'msg ' + (ok ? 'ok' : 'err'); };
    const f = document.getElementById('matFile').files[0];
    if (!f) return msg('Escolha o arquivo em PDF para enviar.', false);
    if (!/\.pdf$/i.test(f.name)) return msg('Envie um arquivo em PDF válido.', false);
    if (f.size > 20 * 1024 * 1024) return msg('Arquivo muito grande. O limite é de 20 MB por material.', false);
    try {
      msg('Enviando material, aguarde...', true);
      const base64 = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.readAsDataURL(f); });
      const m = await post('/api/mentor/materials', {
        title: v('matTitle'), type: v('matType'), mentoriaId: v('matMentoria') || null, name: f.name, base64,
      });
      window._flash = `Material "${m.title}" enviado. O aluno já pode baixar.`;
      mentor();
    } catch (e) { msg('Não foi possível enviar o material: ' + e.message, false); }
  };
  document.getElementById('addGoal').onclick = async () => {
    const msg = (text, ok) => { const el = document.getElementById('gMsg'); el.textContent = text; el.className = 'msg ' + (ok ? 'ok' : 'err'); };
    if (!v('gTitle')) return msg('Informe o título da meta.', false);
    try {
      const g = await post('/api/mentor/goals', { title: v('gTitle'), type: v('gType'), mentoriaId: v('gMentoria') || null,
        description: v('gDesc'), dueDate: v('gDue'), generateRevisions: document.getElementById('gRevisions').checked });
      window._flash = `Meta "${g.title}" lançada.${g.revisions && g.revisions.length ? ` Revisões automáticas geradas: ${g.revisions.map(r => r.type + ' (' + fmtDate(r.dueDate) + ')').join(' · ')}.` : ''}`;
      mentor();
    } catch (e) { msg('Não foi possível lançar a meta: ' + e.message, false); }
  };
  window._trainingDraft = window._trainingDraft || [];
  const trMsg = (text, ok) => { const el = document.getElementById('trMsg'); el.textContent = text; el.className = 'msg ' + (ok ? 'ok' : 'err'); };
  const renderTrainingDraft = () => {
    const box = document.getElementById('trDraft');
    box.innerHTML = window._trainingDraft.length
      ? `<p><b>Questões do bloco (${window._trainingDraft.length}):</b></p>` + window._trainingDraft.map((q, idx) => `<div class="sched-item draft-item">
          <p><b>Q${idx + 1}</b> · ${esc(q.subject)}${q.theme && q.theme !== q.subject ? ' · ' + esc(q.theme) : ''} · correta <b>${esc(q.correct)}</b><br>${esc(q.statement)}</p>
          <button class="ghost" onclick="removeDraftQuestion(${idx})">Remover</button></div>`).join('')
      : '<p class="muted">Nenhuma questão adicionada ainda.</p>';
  };
  window._renderTrainingDraft = renderTrainingDraft;
  renderTrainingDraft();
  document.getElementById('addDraftQuestion').onclick = () => {
    const options = ['trOptA', 'trOptB', 'trOptC', 'trOptD', 'trOptE'].map(x => v(x));
    while (options.length && !options[options.length - 1]) options.pop();
    if (!v('trStatement')) return trMsg('Escreva o enunciado da questão.', false);
    if (options.length < 4 || options.some(o => !o)) return trMsg('Preencha pelo menos as alternativas de A a D, sem deixar alternativa vazia no meio.', false);
    if (!'ABCDE'.slice(0, options.length).includes(v('trCorrect'))) return trMsg('A letra correta precisa estar dentro das alternativas preenchidas.', false);
    if (!v('trExplanation')) return trMsg('Escreva o comentário da questão: é o coração do treino diário.', false);
    window._trainingDraft.push({
      subject: v('trSubject') || 'Geral', theme: v('trTheme'), statement: v('trStatement'),
      options, correct: v('trCorrect'), explanation: v('trExplanation'),
      origin: v('trOrigin'), originType: v('trOriginType'),
    });
    ['trTheme', 'trStatement', 'trOptA', 'trOptB', 'trOptC', 'trOptD', 'trOptE', 'trExplanation', 'trOrigin']
      .forEach(x => { document.getElementById(x).value = ''; });
    renderTrainingDraft();
    trMsg('Questão adicionada ao bloco. Adicione outra ou lance o treino do dia.', true);
  };
  document.getElementById('addTraining').onclick = async () => {
    if (!window._trainingDraft.length) return trMsg('Adicione pelo menos uma questão ao bloco antes de lançar.', false);
    try {
      const t = await post('/api/mentor/trainings', {
        title: v('trTitle') || 'Treino diário de questões comentadas',
        mentoriaId: v('trMentoria') || null, questions: window._trainingDraft,
      });
      window._trainingDraft = [];
      window._flash = `Treino "${t.title}" lançado com ${t.questions.length} questão(ões) comentada(s). O aluno já pode responder.`;
      mentor();
    } catch (e) { trMsg('Não foi possível lançar o treino: ' + e.message, false); }
  };
}
window.removeDraftItem = idx => { (window._schedDraft || []).splice(idx, 1); if (window._renderDraft) window._renderDraft(); };
window.saveProfile = async studentId => {
  try {
    await post(`/api/mentor/students/${studentId}/profile`, {
      hoursPerDay: document.getElementById('pf-hours-' + studentId).value.trim(),
      studyDays: document.getElementById('pf-days-' + studentId).value.trim(),
      subjectGoals: document.getElementById('pf-goals-' + studentId).value.trim(),
    });
    window._flash = 'Ficha da semana zero salva.';
    mentor();
  } catch (e) { alert(e.message); }
};
window.deleteTraining = async id => {
  if (!confirm('Excluir este treino para todos os alunos?')) return;
  try { await post(`/api/mentor/trainings/${id}/delete`); window._flash = 'Treino excluído.'; mentor(); }
  catch (e) { alert(e.message); }
};
window.removeDraftQuestion = idx => { (window._trainingDraft || []).splice(idx, 1); if (window._renderTrainingDraft) window._renderTrainingDraft(); };
window.deleteMaterial = async id => {
  if (!confirm('Excluir este material para todos os alunos?')) return;
  try { await post(`/api/mentor/materials/${id}/delete`); window._flash = 'Material excluído.'; mentor(); }
  catch (e) { alert(e.message); }
};
window.deleteGoal = async id => { if (confirm('Excluir esta meta para todos os alunos?')) { await post(`/api/mentor/goals/${id}/delete`); mentor(); } };
window.addSchedItem = async scheduleId => {
  const content = document.getElementById('ns-content-' + scheduleId).value.trim();
  if (!content) return alert('Informe a disciplina ou o conteúdo do item.');
  try {
    const sc = await post(`/api/mentor/schedules/${scheduleId}/items`, {
      day: document.getElementById('ns-day-' + scheduleId).value,
      type: document.getElementById('ns-type-' + scheduleId).value,
      content, time: document.getElementById('ns-time-' + scheduleId).value.trim(),
      generateRevisions: document.getElementById('ns-revisions-' + scheduleId).checked,
    });
    window._flash = `Item adicionado ao cronograma.${sc.revisions && sc.revisions.length ? ` Revisões geradas: ${sc.revisions.map(r => r.type + ' (' + fmtDate(r.dueDate) + ')').join(' · ')}.` : ''}`;
    mentor();
  } catch (e) { alert(e.message); }
};
window.updateSchedItem = async (scheduleId, itemId) => {
  const content = document.getElementById('si-content-' + itemId).value.trim();
  if (!content) return alert('Informe a disciplina ou o conteúdo do item.');
  try {
    await post(`/api/mentor/schedules/${scheduleId}/items/${itemId}/update`, {
      day: document.getElementById('si-day-' + itemId).value,
      type: document.getElementById('si-type-' + itemId).value,
      content, time: document.getElementById('si-time-' + itemId).value.trim(),
    });
    mentor();
  } catch (e) { alert(e.message); }
};
window.deleteSchedItem = async (scheduleId, itemId) => {
  if (confirm('Remover este item do cronograma?')) { await post(`/api/mentor/schedules/${scheduleId}/items/${itemId}/delete`); mentor(); }
};
window.updateSchedule = async scheduleId => {
  const title = document.getElementById('sc-title-' + scheduleId).value.trim();
  if (!title) return alert('Informe o título do cronograma.');
  try {
    await post(`/api/mentor/schedules/${scheduleId}/update`, {
      title, mentoriaId: document.getElementById('sc-mentoria-' + scheduleId).value || null,
    });
    mentor();
  } catch (e) { alert(e.message); }
};
window.deleteSchedule = async id => { if (confirm('Excluir este cronograma para todos os alunos?')) { await post(`/api/mentor/schedules/${id}/delete`); mentor(); } };
window.newCode = async id => { const r = await post(`/api/mentor/students/${id}/new-code`); alert('Novo código (entregue ao aluno): ' + r.code); };
window.revoke = async id => { if (confirm('Revogar o acesso deste aluno?')) { await post(`/api/mentor/students/${id}/revoke`); mentor(); } };
window.saveKey = async examId => {
  const letters = document.getElementById('key-' + examId).value.replace(/[^A-Ea-e]/g, '').toUpperCase().split('');
  const ranges = document.getElementById('ranges-' + examId).value.split(';').map(s => s.trim()).filter(Boolean).map(s => {
    const m = s.match(/(\d+)\s*-\s*(\d+)\s+(.+)/); return m ? { from: +m[1], to: +m[2], subject: m[3] } : null;
  }).filter(Boolean);
  const key = letters.map((correct, i) => ({ n: i + 1, correct, subject: (ranges.find(r => i + 1 >= r.from && i + 1 <= r.to) || {}).subject || 'Geral' }));
  await post(`/api/mentor/exams/${examId}/key`, { key }); alert('Gabarito salvo e liberado para marcação.'); mentor();
};
window.uploadMat = async examId => {
  const f = document.getElementById('file-' + examId).files[0];
  if (!f) return alert('Escolha o PDF.');
  if (f.size > 20 * 1024 * 1024) return alert('Arquivo muito grande. O limite é de 20 MB por material.');
  const base64 = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.readAsDataURL(f); });
  await post(`/api/mentor/exams/${examId}/materials`, { kind: document.getElementById('kind-' + examId).value, name: f.name, base64 });
  alert('PDF enviado. O aluno já pode baixar.'); mentor();
};
window.saveQs = async examId => {
  try {
    const questions = JSON.parse(document.getElementById('qs-' + examId).value);
    await post(`/api/mentor/exams/${examId}/questions`, { questions }); alert('Questões salvas.'); mentor();
  } catch (e) { alert('JSON inválido: ' + e.message); }
};
boot();

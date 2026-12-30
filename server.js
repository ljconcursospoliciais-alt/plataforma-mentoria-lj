// Plataforma da Mentoria LJ — versão web independente (sem Muse)
// Node.js puro, zero dependências. Rode: node server.js
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const MENTOR_PASSWORD = process.env.MENTOR_PASSWORD || 'lj-mentor-2027';
const ROOT = __dirname;
const DB_FILE = path.join(ROOT, 'data', 'db.json');
const UPLOADS = path.join(ROOT, 'uploads');
fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
fs.mkdirSync(UPLOADS, { recursive: true });

function seed() {
  return {
    mentorias: [
      { id: id(), name: 'Mentoria GCM Imperatriz', exam: 'GCM Imperatriz/MA', banca: 'FSADU', examDate: '2027-04-04' },
      { id: id(), name: 'Mentoria PPPE', exam: 'Polícia Penal de Pernambuco', banca: 'Cebraspe', examDate: '2027-03-21' },
    ],
    students: [], subjects: [], exams: [], attempts: [], goals: [], schedules: [], materials: [],
  };
}
function id() { return crypto.randomBytes(8).toString('hex'); }
let db;
try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
catch { db = seed(); save(); }
// Migração segura: dados antigos podem não ter campos novos.
for (const k of ['mentorias','students','subjects','exams','attempts','goals','schedules','materials']) if (!Array.isArray(db[k])) db[k] = [];
for (const g of db.goals) if (!g.doneBy || typeof g.doneBy !== 'object') g.doneBy = {};
for (const sc of db.schedules) {
  if (!Array.isArray(sc.items)) sc.items = [];
  for (const it of sc.items) if (!it.doneBy || typeof it.doneBy !== 'object') it.doneBy = {};
}
function save() { fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)); }

// --- Segurança: códigos de aluno com hash scrypt + salt ---
function hashCode(code) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(code), salt, 64).toString('hex');
  return { salt, hash };
}
function checkCode(code, salt, hash) {
  const h = crypto.scryptSync(String(code), salt, 64);
  return crypto.timingSafeEqual(h, Buffer.from(hash, 'hex'));
}
const sessions = new Map(); // token -> {role, studentId}
function newSession(data) { const t = crypto.randomBytes(32).toString('hex'); sessions.set(t, data); return t; }
function sessionOf(req) {
  const m = (req.headers.cookie || '').match(/lj_session=([a-f0-9]+)/);
  return m ? sessions.get(m[1]) : null;
}
function cookie(res, token) {
  res.setHeader('Set-Cookie', `lj_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}`);
}
function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 30 * 1024 * 1024) { reject(new Error('Arquivo muito grande (máx. 30 MB).')); req.destroy(); } chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}); } catch { resolve({}); } });
    req.on('error', reject);
  });
}
const mentorOnly = (req, res) => { const s = sessionOf(req); if (!s || s.role !== 'mentor') { send(res, 401, { error: 'Acesso do mentor necessário.' }); return null; } return s; };
const studentOnly = (req, res) => { const s = sessionOf(req); if (!s || s.role !== 'student') { send(res, 401, { error: 'Entre com seu código de acesso.' }); return null; } return s; };
const publicStudent = s => ({ id: s.id, name: s.name, mentoriaId: s.mentoriaId, active: s.active !== false, hasCode: !!s.codeHash });
const examForStudent = e => ({
  id: e.id, title: e.title, mentoriaId: e.mentoriaId, totalQuestions: e.totalQuestions,
  alternatives: e.alternatives, minutes: e.minutes, keyReleased: !!e.keyReleased,
  materials: (e.materials || []).map(m => ({ id: m.id, kind: m.kind, name: m.name })),
  // NUNCA enviar letra correta nem comentário antes da entrega:
  questions: (e.questions || []).map(q => ({ id: q.id, subject: q.subject, statement: q.statement, options: q.options })),
});
const GOAL_TYPES = ['Lei seca', 'Revisão 24h', 'Revisão 7d', 'Revisão 30d', 'Outra'];
const todayStr = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date());
const goalEligible = (g, student) => !g.mentoriaId || g.mentoriaId === student.mentoriaId;
const goalForStudent = (g, student) => ({
  id: g.id, title: g.title, mentoriaId: g.mentoriaId, type: g.type,
  description: g.description || '', dueDate: g.dueDate,
  done: !!(g.doneBy && g.doneBy[student.id]),
  doneAt: (g.doneBy && g.doneBy[student.id]) || null,
  overdue: !(g.doneBy && g.doneBy[student.id]) && !!g.dueDate && g.dueDate < todayStr(),
});
const goalForMentor = g => {
  const eligible = db.students.filter(st => st.active !== false && goalEligible(g, st));
  const doneStudents = eligible.filter(st => g.doneBy && g.doneBy[st.id]);
  const pending = eligible.filter(st => !(g.doneBy && g.doneBy[st.id]));
  const overdue = !!g.dueDate && g.dueDate < todayStr();
  return { ...g, doneCount: doneStudents.length, totalStudents: eligible.length,
    pendingNames: pending.map(st => st.name), overdueNames: overdue ? pending.map(st => st.name) : [], overdue };
};
/* ---------------- Cronogramas semanais (Método LJ) ---------------- */
const SCHEDULE_DAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const SCHEDULE_TYPES = ['Lei seca', 'Questões comentadas', 'Revisão', 'Simulado', 'Teoria', 'Outra'];
const normDay = d => SCHEDULE_DAYS.find(x => x.toLowerCase() === String(d || '').trim().toLowerCase()) || null;
const dayIndex = d => { const i = SCHEDULE_DAYS.indexOf(d); return i < 0 ? 99 : i; };
const scheduleEligible = (sc, student) => !sc.mentoriaId || sc.mentoriaId === student.mentoriaId;
const stripAccents = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
function normDayLoose(d) {
  const t = stripAccents(d).replace(/-feira$/, '').trim();
  return SCHEDULE_DAYS.find(x => stripAccents(x) === t) || null;
}
function normScheduleType(t) {
  const x = stripAccents(t);
  if (!x) return null;
  if (x.includes('lei seca')) return 'Lei seca';
  if (x.includes('quest')) return 'Questões comentadas';
  if (x.includes('revis')) return 'Revisão';
  if (x.includes('simulad')) return 'Simulado';
  if (x.includes('doutrina') || x.includes('teoria') || x.includes('aula')) return 'Teoria';
  return SCHEDULE_TYPES.find(y => stripAccents(y) === x) || null;
}
function cleanScheduleItem(b) {
  if (typeof b === 'string') return parseScheduleText(b)[0] || null;
  const day = normDayLoose(b && b.day);
  const content = String((b && b.content) || '').trim();
  if (!day || !content) return null;
  return { id: id(), day, content,
    type: normScheduleType(b.type) || 'Outra',
    time: String(b.time || '').trim().slice(0, 40), doneBy: {} };
}
// Aceita texto livre, ex.: "Segunda - Lei Seca - Arts 144/CF-88 (20 min). Terça- Doutrina - 1h30min."
function parseScheduleText(text) {
  const dayNames = 'segunda|terca|terça|quarta|quinta|sexta|sabado|sábado|domingo';
  const segments = String(text || '')
    .split(new RegExp(`[;\n]+|\\.\\s+(?=(?:${dayNames})(?:-feira)?\\b)`, 'i'))
    .map(x => x.trim().replace(/\.+$/, '').trim()).filter(Boolean);
  const items = [];
  for (const seg of segments) {
    const m = seg.match(new RegExp(`^(${dayNames})(?:-feira)?\\b\\s*[-–—:|]?\\s*(.*)$`, 'i'));
    if (!m) continue;
    const day = normDayLoose(m[1]);
    let rest = (m[2] || '').trim();
    if (!day || !rest) continue;
    let time = '';
    const paren = rest.match(/\(([^)]*(?:min|h)[^)]*)\)\s*$/i);
    if (paren) { time = paren[1].trim(); rest = rest.slice(0, paren.index).trim(); }
    const parts = rest.split(/\s*[-–—]\s+|\s+[-–—]\s*|\s*\|\s*/).map(x => x.trim()).filter(Boolean);
    let type = 'Outra', content = rest;
    const firstType = parts.length ? normScheduleType(parts[0]) : null;
    if (firstType && parts.length > 1) {
      type = firstType;
      content = parts.slice(1).join(' - ');
      // Se depois do tipo só restou a duração, o conteúdo é o próprio tipo escrito.
      if (/^\d+\s*h(?:\s*\d+\s*min)?$|^\d+\s*min$/i.test(content)) { time = time || content; content = parts[0]; }
    } else if (firstType && parts.length === 1) {
      type = firstType; content = parts[0];
    }
    if (!time) {
      const dur = content.match(/\b(\d+\s*h(?:\s*\d+\s*min)?|\d+\s*min)\s*$/i);
      if (dur && content.length > dur[0].length) { time = dur[1].trim(); content = content.slice(0, dur.index).replace(/[-–—]\s*$/, '').trim(); }
    }
    content = content.replace(/\s+/g, ' ').trim();
    if (content) items.push({ id: id(), day, content, type, time: time.slice(0, 40), doneBy: {} });
  }
  return items;
}
const sortedItems = sc => [...(sc.items || [])].sort((a, b) => dayIndex(a.day) - dayIndex(b.day));
const scheduleForStudent = (sc, student) => {
  const items = sortedItems(sc).map(it => ({
    id: it.id, day: it.day, content: it.content, type: it.type, time: it.time || '',
    done: !!(it.doneBy && it.doneBy[student.id]),
    doneAt: (it.doneBy && it.doneBy[student.id]) || null,
  }));
  const doneCount = items.filter(i => i.done).length;
  return { id: sc.id, title: sc.title, mentoriaId: sc.mentoriaId, items,
    doneCount, totalItems: items.length,
    pct: items.length ? Math.round(100 * doneCount / items.length) : 0 };
};
const scheduleForMentor = sc => {
  const eligible = db.students.filter(st => st.active !== false && scheduleEligible(sc, st));
  const items = sortedItems(sc).map(it => {
    const doneStudents = eligible.filter(st => it.doneBy && it.doneBy[st.id]);
    const pending = eligible.filter(st => !(it.doneBy && it.doneBy[st.id]));
    return { id: it.id, day: it.day, content: it.content, type: it.type, time: it.time || '',
      doneCount: doneStudents.length, totalStudents: eligible.length,
      pendingNames: pending.map(st => st.name) };
  });
  const studentProgress = eligible.map(st => {
    const done = (sc.items || []).filter(it => it.doneBy && it.doneBy[st.id]).length;
    const total = (sc.items || []).length;
    return { id: st.id, name: st.name, done, total, pct: total ? Math.round(100 * done / total) : 0 };
  }).sort((a, b) => a.pct - b.pct || a.name.localeCompare(b.name, 'pt-BR'));
  return { id: sc.id, title: sc.title, mentoriaId: sc.mentoriaId, createdAt: sc.createdAt,
    items, totalItems: items.length, totalStudents: eligible.length, studentProgress };
};
/* ---------------- Materiais de lei seca e resumos ---------------- */
const MATERIAL_TYPES = ['Lei seca', 'Resumo para revisão', 'Outro'];
const MATERIAL_MAX_BYTES = 20 * 1024 * 1024;
const materialEligible = (m, student) => !m.mentoriaId || m.mentoriaId === student.mentoriaId;
const materialPublic = m => ({ id: m.id, title: m.title, type: m.type, mentoriaId: m.mentoriaId, name: m.name, size: m.size || 0, createdAt: m.createdAt });
function scoreAttempt(student, exam, type, answers) {
  // answers: [{n, letter, confidence}] gabarito | [{questionId, letter, confidence}] plataforma
  let items = [];
  if (type === 'gabarito') {
    items = (exam.key || []).map(k => {
      const a = answers.find(x => Number(x.n) === k.n) || {};
      return { n: k.n, subject: k.subject || 'Geral', correct: k.correct, letter: (a.letter || '').toUpperCase(), confidence: a.confidence || 'duvida' };
    });
  } else {
    items = (exam.questions || []).map((q, i) => {
      const a = answers.find(x => x.questionId === q.id) || {};
      return { n: i + 1, subject: q.subject || 'Geral', correct: q.correct, explanation: q.explanation || '', letter: (a.letter || '').toUpperCase(), confidence: a.confidence || 'duvida' };
    });
  }
  const bySubject = {};
  let hits = 0;
  for (const it of items) {
    it.hit = it.letter !== '' && it.letter === it.correct;
    if (it.hit) hits++;
    bySubject[it.subject] = bySubject[it.subject] || { total: 0, hits: 0 };
    bySubject[it.subject].total++; if (it.hit) bySubject[it.subject].hits++;
  }
  const attempt = { id: id(), studentId: student.id, examId: exam.id, examTitle: exam.title, type, items, hits, total: items.length, bySubject, createdAt: new Date().toISOString() };
  db.attempts.push(attempt); save();
  return attempt;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    // ---------- arquivos estáticos ----------
    if (req.method === 'GET' && (p === '/' || p === '/app.js' || p === '/style.css')) {
      const file = p === '/' ? 'index.html' : p.slice(1);
      const type = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html';
      res.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store, no-cache, must-revalidate' });
      return res.end(fs.readFileSync(path.join(ROOT, 'public', file)));
    }
    // ---------- login ----------
    if (p === '/api/mentor/login' && req.method === 'POST') {
      const { password } = await readBody(req);
      if (password !== MENTOR_PASSWORD) return send(res, 401, { error: 'Senha do mentor incorreta.' });
      cookie(res, newSession({ role: 'mentor' })); return send(res, 200, { ok: true });
    }
    if (p === '/api/student/login' && req.method === 'POST') {
      const { code } = await readBody(req);
      const st = db.students.find(s => s.active !== false && s.codeHash && checkCode(code || '', s.codeSalt, s.codeHash));
      if (!st) return send(res, 401, { error: 'Código inválido. Confira com o mentor.' });
      cookie(res, newSession({ role: 'student', studentId: st.id }));
      return send(res, 200, { ok: true, name: st.name });
    }
    if (p === '/api/logout' && req.method === 'POST') {
      const m = (req.headers.cookie || '').match(/lj_session=([a-f0-9]+)/);
      if (m) sessions.delete(m[1]);
      res.setHeader('Set-Cookie', 'lj_session=; HttpOnly; Path=/; Max-Age=0');
      return send(res, 200, { ok: true });
    }
    if (p === '/api/me' && req.method === 'GET') {
      const s = sessionOf(req);
      if (!s) return send(res, 200, { role: null });
      if (s.role === 'mentor') return send(res, 200, { role: 'mentor' });
      const st = db.students.find(x => x.id === s.studentId);
      return send(res, 200, { role: 'student', name: st ? st.name : '' });
    }
    // ---------- mentor ----------
    if (p === '/api/mentor/state' && req.method === 'GET') {
      if (!mentorOnly(req, res)) return;
      return send(res, 200, {
        mentorias: db.mentorias, subjects: db.subjects,
        students: db.students.map(publicStudent), exams: db.exams, goals: db.goals.map(goalForMentor),
        schedules: db.schedules.map(scheduleForMentor), materials: db.materials.map(materialPublic),
        attempts: db.attempts.map(a => ({ id: a.id, studentId: a.studentId, examTitle: a.examTitle, hits: a.hits, total: a.total, bySubject: a.bySubject, createdAt: a.createdAt })),
      });
    }
    if (p === '/api/mentor/mentorias' && req.method === 'POST') {
      if (!mentorOnly(req, res)) return;
      const b = await readBody(req);
      const m = { id: id(), name: b.name, exam: b.exam || '', banca: b.banca || '', examDate: b.examDate || '' };
      db.mentorias.push(m); save(); return send(res, 200, m);
    }
    if (p === '/api/mentor/subjects' && req.method === 'POST') {
      if (!mentorOnly(req, res)) return;
      const b = await readBody(req);
      const s = { id: id(), name: b.name, mentoriaId: b.mentoriaId || null };
      db.subjects.push(s); save(); return send(res, 200, s);
    }
    if (p === '/api/mentor/students' && req.method === 'POST') {
      if (!mentorOnly(req, res)) return;
      const b = await readBody(req);
      const code = 'LJ-' + crypto.randomBytes(4).toString('hex').toUpperCase();
      const { salt, hash } = hashCode(code);
      const st = { id: id(), name: b.name, mentoriaId: b.mentoriaId, codeSalt: salt, codeHash: hash, active: true };
      db.students.push(st); save();
      return send(res, 200, { student: publicStudent(st), code }); // código mostrado uma única vez
    }
    const codeMatch = p.match(/^\/api\/mentor\/students\/([a-f0-9]+)\/(new-code|revoke)$/);
    if (codeMatch && req.method === 'POST') {
      if (!mentorOnly(req, res)) return;
      const st = db.students.find(s => s.id === codeMatch[1]);
      if (!st) return send(res, 404, { error: 'Aluno não encontrado.' });
      if (codeMatch[2] === 'revoke') { st.active = false; st.codeHash = null; save(); return send(res, 200, { ok: true }); }
      const code = 'LJ-' + crypto.randomBytes(4).toString('hex').toUpperCase();
      const { salt, hash } = hashCode(code);
      st.codeSalt = salt; st.codeHash = hash; st.active = true; save();
      return send(res, 200, { code });
    }
    if (p === '/api/mentor/goals' && req.method === 'POST') {
      if (!mentorOnly(req, res)) return;
      const b = await readBody(req);
      if (!b.title || !String(b.title).trim()) return send(res, 400, { error: 'Informe o título da meta.' });
      if (b.dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(b.dueDate)) return send(res, 400, { error: 'Prazo inválido.' });
      const g = { id: id(), title: String(b.title).trim(), mentoriaId: b.mentoriaId || null,
        type: GOAL_TYPES.includes(b.type) ? b.type : 'Outra',
        description: String(b.description || '').trim(), dueDate: b.dueDate || '',
        createdAt: new Date().toISOString(), doneBy: {} };
      db.goals.push(g); save(); return send(res, 200, goalForMentor(g));
    }
    const goalDelMatch = p.match(/^\/api\/mentor\/goals\/([a-f0-9]+)(\/delete)?$/);
    if (goalDelMatch && (req.method === 'DELETE' || (req.method === 'POST' && goalDelMatch[2]))) {
      if (!mentorOnly(req, res)) return;
      const before = db.goals.length;
      db.goals = db.goals.filter(g => g.id !== goalDelMatch[1]);
      if (db.goals.length === before) return send(res, 404, { error: 'Meta não encontrada.' });
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/mentor/schedules' && req.method === 'POST') {
      if (!mentorOnly(req, res)) return;
      const b = await readBody(req);
      const title = String(b.title || '').trim() || 'Cronograma da semana';
      const items = [];
      for (const raw of (Array.isArray(b.items) ? b.items : [])) {
        const it = cleanScheduleItem(raw);
        if (!it) return send(res, 400, { error: 'Item inválido: informe o dia da semana e o conteúdo.' });
        items.push(it);
      }
      if (b.itemsText && String(b.itemsText).trim()) {
        const parsed = parseScheduleText(b.itemsText);
        if (!parsed.length) return send(res, 400, { error: 'Não foi possível entender os itens colados. Escreva o dia da semana no início de cada item, por exemplo: Segunda - Lei seca - Art. 144 da CF/88 (20 min).' });
        items.push(...parsed);
      }
      const sc = { id: id(), title, mentoriaId: b.mentoriaId || null,
        createdAt: new Date().toISOString(), items };
      db.schedules.push(sc); save(); return send(res, 200, scheduleForMentor(sc));
    }
    const schedMatch = p.match(/^\/api\/mentor\/schedules\/([a-f0-9]+)(?:\/(update|delete|items)(?:\/([a-f0-9]+)\/(update|delete))?)?$/);
    if (schedMatch && (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE')) {
      if (!mentorOnly(req, res)) return;
      const sc = db.schedules.find(x => x.id === schedMatch[1]);
      if (!sc) return send(res, 404, { error: 'Cronograma não encontrado.' });
      const action = schedMatch[2], itemId = schedMatch[3], itemAction = schedMatch[4];
      if (!action && req.method === 'DELETE' || action === 'delete') {
        db.schedules = db.schedules.filter(x => x.id !== sc.id);
        save(); return send(res, 200, { ok: true });
      }
      const b = await readBody(req);
      if (action === 'update') {
        if (b.title !== undefined) {
          sc.title = String(b.title).trim() || 'Cronograma da semana';
        }
        if (b.mentoriaId !== undefined) sc.mentoriaId = b.mentoriaId || null;
        save(); return send(res, 200, scheduleForMentor(sc));
      }
      if (action === 'items' && !itemId) {
        const it = cleanScheduleItem(b);
        if (!it) return send(res, 400, { error: 'Item inválido: informe dia da semana e conteúdo.' });
        sc.items.push(it); save(); return send(res, 200, scheduleForMentor(sc));
      }
      if (action === 'items' && itemId) {
        const it = sc.items.find(x => x.id === itemId);
        if (!it) return send(res, 404, { error: 'Item não encontrado.' });
        if (itemAction === 'delete') {
          sc.items = sc.items.filter(x => x.id !== itemId);
          save(); return send(res, 200, scheduleForMentor(sc));
        }
        // Editar/atualizar item preserva as marcações dos alunos.
        const day = b.day !== undefined ? normDayLoose(b.day) : it.day;
        const content = b.content !== undefined ? String(b.content).trim() : it.content;
        if (!day || !content) return send(res, 400, { error: 'Item inválido: informe dia da semana e conteúdo.' });
        it.day = day; it.content = content;
        if (b.type !== undefined) it.type = normScheduleType(b.type) || 'Outra';
        if (b.time !== undefined) it.time = String(b.time || '').trim().slice(0, 40);
        save(); return send(res, 200, scheduleForMentor(sc));
      }
      return send(res, 400, { error: 'Ação inválida.' });
    }
    if (p === '/api/mentor/materials' && req.method === 'POST') {
      if (!mentorOnly(req, res)) return;
      const b = await readBody(req);
      const buf = Buffer.from(b.base64 || '', 'base64');
      if (!buf.length) return send(res, 400, { error: 'Escolha o arquivo em PDF para enviar.' });
      if (buf.length > MATERIAL_MAX_BYTES) return send(res, 400, { error: 'Arquivo muito grande. O limite é de 20 MB por material.' });
      const safe = String(b.name || 'material.pdf').replace(/[^\w.\- ]/g, '_');
      if (!/\.pdf$/i.test(safe) || buf.slice(0, 4).toString() !== '%PDF') return send(res, 400, { error: 'Envie um arquivo em PDF válido.' });
      const file = id() + '-' + safe;
      fs.writeFileSync(path.join(UPLOADS, file), buf);
      const m = { id: id(), title: String(b.title || '').trim() || safe.replace(/\.pdf$/i, ''),
        type: MATERIAL_TYPES.includes(b.type) ? b.type : 'Outro',
        mentoriaId: b.mentoriaId || null, name: safe, file, size: buf.length,
        createdAt: new Date().toISOString() };
      db.materials.push(m); save(); return send(res, 200, materialPublic(m));
    }
    const libMatMatch = p.match(/^\/api\/mentor\/materials\/([a-f0-9]+)(\/delete)?$/);
    if (libMatMatch && (req.method === 'DELETE' || (req.method === 'POST' && libMatMatch[2]))) {
      if (!mentorOnly(req, res)) return;
      const m = db.materials.find(x => x.id === libMatMatch[1]);
      if (!m) return send(res, 404, { error: 'Material não encontrado.' });
      db.materials = db.materials.filter(x => x.id !== m.id);
      try { fs.unlinkSync(path.join(UPLOADS, m.file)); } catch {}
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/mentor/exams' && req.method === 'POST') {
      if (!mentorOnly(req, res)) return;
      const b = await readBody(req);
      const e = {
        id: id(), title: b.title, mentoriaId: b.mentoriaId || null,
        totalQuestions: Number(b.totalQuestions) || 60, alternatives: b.alternatives === 'ABCD' ? 'ABCD' : 'ABCDE',
        minutes: Number(b.minutes) || 240, materials: [], questions: [], key: [], keyReleased: false,
      };
      db.exams.push(e); save(); return send(res, 200, e);
    }
    const examMatch = p.match(/^\/api\/mentor\/exams\/([a-f0-9]+)\/(key|questions|materials)$/);
    if (examMatch && req.method === 'POST') {
      if (!mentorOnly(req, res)) return;
      const e = db.exams.find(x => x.id === examMatch[1]);
      if (!e) return send(res, 404, { error: 'Simulado não encontrado.' });
      const b = await readBody(req);
      if (examMatch[2] === 'key') {
        // b.key: [{n, correct, subject}] — gabarito oficial cadastrado uma vez
        e.key = (b.key || []).map(k => ({ n: Number(k.n), correct: String(k.correct).toUpperCase(), subject: k.subject || 'Geral' }));
        e.totalQuestions = e.key.length || e.totalQuestions;
        e.keyReleased = true;
      } else if (examMatch[2] === 'questions') {
        e.questions = (b.questions || []).map(q => ({ id: id(), subject: q.subject || 'Geral', statement: q.statement, options: q.options, correct: String(q.correct).toUpperCase(), explanation: q.explanation || '' }));
      } else {
        // material em PDF: {kind: prova|folha|discursiva|material, name, base64}
        const buf = Buffer.from(b.base64 || '', 'base64');
        if (buf.length > MATERIAL_MAX_BYTES) return send(res, 400, { error: 'Arquivo muito grande. O limite é de 20 MB por material.' });
        const safe = (b.name || 'material.pdf').replace(/[^\w.\- ]/g, '_');
        const file = id() + '-' + safe;
        fs.writeFileSync(path.join(UPLOADS, file), buf);
        e.materials.push({ id: id(), kind: b.kind || 'material', name: safe, file });
      }
      save(); return send(res, 200, e);
    }
    // ---------- aluno ----------
    if (p === '/api/student/state' && req.method === 'GET') {
      const s = studentOnly(req, res); if (!s) return;
      const st = db.students.find(x => x.id === s.studentId);
      const exams = db.exams.filter(e => !e.mentoriaId || e.mentoriaId === st.mentoriaId).map(examForStudent);
      const attempts = db.attempts.filter(a => a.studentId === st.id);
      const mentoria = db.mentorias.find(m => m.id === st.mentoriaId);
      const goals = db.goals.filter(g => goalEligible(g, st))
        .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
        .map(g => goalForStudent(g, st));
      const schedules = db.schedules.filter(sc => scheduleEligible(sc, st))
        .map(sc => scheduleForStudent(sc, st));
      const materials = db.materials.filter(m => materialEligible(m, st)).map(materialPublic);
      return send(res, 200, { name: st.name, mentoria: mentoria ? mentoria.name : '', exams, attempts, goals, schedules, materials });
    }
    const goalToggleMatch = p.match(/^\/api\/student\/goals\/([a-f0-9]+)\/toggle$/);
    if (goalToggleMatch && req.method === 'POST') {
      const s = studentOnly(req, res); if (!s) return;
      const st = db.students.find(x => x.id === s.studentId);
      const g = db.goals.find(x => x.id === goalToggleMatch[1]);
      if (!g || !goalEligible(g, st)) return send(res, 404, { error: 'Meta não encontrada.' });
      const b = await readBody(req);
      g.doneBy = g.doneBy || {};
      if (b.done) g.doneBy[st.id] = new Date().toISOString(); else delete g.doneBy[st.id];
      save(); return send(res, 200, goalForStudent(g, st));
    }
    const schedToggleMatch = p.match(/^\/api\/student\/schedules\/([a-f0-9]+)\/items\/([a-f0-9]+)\/toggle$/);
    if (schedToggleMatch && req.method === 'POST') {
      const s = studentOnly(req, res); if (!s) return;
      const st = db.students.find(x => x.id === s.studentId);
      const sc = db.schedules.find(x => x.id === schedToggleMatch[1]);
      if (!sc || !scheduleEligible(sc, st)) return send(res, 404, { error: 'Cronograma não encontrado.' });
      const it = sc.items.find(x => x.id === schedToggleMatch[2]);
      if (!it) return send(res, 404, { error: 'Item não encontrado.' });
      const b = await readBody(req);
      it.doneBy = it.doneBy || {};
      if (b.done) it.doneBy[st.id] = new Date().toISOString(); else delete it.doneBy[st.id];
      save(); return send(res, 200, scheduleForStudent(sc, st));
    }
    const submitMatch = p.match(/^\/api\/student\/exams\/([a-f0-9]+)\/submit$/);
    if (submitMatch && req.method === 'POST') {
      const s = studentOnly(req, res); if (!s) return;
      const st = db.students.find(x => x.id === s.studentId);
      const e = db.exams.find(x => x.id === submitMatch[1]);
      if (!e || (e.mentoriaId && e.mentoriaId !== st.mentoriaId)) return send(res, 404, { error: 'Simulado não encontrado.' });
      const b = await readBody(req);
      if (b.type === 'gabarito' && !e.keyReleased) return send(res, 400, { error: 'Gabarito ainda não liberado pelo mentor.' });
      const attempt = scoreAttempt(st, e, b.type, b.answers || []);
      return send(res, 200, attempt); // correção só depois da entrega
    }
    const matMatch = p.match(/^\/api\/materials\/([a-f0-9]+)$/);
    if (matMatch && req.method === 'GET') {
      const s = sessionOf(req);
      if (!s) return send(res, 401, { error: 'Entre para baixar.' });
      const lib = db.materials.find(x => x.id === matMatch[1]);
      if (lib) {
        if (s.role === 'student') {
          const st = db.students.find(x => x.id === s.studentId);
          if (!st || !materialEligible(lib, st)) return send(res, 403, { error: 'Sem acesso a este material.' });
        }
        res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${lib.name}"` });
        return res.end(fs.readFileSync(path.join(UPLOADS, lib.file)));
      }
      for (const e of db.exams) {
        const m = (e.materials || []).find(x => x.id === matMatch[1]);
        if (m) {
          if (s.role === 'student') {
            const st = db.students.find(x => x.id === s.studentId);
            if (e.mentoriaId && e.mentoriaId !== st.mentoriaId) return send(res, 403, { error: 'Sem acesso.' });
          }
          res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${m.name}"` });
          return res.end(fs.readFileSync(path.join(UPLOADS, m.file)));
        }
      }
      return send(res, 404, { error: 'Material não encontrado.' });
    }
    send(res, 404, { error: 'Não encontrado.' });
  } catch (err) { send(res, 500, { error: String(err.message || err) }); }
});
server.listen(PORT, () => console.log(`Plataforma da Mentoria LJ em http://localhost:${PORT}`));

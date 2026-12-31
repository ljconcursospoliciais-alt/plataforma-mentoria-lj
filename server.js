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
    trainings: [], checkins: [],
  };
}
function id() { return crypto.randomBytes(8).toString('hex'); }
let db;
try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
catch { db = seed(); save(); }
// Migração segura: dados antigos podem não ter campos novos.
for (const k of ['mentorias','students','subjects','exams','attempts','goals','schedules','materials','trainings','checkins']) if (!Array.isArray(db[k])) db[k] = [];
for (const g of db.goals) if (!g.doneBy || typeof g.doneBy !== 'object') g.doneBy = {};
for (const sc of db.schedules) {
  if (!Array.isArray(sc.items)) sc.items = [];
  for (const it of sc.items) if (!it.doneBy || typeof it.doneBy !== 'object') it.doneBy = {};
}
for (const st of db.students) if (!st.profile || typeof st.profile !== 'object') st.profile = { hoursPerDay: '', studyDays: '', subjectGoals: '' };
for (const a of db.attempts) for (const it of (a.items || [])) {
  if (!it.theme) it.theme = it.subject || 'Geral';
  if (it.reason === undefined) it.reason = '';
}
function save() { fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)); }

/* ---------------- Seed permanente: Simulado PPPE 01 ----------------
   Vive no código (simulado-pppe-01.js), então sobrevive a redeploy no
   Render gratuito, que zera o disco. Idempotente: só cria se ainda não
   existir na mentoria PPPE; nunca duplica nem apaga dados existentes. */
const SIMULADO_PPPE_01 = require('./simulado-pppe-01');
function ensureSimuladoPppe01() {
  let pppe = db.mentorias.find(m => /pppe|polícia penal de pernambuco/i.test(`${m.name || ''} ${m.exam || ''}`));
  if (!pppe) {
    pppe = { id: id(), name: 'Mentoria PPPE', exam: 'Polícia Penal de Pernambuco', banca: 'Cebraspe', examDate: '2027-03-21' };
    db.mentorias.push(pppe);
  }
  // PDFs versionados no repositório (materiais/), servidos com controle de
  // acesso pela rota /api/materials/:id — não são arquivos públicos.
  const seedMaterials = [
    { id: '99010000000000a1', kind: 'prova', name: 'simulado-pppe-01-prova.pdf', repoFile: 'materiais/simulado-pppe-01-prova.pdf' },
    { id: '99010000000000a2', kind: 'gabarito comentado', name: 'simulado-pppe-01-gabarito-comentado.pdf', repoFile: 'materiais/simulado-pppe-01-gabarito-comentado.pdf', releaseAfterAttempt: true },
  ];
  const existing = db.exams.find(e => e.seedId === SIMULADO_PPPE_01.seedId
    || (e.mentoriaId === pppe.id && e.title === SIMULADO_PPPE_01.title));
  if (existing) {
    // Atualização sem duplicar: garante PDFs e discursiva em simulado já criado.
    let changed = false;
    existing.materials = existing.materials || [];
    for (const m of seedMaterials) if (!existing.materials.some(x => x.id === m.id)) { existing.materials.push(m); changed = true; }
    if (!existing.discursive) { existing.discursive = SIMULADO_PPPE_01.discursive; changed = true; }
    if (!existing.seedId) { existing.seedId = SIMULADO_PPPE_01.seedId; changed = true; }
    return changed;
  }
  const questions = SIMULADO_PPPE_01.questions.map(q => ({
    id: `pppe01-q${String(q.n).padStart(2, '0')}`,
    subject: q.subject, theme: q.theme, level: q.level,
    statement: q.statement, options: q.options, correct: q.correct,
    explanation: q.explanation, origin: 'Questão autoral LJ, padrão Cebraspe', originType: '',
  }));
  db.exams.push({
    id: '9901000000000001', seedId: SIMULADO_PPPE_01.seedId,
    title: SIMULADO_PPPE_01.title, mentoriaId: pppe.id,
    totalQuestions: questions.length, alternatives: 'ABCDE',
    minutes: SIMULADO_PPPE_01.minutes, materials: seedMaterials, questions,
    // Gabarito para marcação (1 até a última), liberado desde o início:
    key: questions.map((q, i) => ({ n: i + 1, correct: q.correct, subject: q.subject, theme: q.theme, explanation: q.explanation })),
    keyReleased: true,
    // Discursiva: proposta visível ao aluno; espelho só no estado do mentor.
    discursive: SIMULADO_PPPE_01.discursive,
    createdAt: new Date().toISOString(),
  });
  return true;
}
if (ensureSimuladoPppe01()) save();

/* ---------------- Seed permanente: Semana Zero GCM Imperatriz ----------------
   Encontro online no sábado 09/01/2027, simulado diagnóstico no domingo
   10/01/2027 e semana de análise do perfil, ficha e metas. Vive no código
   (semana-zero-gcm.js), sobrevive a redeploy no Render gratuito. Idempotente:
   cria uma única vez, atualiza o conteúdo dos itens e metas do seed sem
   duplicar, remove itens e metas obsoletos de versões anteriores do seed e
   preserva as marcações dos alunos. */
const SEMANA_ZERO_GCM = require('./semana-zero-gcm');
function ensureSemanaZeroGcm() {
  let gcm = db.mentorias.find(m => /gcm|imperatriz/i.test(`${m.name || ''} ${m.exam || ''}`));
  let changed = false;
  if (!gcm) {
    gcm = { id: id(), name: 'Mentoria GCM Imperatriz', exam: 'GCM Imperatriz/MA', banca: 'FSADU', examDate: '2027-04-04' };
    db.mentorias.push(gcm); changed = true;
  }
  let sc = db.schedules.find(x => x.seedId === SEMANA_ZERO_GCM.seedId
    || x.id === '9902000000000001'
    || (x.mentoriaId === gcm.id && /^Semana Zero/.test(x.title || '')));
  if (!sc) {
    sc = { id: '9902000000000001', seedId: SEMANA_ZERO_GCM.seedId, title: SEMANA_ZERO_GCM.title,
      mentoriaId: gcm.id, startDate: SEMANA_ZERO_GCM.startDate,
      createdAt: new Date().toISOString(),
      items: SEMANA_ZERO_GCM.items.map(it => ({ ...it, doneBy: {} })) };
    db.schedules.push(sc); changed = true;
  } else {
    if (sc.seedId !== SEMANA_ZERO_GCM.seedId) { sc.seedId = SEMANA_ZERO_GCM.seedId; changed = true; }
    if (sc.title !== SEMANA_ZERO_GCM.title) { sc.title = SEMANA_ZERO_GCM.title; changed = true; }
    if (sc.mentoriaId !== gcm.id) { sc.mentoriaId = gcm.id; changed = true; }
    if (sc.startDate !== SEMANA_ZERO_GCM.startDate) { sc.startDate = SEMANA_ZERO_GCM.startDate; changed = true; }
    sc.items = sc.items || [];
    const seedItemIds = new Set(SEMANA_ZERO_GCM.items.map(it => it.id));
    const beforeItems = sc.items.length;
    sc.items = sc.items.filter(x => seedItemIds.has(x.id));
    if (sc.items.length !== beforeItems) changed = true;
    for (const it of SEMANA_ZERO_GCM.items) {
      const cur = sc.items.find(x => x.id === it.id);
      if (!cur) { sc.items.push({ ...it, doneBy: {} }); changed = true; }
      else {
        for (const k of ['day', 'date', 'type', 'time', 'content']) {
          if (cur[k] !== it[k]) { cur[k] = it[k]; changed = true; }
        }
        if (!cur.doneBy) { cur.doneBy = {}; changed = true; }
      }
    }
    sc.items.sort((a, b) => SEMANA_ZERO_GCM.items.findIndex(i => i.id === a.id)
      - SEMANA_ZERO_GCM.items.findIndex(i => i.id === b.id));
  }
  const seedGoalIds = new Set(SEMANA_ZERO_GCM.goals.map(g => g.seedId));
  const beforeGoals = db.goals.length;
  db.goals = db.goals.filter(x => !(x.seedId && x.seedId.startsWith('semana-zero-gcm-')
    && !seedGoalIds.has(x.seedId)));
  if (db.goals.length !== beforeGoals) changed = true;
  for (const g of SEMANA_ZERO_GCM.goals) {
    const cur = db.goals.find(x => x.seedId === g.seedId || x.id === g.id);
    if (!cur) {
      db.goals.push({ id: g.id, seedId: g.seedId, title: g.title, mentoriaId: gcm.id,
        type: g.type, description: g.description, dueDate: g.dueDate,
        createdAt: new Date().toISOString(), doneBy: {} });
      changed = true;
    } else {
      const fields = { seedId: g.seedId, title: g.title, mentoriaId: gcm.id,
        type: g.type, description: g.description, dueDate: g.dueDate };
      for (const [k, v] of Object.entries(fields)) {
        if (cur[k] !== v) { cur[k] = v; changed = true; }
      }
      if (!cur.doneBy) { cur.doneBy = {}; changed = true; }
    }
  }
  return changed;
}
if (ensureSemanaZeroGcm()) save();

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
const publicStudent = s => ({ id: s.id, name: s.name, mentoriaId: s.mentoriaId, active: s.active !== false, hasCode: !!s.codeHash,
  profile: { hoursPerDay: (s.profile || {}).hoursPerDay || '', studyDays: (s.profile || {}).studyDays || '', subjectGoals: (s.profile || {}).subjectGoals || '' } });
const examForStudent = (e, student) => ({
  id: e.id, title: e.title, mentoriaId: e.mentoriaId, totalQuestions: e.totalQuestions,
  alternatives: e.alternatives, minutes: e.minutes, keyReleased: !!e.keyReleased,
  // Gabarito comentado em PDF só aparece depois da primeira entrega do aluno:
  materials: (e.materials || [])
    .filter(m => !m.releaseAfterAttempt || (student && db.attempts.some(a => a.examId === e.id && a.studentId === student.id)))
    .map(m => ({ id: m.id, kind: m.kind, name: m.name })),
  // Discursiva: só a proposta ao aluno, NUNCA o espelho de correção:
  discursive: e.discursive ? { prompt: e.discursive.prompt, lines: e.discursive.lines, points: e.discursive.points } : null,
  // NUNCA enviar letra correta nem comentário antes da entrega:
  questions: (e.questions || []).map(q => ({ id: q.id, subject: q.subject, theme: q.theme || q.subject, level: q.level || '', statement: q.statement, options: q.options })),
});
const GOAL_TYPES = ['Lei seca', 'Revisão 24h', 'Revisão 7d', 'Revisão 30d', 'Outra'];
const todayStr = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date());
/* ---------------- Datas, revisões automáticas, constância e erros ---------------- */
const isDateStr = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));
function addDays(dateStr, n) {
  const base = isDateStr(dateStr) ? dateStr : todayStr();
  const d = new Date(base + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function mondayOf(dateStr) {
  const d = new Date((isDateStr(dateStr) ? dateStr : todayStr()) + 'T12:00:00Z');
  const dow = d.getUTCDay(); // 0 domingo
  d.setUTCDate(d.getUTCDate() - ((dow + 6) % 7));
  return d.toISOString().slice(0, 10);
}
// Gera Revisão 24h/7d/30d ligadas a um conteúdo novo. Não duplica a mesma revisão.
function generateRevisions({ baseDate, content, mentoriaId, description }) {
  const created = [];
  const label = String(content || '').trim().slice(0, 120) || 'conteúdo novo';
  for (const [type, days] of [['Revisão 24h', 1], ['Revisão 7d', 7], ['Revisão 30d', 30]]) {
    const title = `${type} — ${label}`;
    const dueDate = addDays(baseDate, days);
    if (db.goals.some(g => g.title === title && g.dueDate === dueDate && (g.mentoriaId || null) === (mentoriaId || null))) continue;
    const g = { id: id(), title, mentoriaId: mentoriaId || null, type,
      description: description || `Revisão automática do conteúdo: ${label}. Revisão vencida vem antes de conteúdo novo.`,
      dueDate, createdAt: new Date().toISOString(), doneBy: {}, autoRevision: true };
    db.goals.push(g); created.push(g);
  }
  return created;
}
function checkinSummary(studentId) {
  const today = todayStr();
  const monday = mondayOf(today);
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const mine = db.checkins.filter(c => c.studentId === studentId);
  const week = weekDates.map(date => {
    const c = mine.find(x => x.date === date);
    return { date, hours: c ? c.hours : null, questions: c ? c.questions : null, launched: !!c };
  });
  const launched = week.filter(d => d.launched && (d.hours > 0 || d.questions > 0));
  const todayEntry = mine.find(c => c.date === today) || null;
  const yesterdayEntry = mine.find(c => c.date === addDays(today, -1)) || null;
  return {
    today, monday, week,
    todayEntry: todayEntry ? { date: todayEntry.date, hours: todayEntry.hours, questions: todayEntry.questions } : null,
    daysStudied: launched.length,
    totalHours: Math.round(week.reduce((s, d) => s + (d.hours || 0), 0) * 10) / 10,
    totalQuestions: week.reduce((s, d) => s + (d.questions || 0), 0),
    missingToday: !todayEntry, missingYesterday: !yesterdayEntry,
  };
}
const ERROR_REASONS = ['conteúdo', 'leitura', 'palavra trocada', 'outro'];
function errorNotebook(studentId) {
  const items = [];
  for (const a of db.attempts.filter(x => x.studentId === studentId)) {
    for (const it of (a.items || [])) {
      if (it.hit && it.confidence === 'certeza') continue;
      items.push({ attemptId: a.id, examTitle: a.examTitle, kind: a.kind || 'simulado', createdAt: a.createdAt,
        n: it.n, subject: it.subject || 'Geral', theme: it.theme || it.subject || 'Geral',
        letter: it.letter || '', correct: it.correct, confidence: it.confidence, hit: !!it.hit,
        reason: it.reason || '', explanation: it.explanation || '' });
    }
  }
  const missesByTheme = {};
  for (const i of items) if (!i.hit) missesByTheme[i.theme] = (missesByTheme[i.theme] || 0) + 1;
  for (const i of items) { i.themeMisses = missesByTheme[i.theme] || 0; i.recurrent = i.themeMisses >= 2; }
  const recurrentThemes = Object.entries(missesByTheme).filter(([, n]) => n >= 2)
    .map(([theme, misses]) => ({ theme, misses })).sort((a, b) => b.misses - a.misses);
  return { items: items.reverse(), recurrentThemes };
}
function setErrorReason(studentId, attemptId, n, reason, theme) {
  if (reason && !ERROR_REASONS.includes(reason)) return { error: 'Motivo inválido. Use conteúdo, leitura, palavra trocada ou outro.' };
  const a = db.attempts.find(x => x.id === attemptId && x.studentId === studentId);
  if (!a) return { error: 'Entrega não encontrada.' };
  const it = (a.items || []).find(x => Number(x.n) === Number(n));
  if (!it) return { error: 'Questão não encontrada no caderno de erros.' };
  it.reason = reason || '';
  if (theme && String(theme).trim()) it.theme = String(theme).trim().slice(0, 120);
  save();
  return { ok: true, notebook: errorNotebook(studentId) };
}
/* ---------------- Treino diário de questões comentadas ---------------- */
const trainingEligible = (t, student) => !t.mentoriaId || t.mentoriaId === student.mentoriaId;
const trainingForStudent = t => ({
  id: t.id, title: t.title, mentoriaId: t.mentoriaId, createdAt: t.createdAt,
  // NUNCA enviar letra correta nem comentário antes da entrega:
  questions: (t.questions || []).map(q => ({ id: q.id, subject: q.subject, theme: q.theme || q.subject,
    statement: q.statement, options: q.options, origin: q.origin || '', originType: q.originType || '' })),
});
const trainingForMentor = t => ({ ...t,
  attempts: db.attempts.filter(a => a.examId === t.id).length });
function cleanTrainingQuestion(q) {
  const options = (Array.isArray(q && q.options) ? q.options : []).map(o => String(o || '').trim()).filter(Boolean);
  const statement = String((q && q.statement) || '').trim();
  const correct = String((q && q.correct) || '').trim().toUpperCase();
  if (!statement) return null;
  if (options.length < 4 || options.length > 5) return null;
  if (!'ABCDE'.slice(0, options.length).includes(correct)) return null;
  return { id: id(), subject: String(q.subject || 'Geral').trim() || 'Geral',
    theme: String(q.theme || q.subject || 'Geral').trim() || 'Geral',
    statement, options, correct,
    explanation: String(q.explanation || '').trim(),
    origin: String(q.origin || '').trim().slice(0, 160),
    originType: q.originType === 'adaptada' ? 'adaptada' : (q.originType === 'real' ? 'real' : '') };
}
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
    ...(isDateStr(b.date) ? { date: b.date } : {}),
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
// Itens com data (ex.: Semana Zero, que começa no sábado) ordenam pela data;
// sem data, vale a ordem segunda a domingo.
const sortedItems = sc => [...(sc.items || [])].sort((a, b) =>
  String(a.date || '').localeCompare(String(b.date || '')) || dayIndex(a.day) - dayIndex(b.day));
const scheduleForStudent = (sc, student) => {
  const items = sortedItems(sc).map(it => ({
    id: it.id, day: it.day, date: it.date || '', content: it.content, type: it.type, time: it.time || '',
    done: !!(it.doneBy && it.doneBy[student.id]),
    doneAt: (it.doneBy && it.doneBy[student.id]) || null,
  }));
  const doneCount = items.filter(i => i.done).length;
  return { id: sc.id, title: sc.title, mentoriaId: sc.mentoriaId, startDate: sc.startDate || '', items,
    doneCount, totalItems: items.length,
    pct: items.length ? Math.round(100 * doneCount / items.length) : 0 };
};
const scheduleForMentor = sc => {
  const eligible = db.students.filter(st => st.active !== false && scheduleEligible(sc, st));
  const items = sortedItems(sc).map(it => {
    const doneStudents = eligible.filter(st => it.doneBy && it.doneBy[st.id]);
    const pending = eligible.filter(st => !(it.doneBy && it.doneBy[st.id]));
    return { id: it.id, day: it.day, date: it.date || '', content: it.content, type: it.type, time: it.time || '',
      doneCount: doneStudents.length, totalStudents: eligible.length,
      pendingNames: pending.map(st => st.name) };
  });
  const studentProgress = eligible.map(st => {
    const done = (sc.items || []).filter(it => it.doneBy && it.doneBy[st.id]).length;
    const total = (sc.items || []).length;
    return { id: st.id, name: st.name, done, total, pct: total ? Math.round(100 * done / total) : 0 };
  }).sort((a, b) => a.pct - b.pct || a.name.localeCompare(b.name, 'pt-BR'));
  return { id: sc.id, title: sc.title, mentoriaId: sc.mentoriaId, startDate: sc.startDate || '', createdAt: sc.createdAt,
    items, totalItems: items.length, totalStudents: eligible.length, studentProgress };
};
/* ---------------- Materiais de lei seca e resumos ---------------- */
const MATERIAL_TYPES = ['Lei seca', 'Resumo para revisão', 'Outro'];
const MATERIAL_MAX_BYTES = 20 * 1024 * 1024;
const materialEligible = (m, student) => !m.mentoriaId || m.mentoriaId === student.mentoriaId;
const materialPublic = m => ({ id: m.id, title: m.title, type: m.type, mentoriaId: m.mentoriaId, name: m.name, size: m.size || 0, createdAt: m.createdAt });
function scoreAttempt(student, exam, type, answers, kind = 'simulado') {
  // answers: [{n, letter, confidence}] gabarito | [{questionId, letter, confidence, reason}] plataforma/treino
  let items = [];
  if (type === 'gabarito') {
    items = (exam.key || []).map(k => {
      const a = answers.find(x => Number(x.n) === k.n) || {};
      return { n: k.n, subject: k.subject || 'Geral', theme: k.theme || k.subject || 'Geral', correct: k.correct, explanation: k.explanation || '', letter: (a.letter || '').toUpperCase(), confidence: a.confidence || 'duvida', reason: ERROR_REASONS.includes(a.reason) ? a.reason : '' };
    });
  } else {
    items = (exam.questions || []).map((q, i) => {
      const a = answers.find(x => x.questionId === q.id) || {};
      return { n: i + 1, subject: q.subject || 'Geral', theme: q.theme || q.subject || 'Geral', correct: q.correct, explanation: q.explanation || '', origin: q.origin || '', originType: q.originType || '', letter: (a.letter || '').toUpperCase(), confidence: a.confidence || 'duvida', reason: ERROR_REASONS.includes(a.reason) ? a.reason : '' };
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
  const attempt = { id: id(), studentId: student.id, examId: exam.id, examTitle: exam.title, type, kind, items, hits, total: items.length, bySubject, createdAt: new Date().toISOString() };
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
        students: db.students.map(s => ({ ...publicStudent(s), checkin: checkinSummary(s.id), errorNotebook: errorNotebook(s.id) })),
        exams: db.exams, goals: db.goals.map(goalForMentor),
        schedules: db.schedules.map(scheduleForMentor), materials: db.materials.map(materialPublic),
        trainings: db.trainings.map(trainingForMentor),
        attempts: db.attempts.map(a => ({ id: a.id, studentId: a.studentId, examTitle: a.examTitle, kind: a.kind || 'simulado', hits: a.hits, total: a.total, bySubject: a.bySubject, createdAt: a.createdAt })),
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
      const st = { id: id(), name: b.name, mentoriaId: b.mentoriaId, codeSalt: salt, codeHash: hash, active: true,
        profile: { hoursPerDay: String((b.profile || {}).hoursPerDay || '').trim().slice(0, 40),
          studyDays: String((b.profile || {}).studyDays || '').trim().slice(0, 120),
          subjectGoals: String((b.profile || {}).subjectGoals || '').trim().slice(0, 500) } };
      db.students.push(st); save();
      return send(res, 200, { student: publicStudent(st), code }); // código mostrado uma única vez
    }
    const codeMatch = p.match(/^\/api\/mentor\/students\/([a-f0-9]+)\/(new-code|revoke|profile)$/);
    if (codeMatch && req.method === 'POST') {
      if (!mentorOnly(req, res)) return;
      const st = db.students.find(s => s.id === codeMatch[1]);
      if (!st) return send(res, 404, { error: 'Aluno não encontrado.' });
      if (codeMatch[2] === 'profile') {
        const b = await readBody(req);
        st.profile = { hoursPerDay: String(b.hoursPerDay || '').trim().slice(0, 40),
          studyDays: String(b.studyDays || '').trim().slice(0, 120),
          subjectGoals: String(b.subjectGoals || '').trim().slice(0, 500) };
        save(); return send(res, 200, { ok: true, student: publicStudent(st) });
      }
      if (codeMatch[2] === 'revoke') { st.active = false; st.codeHash = null; save(); return send(res, 200, { ok: true }); }
      const code = 'LJ-' + crypto.randomBytes(4).toString('hex').toUpperCase();
      const { salt, hash } = hashCode(code);
      st.codeSalt = salt; st.codeHash = hash; st.active = true; save();
      return send(res, 200, { code });
    }
    const mentorErrorMatch = p.match(/^\/api\/mentor\/students\/([a-f0-9]+)\/errors\/reason$/);
    if (mentorErrorMatch && req.method === 'POST') {
      if (!mentorOnly(req, res)) return;
      const b = await readBody(req);
      const r = setErrorReason(mentorErrorMatch[1], b.attemptId, b.n, b.reason, b.theme);
      if (r.error) return send(res, 400, { error: r.error });
      return send(res, 200, r);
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
      db.goals.push(g);
      let revisions = [];
      if (b.generateRevisions && !g.type.startsWith('Revisão')) {
        revisions = generateRevisions({ baseDate: g.dueDate || todayStr(), content: g.title,
          mentoriaId: g.mentoriaId, description: g.description ? `Revisão automática de: ${g.title}. ${g.description}` : '' });
      }
      save(); return send(res, 200, { ...goalForMentor(g), revisions: revisions.map(goalForMentor) });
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
      const startDate = isDateStr(b.startDate) ? b.startDate : mondayOf(todayStr());
      const sc = { id: id(), title, mentoriaId: b.mentoriaId || null, startDate,
        createdAt: new Date().toISOString(), items };
      db.schedules.push(sc);
      let revisions = [];
      if (b.generateRevisions) {
        for (const it of items) {
          if (it.type === 'Teoria' || it.type === 'Lei seca') {
            revisions.push(...generateRevisions({ baseDate: addDays(startDate, dayIndex(it.day)),
              content: it.content, mentoriaId: sc.mentoriaId }));
          }
        }
      }
      save(); return send(res, 200, { ...scheduleForMentor(sc), revisions: revisions.map(goalForMentor) });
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
        sc.items.push(it);
        let revisions = [];
        if (b.generateRevisions && (it.type === 'Teoria' || it.type === 'Lei seca')) {
          revisions = generateRevisions({ baseDate: addDays(sc.startDate || mondayOf(todayStr()), dayIndex(it.day)),
            content: it.content, mentoriaId: sc.mentoriaId });
        }
        save(); return send(res, 200, { ...scheduleForMentor(sc), revisions: revisions.map(goalForMentor) });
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
    if (p === '/api/mentor/trainings' && req.method === 'POST') {
      if (!mentorOnly(req, res)) return;
      const b = await readBody(req);
      const title = String(b.title || '').trim() || 'Treino diário de questões comentadas';
      const raw = Array.isArray(b.questions) ? b.questions : [];
      if (!raw.length) return send(res, 400, { error: 'Adicione pelo menos uma questão ao treino.' });
      const questions = [];
      for (let i = 0; i < raw.length; i++) {
        const q = cleanTrainingQuestion(raw[i]);
        if (!q) return send(res, 400, { error: `Questão ${i + 1} inválida: informe enunciado, de 4 a 5 alternativas preenchidas e a letra correta dentro das alternativas.` });
        questions.push(q);
      }
      const t = { id: id(), title, mentoriaId: b.mentoriaId || null, questions, createdAt: new Date().toISOString() };
      db.trainings.push(t); save(); return send(res, 200, trainingForMentor(t));
    }
    const trainingDelMatch = p.match(/^\/api\/mentor\/trainings\/([a-f0-9]+)(\/delete)?$/);
    if (trainingDelMatch && (req.method === 'DELETE' || (req.method === 'POST' && trainingDelMatch[2]))) {
      if (!mentorOnly(req, res)) return;
      const before = db.trainings.length;
      db.trainings = db.trainings.filter(t => t.id !== trainingDelMatch[1]);
      if (db.trainings.length === before) return send(res, 404, { error: 'Treino não encontrado.' });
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
        e.questions = (b.questions || []).map(q => ({ id: id(), subject: q.subject || 'Geral', theme: q.theme || q.subject || 'Geral', statement: q.statement, options: q.options, correct: String(q.correct).toUpperCase(), explanation: q.explanation || '', origin: q.origin || '', originType: q.originType || '' }));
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
      const exams = db.exams.filter(e => !e.mentoriaId || e.mentoriaId === st.mentoriaId).map(e => examForStudent(e, st));
      const attempts = db.attempts.filter(a => a.studentId === st.id);
      const mentoria = db.mentorias.find(m => m.id === st.mentoriaId);
      const goals = db.goals.filter(g => goalEligible(g, st))
        .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
        .map(g => goalForStudent(g, st));
      const schedules = db.schedules.filter(sc => scheduleEligible(sc, st))
        .map(sc => scheduleForStudent(sc, st));
      const materials = db.materials.filter(m => materialEligible(m, st)).map(materialPublic);
      const trainings = db.trainings.filter(t => trainingEligible(t, st)).map(trainingForStudent);
      return send(res, 200, { name: st.name, mentoria: mentoria ? mentoria.name : '', exams, attempts, goals, schedules, materials,
        profile: publicStudent(st).profile, checkin: checkinSummary(st.id), trainings, errorNotebook: errorNotebook(st.id) });
    }
    if (p === '/api/student/checkin' && req.method === 'POST') {
      const s = studentOnly(req, res); if (!s) return;
      const st = db.students.find(x => x.id === s.studentId);
      const b = await readBody(req);
      const hours = Number(String(b.hours ?? '').replace(',', '.'));
      const questions = Number(b.questions);
      if (!Number.isFinite(hours) || hours < 0 || hours > 24) return send(res, 400, { error: 'Informe as horas estudadas hoje, de 0 a 24.' });
      if (!Number.isFinite(questions) || questions < 0 || questions > 10000 || !Number.isInteger(questions)) return send(res, 400, { error: 'Informe a quantidade de questões feitas hoje.' });
      const date = todayStr();
      let entry = db.checkins.find(c => c.studentId === st.id && c.date === date);
      if (entry) { entry.hours = Math.round(hours * 10) / 10; entry.questions = questions; entry.updatedAt = new Date().toISOString(); }
      else { entry = { id: id(), studentId: st.id, date, hours: Math.round(hours * 10) / 10, questions, createdAt: new Date().toISOString() }; db.checkins.push(entry); }
      save(); return send(res, 200, { ok: true, checkin: checkinSummary(st.id) });
    }
    if (p === '/api/student/errors/reason' && req.method === 'POST') {
      const s = studentOnly(req, res); if (!s) return;
      const b = await readBody(req);
      const r = setErrorReason(s.studentId, b.attemptId, b.n, b.reason, b.theme);
      if (r.error) return send(res, 400, { error: r.error });
      return send(res, 200, r);
    }
    const trainingSubmitMatch = p.match(/^\/api\/student\/trainings\/([a-f0-9]+)\/submit$/);
    if (trainingSubmitMatch && req.method === 'POST') {
      const s = studentOnly(req, res); if (!s) return;
      const st = db.students.find(x => x.id === s.studentId);
      const t = db.trainings.find(x => x.id === trainingSubmitMatch[1]);
      if (!t || !trainingEligible(t, st)) return send(res, 404, { error: 'Treino não encontrado.' });
      const b = await readBody(req);
      const attempt = scoreAttempt(st, t, 'plataforma', b.answers || [], 'treino');
      return send(res, 200, attempt); // comentário só depois da entrega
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
            if (!st || (e.mentoriaId && e.mentoriaId !== st.mentoriaId)) return send(res, 403, { error: 'Sem acesso a este material.' });
            if (m.releaseAfterAttempt && !db.attempts.some(a => a.examId === e.id && a.studentId === st.id)) {
              return send(res, 403, { error: 'Gabarito comentado liberado após a entrega do simulado.' });
            }
          }
          // Material do seed vive no repositório (materiais/); upload do mentor, em uploads/.
          const filePath = m.repoFile && m.repoFile.startsWith('materiais/')
            ? path.join(ROOT, m.repoFile) : path.join(UPLOADS, m.file);
          res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${m.name}"` });
          return res.end(fs.readFileSync(filePath));
        }
      }
      return send(res, 404, { error: 'Material não encontrado.' });
    }
    send(res, 404, { error: 'Não encontrado.' });
  } catch (err) { send(res, 500, { error: String(err.message || err) }); }
});
server.listen(PORT, () => console.log(`Plataforma da Mentoria LJ em http://localhost:${PORT}`));

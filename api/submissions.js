// Real-time Candidate Form Submissions API (/api/submissions)
// Enables standalone candidate application link (?mode=apply&room=xxx) to sync live into HR Workbench SmartSheet & WeCom group!
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const STORE_FILE = path.join(os.tmpdir(), 'recruit_ai_copilot_submissions.json');
const MAX_STORED = 200;

let memoryStore = null;

function loadStore() {
  if (memoryStore !== null) return memoryStore;
  try {
    if (fs.existsSync(STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_FILE, 'utf-8'));
      if (Array.isArray(parsed)) {
        memoryStore = parsed;
        return memoryStore;
      }
    }
  } catch {}
  memoryStore = [];
  return memoryStore;
}

function saveStore(items) {
  memoryStore = items.slice(0, MAX_STORED);
  try {
    fs.writeFileSync(STORE_FILE, JSON.stringify(memoryStore), 'utf-8');
  } catch {
    // Ignore disk write issues in read-only serverless environments; memory store remains active
  }
}

function sanitizeText(val, maxLen = 120) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

export async function handleSubmissionsRequest(method, body = {}, query = {}) {
  const room = sanitizeText(String(query.room || body?.room || 'default'), 32) || 'default';
  const list = loadStore();

  if (method === 'GET') {
    const since = Number(query.since || 0);
    const matched = list.filter((item) => item.room === room && (!since || item.submittedAt > since));
    return {
      status: 200,
      json: {
        ok: true,
        room,
        count: matched.length,
        submissions: matched,
      },
    };
  }

  if (method === 'DELETE') {
    const remaining = list.filter((item) => item.room !== room);
    saveStore(remaining);
    return { status: 200, json: { ok: true, clearedRoom: room } };
  }

  if (method !== 'POST') {
    return { status: 405, json: { ok: false, error: 'Method Not Allowed' } };
  }

  const name = sanitizeText(body?.name, 40);
  const rawPhone = sanitizeText(body?.phone, 30);
  const cleanDigits = rawPhone.replace(/\D/g, '');
  const phone = cleanDigits.length === 11 ? cleanDigits : rawPhone;
  const age = Math.min(60, Math.max(16, Number(body?.age) || 23));
  const university = sanitizeText(body?.university, 60);
  const educationRaw = sanitizeText(body?.education, 10);
  const education = ['大专', '本科', '硕士', '博士'].includes(educationRaw) ? educationRaw : '本科';
  const position = sanitizeText(body?.position, 50);
  const expectedSalary = sanitizeText(body?.expectedSalary, 30) || '面议';
  const selfIntro = sanitizeText(body?.selfIntro, 300);
  const skills = Array.isArray(body?.skills)
    ? body.skills.map((s) => sanitizeText(String(s), 24)).filter(Boolean).slice(0, 8)
    : sanitizeText(body?.skillsText, 160)
        .split(/[,，、/\s]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8);

  if (!name || !phone || !university || !position) {
    return {
      status: 200,
      json: {
        ok: false,
        error: '请完整填写姓名、手机号、毕业院校和求职岗位',
      },
    };
  }

  const now = Date.now();
  const existingIndex = list.findIndex((item) => item.room === room && item.phone === phone);

  const record = {
    submissionId: existingIndex >= 0 ? list[existingIndex].submissionId : `SUB-${now.toString().slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`,
    room,
    name,
    phone,
    age,
    university,
    education,
    position,
    expectedSalary,
    skills: skills.length > 0 ? skills : ['表单投递'],
    selfIntro,
    resumeFileName: sanitizeText(body?.resumeFileName, 80) || null,
    submittedAt: now,
    isDuplicateUpdate: existingIndex >= 0,
  };

  let nextList;
  if (existingIndex >= 0) {
    nextList = [...list];
    nextList.splice(existingIndex, 1);
    nextList.unshift(record);
  } else {
    nextList = [record, ...list];
  }

  saveStore(nextList);

  return {
    status: 200,
    json: {
      ok: true,
      submission: record,
      isDuplicateUpdate: record.isDuplicateUpdate,
    },
  };
}

export default async function handler(req, res) {
  let body = req.body;
  if (typeof body === 'string' && body.length > 0) {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  const result = await handleSubmissionsRequest(req.method, body, req.query || {});
  res.status(result.status).json(result.json);
}

import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  FileUp,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { STANDARD_POSITIONS, PROVIDER_CONFIGS } from '../mockData';
import { parseDocxFile, parsePdfFile } from '../documentParser';
import { analyzeMessageWithAi } from '../aiEngine';
import { LlmSettings } from '../types';

interface CandidateApplyPageProps {
  room: string;
}

const DEFAULT_SETTINGS: LlmSettings = {
  provider: 'bailian',
  apiKey: '',
  baseUrl: PROVIDER_CONFIGS.bailian.baseUrl,
  model: PROVIDER_CONFIGS.bailian.model,
  visionModel: PROVIDER_CONFIGS.bailian.visionModel,
  wecomWebhookUrl: '',
  autoSyncWebhook: false,
};

export const CandidateApplyPage: React.FC<CandidateApplyPageProps> = ({ room }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [age, setAge] = useState('23');
  const [university, setUniversity] = useState('');
  const [education, setEducation] = useState<'大专' | '本科' | '硕士' | '博士'>('本科');
  const [positionSelect, setPositionSelect] = useState<string>(STANDARD_POSITIONS[0]);
  const [customPosition, setCustomPosition] = useState('');
  const [expectedSalary, setExpectedSalary] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [selfIntro, setSelfIntro] = useState('');
  const [resumeFileName, setResumeFileName] = useState<string | null>(null);

  const [parsingResume, setParsingResume] = useState(false);
  const [parseNotice, setParseNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<any | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleResumeAutoFill = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setParsingResume(true);
    setParseNotice(null);
    setErrorMsg(null);

    try {
      const lower = file.name.toLowerCase();
      let extractedText = '';
      let scannedImageUrl: string | undefined;

      if (file.type === 'application/pdf' || lower.endsWith('.pdf')) {
        const res = await parsePdfFile(file);
        extractedText = res.extractedText;
        if (res.isScannedPdf) scannedImageUrl = res.previewImageUrl;
      } else if (lower.endsWith('.docx')) {
        const res = await parseDocxFile(file);
        extractedText = res.extractedText;
      } else {
        extractedText = await file.text();
      }

      // Check if server has a hosted LLM key
      let hasServerKey = false;
      try {
        const statusResp = await fetch('/api/ai');
        const statusJson = await statusResp.json();
        hasServerKey = Boolean(statusJson?.hasServerKey);
      } catch {}

      const promptText = `@小助手 请解析这份候选人简历并提取基础字段：\n【附件简历文件名：${file.name}】\n${extractedText.slice(0, 4500)}`;

      const { schema } = await analyzeMessageWithAi({
        text: promptText,
        imageDataUrl: scannedImageUrl,
        hasAttachmentResume: true,
        candidates: [],
        sessionDraft: null,
        isPublicGroup: false,
        senderName: '求职者自助填表',
        llmSettings: DEFAULT_SETTINGS,
        hasServerKey,
      });

      if (schema.candidate_match.raw_name && schema.candidate_match.raw_name !== '新投递候选人') {
        setName(schema.candidate_match.raw_name);
      }
      if (schema.extracted_data.phone && schema.extracted_data.phone !== '待补充') {
        setPhone(schema.extracted_data.phone);
      }
      if (schema.extracted_data.age) {
        setAge(String(schema.extracted_data.age));
      }
      if (schema.extracted_data.university) {
        setUniversity(schema.extracted_data.university);
      }
      if (schema.extracted_data.education) {
        setEducation(schema.extracted_data.education);
      }
      if (schema.candidate_match.target_position) {
        const pos = schema.candidate_match.target_position;
        if (STANDARD_POSITIONS.includes(pos)) {
          setPositionSelect(pos);
          setCustomPosition('');
        } else {
          setPositionSelect('__custom__');
          setCustomPosition(pos);
        }
      }
      if (schema.extracted_data.expected_salary) {
        setExpectedSalary(schema.extracted_data.expected_salary);
      }
      if (schema.extracted_data.evaluation_tags?.length) {
        setSkillsText(schema.extracted_data.evaluation_tags.join(', '));
      }
      if (schema.extracted_data.evaluation_summary) {
        setSelfIntro(schema.extracted_data.evaluation_summary);
      }

      setResumeFileName(file.name);
      setParseNotice(`✨ AI 已从《${file.name}》自动识别并回填基础信息，请核对后提交`);
    } catch (err: any) {
      setErrorMsg(`简历自动识别失败：${err?.message || '请手动填写表单'}`);
    } finally {
      setParsingResume(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const finalPosition = positionSelect === '__custom__' ? customPosition.trim() : positionSelect;
    const cleanPhone = phone.replace(/\D/g, '');
    if (!name.trim()) return setErrorMsg('请填写您的姓名');
    if (cleanPhone.length !== 11 || !/^1[3-9]\d{9}$/.test(cleanPhone)) {
      return setErrorMsg('请填写正确的 11 位中国大陆手机号（用于 HR 联系与系统主键防重）');
    }
    if (!university.trim()) return setErrorMsg('请填写您的毕业或在读院校');
    if (!finalPosition) return setErrorMsg('请选择或填写求职岗位');

    setSubmitting(true);
    try {
      const resp = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          room,
          name: name.trim(),
          phone: cleanPhone,
          age: Number(age) || 23,
          university: university.trim(),
          education,
          position: finalPosition,
          expectedSalary: expectedSalary.trim() || '面议',
          skillsText: skillsText.trim(),
          selfIntro: selfIntro.trim(),
          resumeFileName,
        }),
      });
      const data = await resp.json();
      if (!data.ok) {
        setErrorMsg(data.error || '提交失败，请重试');
        return;
      }
      setSubmittedRecord(data.submission);
    } catch (err: any) {
      setErrorMsg(err?.message || '网络提交失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  };

  const backToWorkbenchUrl = (() => {
    try {
      const u = new URL(window.location.href);
      u.search = room && room !== 'default' ? `?room=${encodeURIComponent(room)}` : '';
      if (u.pathname === '/apply') u.pathname = '/';
      return u.toString();
    } catch {
      return '/';
    }
  })();

  if (submittedRecord) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-slate-50 to-teal-50 flex items-center justify-center p-4">
        <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl border border-emerald-100 overflow-hidden animate-fade-in-up">
          <div className="px-6 py-8 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                {submittedRecord.isDuplicateUpdate ? '应聘信息已更新同步！' : '应聘信息提交成功！'}
              </h1>
              <p className="text-xs text-slate-500 mt-1.5">
                您的档案已零人工实时同步至 <strong>腾讯智能表格《候选人主档案表》</strong>，并已自动通知 HR 招聘协同群。
              </p>
            </div>

            <div className="bg-slate-50 rounded-xl p-4 text-left text-xs space-y-2 border border-slate-200/80">
              <div className="flex justify-between">
                <span className="text-slate-500">提交单号</span>
                <span className="font-mono font-semibold text-slate-800">{submittedRecord.submissionId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">姓名 / 手机号</span>
                <span className="font-medium text-slate-900">
                  {submittedRecord.name} · {submittedRecord.phone}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">院校 / 学历</span>
                <span className="font-medium text-slate-800">
                  {submittedRecord.university} · {submittedRecord.education}（{submittedRecord.age}岁）
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">应聘岗位</span>
                <span className="font-semibold text-emerald-700">{submittedRecord.position}</span>
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2.5 justify-center">
              <button
                type="button"
                onClick={() => {
                  setSubmittedRecord(null);
                  setName('');
                  setPhone('');
                  setUniversity('');
                  setExpectedSalary('');
                  setSkillsText('');
                  setSelfIntro('');
                  setResumeFileName(null);
                  setParseNotice(null);
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-medium transition"
              >
                继续填报另一位候选人
              </button>
              <a
                href={backToWorkbenchUrl}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition shadow-sm"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                返回 HR 工作台查看实时入表
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-slate-50 to-blue-50 py-6 px-4">
      <div className="max-w-xl mx-auto">
        {/* Top Banner */}
        <div className="bg-gradient-to-r from-emerald-600 to-teal-600 rounded-t-2xl px-6 py-5 text-white shadow-md">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
                <ClipboardCheck className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="font-bold text-base sm:text-lg">候选人应聘信息收集表</h1>
                <p className="text-[11px] sm:text-xs text-emerald-100">
                  腾讯智能表格 · 应聘信息自动建档通道（填写提交后秒级入库）
                </p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-white/15 border border-white/25 text-[10px] font-mono shrink-0">
              频道 #{room}
            </span>
          </div>
        </div>

        {/* Form Body */}
        <div className="bg-white rounded-b-2xl shadow-lg border border-t-0 border-slate-200 p-5 sm:p-6 space-y-5">
          {/* AI Resume One-Click Autofill Helper */}
          <div className="p-3.5 rounded-xl bg-blue-50/80 border border-blue-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-blue-900 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                不想手填？上传 PDF / Word 简历一键 AI 代填
              </div>
              <p className="text-[11px] text-blue-700/80">
                自动提取姓名、11位手机号、毕业院校、学历、岗位与技术栈并填充下方表单
              </p>
            </div>
            <div className="shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,.md"
                onChange={handleResumeAutoFill}
                className="hidden"
              />
              <button
                type="button"
                disabled={parsingResume}
                onClick={() => fileInputRef.current?.click()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition disabled:opacity-50 shadow-xs"
              >
                {parsingResume ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    AI 识别中...
                  </>
                ) : (
                  <>
                    <FileUp className="w-3.5 h-3.5" />
                    上传简历自动填表
                  </>
                )}
              </button>
            </div>
          </div>

          {parseNotice && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              {parseNotice}
            </div>
          )}

          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              ⚠️ {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  1. 姓名 <span className="text-rose-500">*</span>
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="请输入您的真实姓名"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none text-sm"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  2. 手机号（11位，主键防重） <span className="text-rose-500">*</span>
                </label>
                <input
                  required
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="例如：13812345678"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1.5">
                  3. 毕业 / 在读院校 <span className="text-rose-500">*</span>
                </label>
                <input
                  required
                  value={university}
                  onChange={(e) => setUniversity(e.target.value)}
                  placeholder="例如：中山大学 / 华中科技大学"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none text-sm"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  4. 年龄 <span className="text-rose-500">*</span>
                </label>
                <input
                  required
                  type="number"
                  min={16}
                  max={60}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 focus:outline-none text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  5. 最高学历 <span className="text-rose-500">*</span>
                </label>
                <select
                  value={education}
                  onChange={(e) => setEducation(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-500 focus:outline-none bg-white text-sm"
                >
                  <option value="本科">本科</option>
                  <option value="硕士">硕士</option>
                  <option value="博士">博士</option>
                  <option value="大专">大专</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  6. 求职岗位 <span className="text-rose-500">*</span>
                </label>
                <select
                  value={positionSelect}
                  onChange={(e) => setPositionSelect(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-500 focus:outline-none bg-white text-sm"
                >
                  {STANDARD_POSITIONS.map((pos) => (
                    <option key={pos} value={pos}>
                      {pos}
                    </option>
                  ))}
                  <option value="__custom__">其他岗位（手动输入）</option>
                </select>
              </div>
            </div>

            {positionSelect === '__custom__' && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">请填写具体求职岗位 *</label>
                <input
                  required
                  value={customPosition}
                  onChange={(e) => setCustomPosition(e.target.value)}
                  placeholder="例如：AI产品经理实习生 / 数据分析实习生"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-500 focus:outline-none text-sm"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">7. 期望薪资（选填）</label>
                <input
                  value={expectedSalary}
                  onChange={(e) => setExpectedSalary(e.target.value)}
                  placeholder="例如：300/天 或 22k*14"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-500 focus:outline-none text-sm"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">8. 核心技能标签（逗号分隔）</label>
                <input
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  placeholder="例如：Python, AI Agent, LangGraph, RAG"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-500 focus:outline-none text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1.5">9. 个人亮点 / 项目经历简述（选填）</label>
              <textarea
                rows={3}
                value={selfIntro}
                onChange={(e) => setSelfIntro(e.target.value)}
                placeholder="简要描述您的核心实习经历、AI项目或可到岗时间..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-500 focus:outline-none text-sm resize-none"
              />
            </div>

            <div className="pt-2 space-y-3">
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition shadow-md disabled:opacity-50"
              >
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {submitting ? '正在同步至腾讯智能表格...' : '提交应聘信息（实时入库）'}
              </button>

              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  手机号与薪资仅限 HR 权限列查看，大群自动脱敏
                </span>
                <a href={backToWorkbenchUrl} className="text-emerald-600 hover:underline font-medium">
                  返回 HR 招聘工作台
                </a>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

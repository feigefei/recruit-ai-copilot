import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Link2,
  Loader2,
  QrCode,
  Radio,
  Send,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { Candidate, LlmProviderId, LlmSettings } from '../types';
import { PROVIDER_CONFIGS, STANDARD_POSITIONS } from '../mockData';
import { pushToRealWeComWebhook } from '../aiEngine';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: LlmSettings;
  onSave: (next: LlmSettings) => void;
  hasServerKey: boolean;
  serverModelLabel: string;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  settings,
  onSave,
  hasServerKey,
  serverModelLabel,
}) => {
  const [draft, setDraft] = useState<LlmSettings>(settings);
  const [testingLlm, setTestingLlm] = useState(false);
  const [llmTestResult, setLlmTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [webhookTestResult, setWebhookTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  if (!open) return null;

  const handleProviderChange = (provider: LlmProviderId) => {
    const cfg = PROVIDER_CONFIGS[provider];
    setDraft({
      ...draft,
      provider,
      baseUrl: cfg.baseUrl,
      model: cfg.model,
      visionModel: cfg.visionModel,
    });
    setLlmTestResult(null);
  };

  const handleTestLlm = async () => {
    setTestingLlm(true);
    setLlmTestResult(null);
    try {
      const resp = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: draft.provider,
          apiKey: draft.apiKey,
          baseUrl: draft.baseUrl,
          model: draft.model,
          testOnly: true,
        }),
      });
      const json = await resp.json();
      if (json.ok) {
        setLlmTestResult({
          ok: true,
          msg: `连通成功！模型 ${json.modelUsed} 响应耗时 ${json.latencyMs}ms`,
        });
      } else {
        setLlmTestResult({ ok: false, msg: json.error || '连接失败，请检查 API Key' });
      }
    } catch (e: any) {
      setLlmTestResult({ ok: false, msg: e?.message || '网络异常' });
    } finally {
      setTestingLlm(false);
    }
  };

  const handleTestWebhook = async () => {
    setTestingWebhook(true);
    setWebhookTestResult(null);
    const md =
      `### 🤖 AI 招聘自动化工作台 · 连通测试成功\n` +
      `> 您的 Web 仿真沙盒已与真实 **企业微信群机器人** 建立实时桥接！\n` +
      `- **同步范围**：简历自动建档、群聊状态流转、24h 超时自动催评\n` +
      `- **数据底座**：腾讯智能表格（双表模型）`;
    const res = await pushToRealWeComWebhook(draft.wecomWebhookUrl, md);
    setWebhookTestResult({
      ok: res.ok,
      msg: res.ok ? '已推送！请打开您的真实企业微信群查看机器人卡片消息' : (res.error || '推送失败'),
    });
    setTestingWebhook(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border border-slate-200 animate-fade-in-up">
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-blue-400" />
            <h3 className="font-semibold text-base">大模型 API 平台与真实企微 Webhook 配置</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
          {hasServerKey && !draft.apiKey && (
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>
                检测到服务端环境变量已预置真实大模型密钥（<strong>{serverModelLabel}</strong>），无需填写即可直接调用真实 LLM；你也可以在下方填入自己的密钥覆盖测试。
              </span>
            </div>
          )}

          {/* Section 1: LLM Provider */}
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-slate-800">
              1. 选择大模型平台（一键预填阿里云百炼 / 硅基流动 / DeepSeek 官方）
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(Object.keys(PROVIDER_CONFIGS) as LlmProviderId[]).map((pid) => {
                const active = draft.provider === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => handleProviderChange(pid)}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-medium text-left transition ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-blue-700 ring-2 ring-blue-500/20'
                        : 'border-slate-200 hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    <div className="font-semibold">{PROVIDER_CONFIGS[pid].badge}</div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">{PROVIDER_CONFIGS[pid].model}</div>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-500 bg-slate-50 px-3 py-2 rounded-lg border border-slate-100">
              💡 {PROVIDER_CONFIGS[draft.provider].hint}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  API Key（仅保存在本地浏览器或走当前服务端转发，留空则使用免 Key 高拟真引擎）
                </label>
                <input
                  type="password"
                  value={draft.apiKey}
                  onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                  placeholder="sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Base URL</label>
                <input
                  type="text"
                  value={draft.baseUrl}
                  onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 focus:border-blue-500 focus:outline-none font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">文本抽取模型</label>
                  <input
                    type="text"
                    value={draft.model}
                    onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 focus:border-blue-500 focus:outline-none font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">多模态识图模型</label>
                  <input
                    type="text"
                    value={draft.visionModel}
                    onChange={(e) => setDraft({ ...draft, visionModel: e.target.value })}
                    placeholder="如 qwen-vl-plus"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 focus:border-blue-500 focus:outline-none font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleTestLlm}
                disabled={testingLlm}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium transition disabled:opacity-50"
              >
                {testingLlm ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                测试大模型 API 连通性
              </button>
              {llmTestResult && (
                <span className={`text-xs font-medium ${llmTestResult.ok ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {llmTestResult.ok ? '✅ ' : '❌ '}
                  {llmTestResult.msg}
                </span>
              )}
            </div>
          </div>

          <hr className="border-slate-200" />

          {/* Section 2: Real WeCom Group Webhook Bonus */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                <Link2 className="w-4 h-4 text-blue-600" />
                2. 真实企业微信群机器人 Webhook 同步（可选彩蛋能力）
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.autoSyncWebhook}
                  onChange={(e) => setDraft({ ...draft, autoSyncWebhook: e.target.checked })}
                  className="rounded text-blue-600"
                />
                状态更新时自动同步推群
              </label>
            </div>
            <p className="text-xs text-slate-500">
              在任意真实企业微信群右键「添加群机器人」复制 Webhook 地址粘贴到下方，网页中的每次 AI 建档、面评流转与超时催办都将同步推送到你的手机/电脑企业微信群！
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={draft.wecomWebhookUrl}
                onChange={(e) => setDraft({ ...draft, wecomWebhookUrl: e.target.value })}
                placeholder="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=xxxxxx"
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-blue-500 focus:outline-none font-mono"
              />
              <button
                type="button"
                onClick={handleTestWebhook}
                disabled={!draft.wecomWebhookUrl.trim() || testingWebhook}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-medium transition disabled:opacity-40"
              >
                {testingWebhook ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                发测试卡片
              </button>
            </div>
            {webhookTestResult && (
              <div className={`text-xs font-medium ${webhookTestResult.ok ? 'text-emerald-600' : 'text-rose-600'}`}>
                {webhookTestResult.ok ? '✅ ' : '❌ '}
                {webhookTestResult.msg}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between px-6 py-3.5 bg-slate-50 border-t border-slate-200">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            未填 API Key 时自动启用内置智能引擎，保证面试官免配置 100% 可体验
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-medium hover:bg-slate-100"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => {
                onSave(draft);
                onClose();
              }}
              className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs"
            >
              保存并生效
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface CollectionFormModalProps {
  open: boolean;
  onClose: () => void;
  applyUrl: string;
  roomId: string;
  syncedFormCount: number;
  onSubmitCandidate: (data: Omit<Candidate, 'id' | 'updatedAt' | 'justUpdated'>) => void;
}

export const CollectionFormModal: React.FC<CollectionFormModalProps> = ({
  open,
  onClose,
  applyUrl,
  roomId,
  syncedFormCount,
  onSubmitCandidate,
}) => {
  const [tab, setTab] = useState<'share' | 'quick'>('share');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const [name, setName] = useState('周明轩');
  const [phone, setPhone] = useState('13980215207');
  const [age, setAge] = useState(23);
  const [university, setUniversity] = useState('中山大学');
  const [education, setEducation] = useState<'大专' | '本科' | '硕士' | '博士'>('硕士');
  const [position, setPosition] = useState('AI Agent开发实习生');
  const [expectedSalary, setExpectedSalary] = useState('300/天');
  const [skills, setSkills] = useState('Python, AI Agent, Dify, RAG, Prompt工程');

  useEffect(() => {
    if (!open || !applyUrl) return;
    QRCode.toDataURL(applyUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => {});
  }, [open, applyUrl]);

  if (!open) return null;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(applyUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback for restricted iframe clipboard permissions
      const input = document.createElement('input');
      input.value = applyUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmitCandidate({
      name: name.trim(),
      phone: phone.trim().replace(/\D/g, '') || '13800000000',
      age: Number(age) || 23,
      university: university.trim() || '未知院校',
      education,
      position,
      stage: '简历初筛',
      result: '待评估',
      expectedSalary: expectedSalary.trim() || '面议',
      nextInterviewTime: '待HR初筛约面',
      interviewer: '林HR',
      channel: '企微收集表',
      feedbackHours: null,
      isOverdue24h: false,
      evaluationSummary: `候选人通过应聘表单链接自助填报建档`,
      skills: skills
        .split(/[,，/]/)
        .map((s) => s.trim())
        .filter(Boolean),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 animate-fade-in-up">
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <UserPlus className="w-5 h-5" />
            <div>
              <h3 className="font-semibold text-sm">求职者应聘表单链接 & 原生收集表</h3>
              <p className="text-[11px] text-emerald-100">
                发链接/扫码让求职者自助填写，提交后 2 秒内自动同步入表并推送企微群
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-emerald-100 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 pt-3 bg-slate-50 border-b border-slate-200 flex gap-2">
          <button
            type="button"
            onClick={() => setTab('share')}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition inline-flex items-center gap-1.5 ${
              tab === 'share'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            方式一：分享真实表单链接 / 扫码填表
          </button>
          <button
            type="button"
            onClick={() => setTab('quick')}
            className={`px-3.5 py-2 text-xs font-semibold border-b-2 transition inline-flex items-center gap-1.5 ${
              tab === 'quick'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            方式二：页内快速模拟提交
          </button>
        </div>

        {tab === 'share' ? (
          <div className="p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Radio className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
                实时监听通道已开启（工作台 #{roomId}）
              </span>
              <span className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-emerald-200">
                已跨端接收 {syncedFormCount} 份
              </span>
            </div>

            {/* Shareable Link Box */}
            <div className="space-y-1.5">
              <label className="block font-semibold text-slate-700">
                求职者专属应聘表单链接（发给面试者或在新标签页打开实测）：
              </label>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={applyUrl}
                  onFocus={(e) => e.target.select()}
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 text-slate-700 font-mono text-[11px] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium inline-flex items-center gap-1 shrink-0 transition"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? '已复制' : '复制链接'}
                </button>
              </div>
            </div>

            {/* QR Code + Step Walkthrough */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center p-4 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="flex flex-col items-center justify-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="求职者扫码填表二维码"
                    className="w-40 h-40 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs"
                  />
                ) : (
                  <div className="w-40 h-40 rounded-xl bg-slate-200 animate-pulse" />
                )}
                <span className="mt-2 text-[11px] font-medium text-slate-600">手机微信扫码即可填写</span>
              </div>

              <div className="space-y-2.5 text-[11px] text-slate-600 leading-relaxed">
                <div className="font-semibold text-slate-800 text-xs">🎯 跨端闭环演示体验：</div>
                <p>1. 点击下方按钮<strong>新标签页打开</strong>，或直接用手机扫左侧二维码；</p>
                <p>2. 填写姓名、手机、院校、求职岗位（也可在表单里直接上传 PDF 简历 AI 自动填表）；</p>
                <p>3. 提交后回到本工作台，<strong>2 秒内自动写入右侧智能表格</strong>、刷新转化漏斗并在左侧企微群推送通知！</p>
                <a
                  href={applyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition shadow-xs"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  在新标签页打开求职者表单
                </a>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">候选人姓名 *</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">手机号 (11位主键防重) *</label>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-emerald-500 focus:outline-none font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block font-medium text-slate-700 mb-1">毕业院校 *</label>
                <input
                  required
                  value={university}
                  onChange={(e) => setUniversity(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">最高学历</label>
                <select
                  value={education}
                  onChange={(e) => setEducation(e.target.value as any)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 focus:border-emerald-500 focus:outline-none bg-white"
                >
                  <option value="本科">本科</option>
                  <option value="硕士">硕士</option>
                  <option value="博士">博士</option>
                  <option value="大专">大专</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">年龄</label>
                <input
                  type="number"
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">应聘岗位 *</label>
                <select
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  className="w-full px-2 py-2 rounded-lg border border-slate-300 focus:border-emerald-500 focus:outline-none bg-white"
                >
                  {STANDARD_POSITIONS.map((pos) => (
                    <option key={pos} value={pos}>
                      {pos}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">期望薪资</label>
                <input
                  value={expectedSalary}
                  onChange={(e) => setExpectedSalary(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">核心技术栈关键词</label>
              <input
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50"
              >
                取消
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-xs"
              >
                提交收集表并自动入库
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

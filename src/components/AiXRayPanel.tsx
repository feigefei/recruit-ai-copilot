import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Code2,
  Cpu,
  Database,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import { SessionDraft, XRayTrace } from '../types';

interface AiXRayPanelProps {
  trace: XRayTrace | null;
  sessionDraft: SessionDraft | null;
  onClearDraft: () => void;
  onOpenSettings: () => void;
}

export const AiXRayPanel: React.FC<AiXRayPanelProps> = ({
  trace,
  sessionDraft,
  onClearDraft,
  onOpenSettings,
}) => {
  const [activeTab, setActiveTab] = useState<'schema' | 'prompt'>('schema');

  return (
    <div className="flex flex-col h-full bg-slate-900 text-slate-100 rounded-2xl border border-slate-800 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center">
            <Cpu className="w-4 h-4 text-indigo-400" />
          </div>
          <div>
            <h2 className="text-xs font-semibold text-white flex items-center gap-1.5">
              AI 工作流推理与校验透视台
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 font-mono">
                X-Ray
              </span>
            </h2>
            <p className="text-[10px] text-slate-400">实时展示意图识别 · JSON Schema · 防错门禁</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className={`px-2 py-1 rounded-md text-[10px] font-medium border transition ${
            trace?.engineMode === 'live_llm'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
              : 'bg-blue-500/15 border-blue-500/40 text-blue-300 hover:bg-blue-500/25'
          }`}
        >
          {trace?.engineMode === 'live_llm' ? '🟢 真实大模型在线' : '🔵 免Key引擎 (点此配API)'}
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
        {!trace ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-10 text-slate-400 space-y-3">
            <Terminal className="w-10 h-10 text-slate-600" />
            <div className="space-y-1">
              <p className="text-slate-300 font-medium">等待企微群消息触发 AI 工作流</p>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                点击左侧任意「一键实测场景胶囊」或输入自然语言指令，此处将实时透视大模型 JSON Schema 结构化抽取、相对时间换算与脏数据拦截全过程。
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Latency & Runtime Metadata */}
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700/70">
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Zap className="w-3 h-3 text-amber-400" />
                  企微网关响应 / AI 耗时
                </div>
                <div className="mt-1 font-mono text-xs font-semibold text-white">
                  ACK {trace.ackMs}ms <span className="text-slate-500">|</span> 推理 {trace.latencyMs}ms
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700/70">
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-cyan-400" />
                  动态注入基准时钟
                </div>
                <div className="mt-1 font-mono text-[11px] text-cyan-300 truncate" title={trace.injectedClock}>
                  {trace.injectedClock}
                </div>
              </div>
            </div>

            {/* Active Provider & Session Memory Status */}
            <div className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-700/60 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">当前推理引擎：</span>
                <span className="font-mono text-emerald-300 truncate max-w-[68%]">{trace.providerLabel}</span>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400 flex items-center gap-1">
                  <Database className="w-3 h-3 text-purple-400" />
                  会话记忆池：
                </span>
                <span className="text-purple-300 truncate max-w-[68%]">{trace.sessionMemoryStatus}</span>
              </div>
              {sessionDraft && (
                <div className="pt-1 flex items-center justify-between border-t border-slate-700/70 text-[11px]">
                  <span className="text-amber-300">⚡ 草稿池暂存中（等待下一轮回复合并）</span>
                  <button
                    type="button"
                    onClick={onClearDraft}
                    className="text-[10px] underline text-slate-400 hover:text-white"
                  >
                    清空草稿
                  </button>
                </div>
              )}
            </div>

            {/* Quality Guardrails Checklist */}
            <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  数据质量守门员校验 (Quality Guardrails)
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                    trace.schemaJson.validation.is_ready_to_write
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {trace.schemaJson.validation.is_ready_to_write ? '✓ 准许写入智能表格' : '✋ 已拦截并触发追问'}
                </span>
              </div>

              <div className="space-y-1.5">
                {trace.guardrailChecks.map((chk, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 p-2 rounded-lg bg-slate-900/70 border border-slate-800 text-[11px]"
                  >
                    {chk.status === 'pass' && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    )}
                    {chk.status === 'block' && (
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    {chk.status === 'warn' && (
                      <AlertCircle className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="font-medium text-slate-200">{chk.label}</div>
                      <div className="text-[10px] text-slate-400 leading-snug mt-0.5">{chk.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* JSON Schema / Prompt Inspector Tabs */}
            <div className="rounded-xl bg-slate-950 border border-slate-800 overflow-hidden">
              <div className="flex border-b border-slate-800 bg-slate-900/70">
                <button
                  type="button"
                  onClick={() => setActiveTab('schema')}
                  className={`flex-1 py-2 px-3 text-[11px] font-medium flex items-center justify-center gap-1.5 transition ${
                    activeTab === 'schema'
                      ? 'text-blue-400 border-b-2 border-blue-400 bg-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" />
                  JSON Schema 结构化输出
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('prompt')}
                  className={`flex-1 py-2 px-3 text-[11px] font-medium flex items-center justify-center gap-1.5 transition ${
                    activeTab === 'prompt'
                      ? 'text-blue-400 border-b-2 border-blue-400 bg-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Terminal className="w-3.5 h-3.5" />
                  动态注入 System Prompt
                </button>
              </div>

              <pre className="p-3 text-[11px] font-mono leading-relaxed text-emerald-300 overflow-x-auto max-h-72 whitespace-pre-wrap break-words">
                {activeTab === 'schema'
                  ? JSON.stringify(trace.schemaJson, null, 2)
                  : trace.systemPromptPreview}
              </pre>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart2,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  History,
  Kanban,
  Search,
  TrendingUp,
  Users,
} from 'lucide-react';
import { AuditLogItem, Candidate, RecruitmentStage } from '../types';
import { STANDARD_POSITIONS } from '../mockData';

interface SmartSheetPanelProps {
  candidates: Candidate[];
  auditLogs: AuditLogItem[];
  onTriggerSlaRemindForCandidate: (candidate: Candidate) => void;
}

const STAGE_BADGE_STYLES: Record<RecruitmentStage, string> = {
  简历初筛: 'bg-slate-100 text-slate-700 border-slate-300',
  业务一面: 'bg-blue-50 text-blue-700 border-blue-200',
  业务复试: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  HR面与谈薪: 'bg-purple-50 text-purple-700 border-purple-200',
  Offer待入职: 'bg-amber-50 text-amber-800 border-amber-200',
  已入职: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  '已淘汰/人才库': 'bg-rose-50 text-rose-700 border-rose-200',
};

const RESULT_BADGE_STYLES: Record<string, string> = {
  通过: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  淘汰: 'text-rose-700 bg-rose-50 border-rose-200',
  待定: 'text-amber-700 bg-amber-50 border-amber-200',
  待评估: 'text-slate-600 bg-slate-100 border-slate-200',
};

const KANBAN_COLUMNS: RecruitmentStage[] = [
  '简历初筛',
  '业务一面',
  '业务复试',
  'HR面与谈薪',
  'Offer待入职',
  '已入职',
  '已淘汰/人才库',
];

export const SmartSheetPanel: React.FC<SmartSheetPanelProps> = ({
  candidates,
  auditLogs,
  onTriggerSlaRemindForCandidate,
}) => {
  const [activeView, setActiveView] = useState<'table' | 'kanban' | 'logs'>('table');
  const [showDashboard, setShowDashboard] = useState(true);
  const [hrSalaryVisible, setHrSalaryVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [positionFilter, setPositionFilter] = useState<string>('全部岗位');

  // Compute live KPI & Funnel metrics from candidates
  const metrics = useMemo(() => {
    const total = candidates.length;
    const inFlight = candidates.filter((c) => !['已入职', '已淘汰/人才库'].includes(c.stage)).length;
    const overdueCount = candidates.filter((c) => c.isOverdue24h).length;
    const validHours = candidates.map((c) => c.feedbackHours).filter((h): h is number => h !== null);
    const avgFeedback = validHours.length
      ? (validHours.reduce((a, b) => a + b, 0) / validHours.length).toFixed(1)
      : '2.1';

    // Cumulative funnel progression calculation
    const reachedFirst = candidates.filter((c) => c.stage !== '简历初筛').length;
    const reachedSecond = candidates.filter((c) =>
      ['业务复试', 'HR面与谈薪', 'Offer待入职', '已入职'].includes(c.stage)
    ).length;
    const reachedHr = candidates.filter((c) =>
      ['HR面与谈薪', 'Offer待入职', '已入职'].includes(c.stage)
    ).length;
    const reachedOffer = candidates.filter((c) => ['Offer待入职', '已入职'].includes(c.stage)).length;

    const funnel = [
      { label: '1. 简历建档入库', count: total, pct: 100, color: 'bg-blue-500' },
      {
        label: '2. 进入业务一面',
        count: reachedFirst,
        pct: total ? Math.round((reachedFirst / total) * 100) : 0,
        color: 'bg-indigo-500',
      },
      {
        label: '3. 晋级业务复试',
        count: reachedSecond,
        pct: total ? Math.round((reachedSecond / total) * 100) : 0,
        color: 'bg-violet-500',
      },
      {
        label: '4. HR面与谈薪',
        count: reachedHr,
        pct: total ? Math.round((reachedHr / total) * 100) : 0,
        color: 'bg-purple-500',
      },
      {
        label: '5. Offer / 已入职',
        count: reachedOffer,
        pct: total ? Math.round((reachedOffer / total) * 100) : 0,
        color: 'bg-emerald-500',
      },
    ];

    // Position breakdown
    const posMap: Record<string, { total: number; active: number; hiredOrOffer: number }> = {};
    candidates.forEach((c) => {
      if (!posMap[c.position]) posMap[c.position] = { total: 0, active: 0, hiredOrOffer: 0 };
      posMap[c.position].total += 1;
      if (!['已入职', '已淘汰/人才库'].includes(c.stage)) posMap[c.position].active += 1;
      if (['Offer待入职', '已入职'].includes(c.stage)) posMap[c.position].hiredOrOffer += 1;
    });

    return { total, inFlight, overdueCount, avgFeedback, funnel, posMap };
  }, [candidates]);

  const positions = useMemo(
    () => ['全部岗位', ...Array.from(new Set([...STANDARD_POSITIONS, ...candidates.map((c) => c.position)]))],
    [candidates]
  );

  const filteredCandidates = useMemo(() => {
    return candidates.filter((c) => {
      const matchPos = positionFilter === '全部岗位' || c.position === positionFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.university.toLowerCase().includes(q) ||
        c.position.toLowerCase().includes(q);
      return matchPos && matchSearch;
    });
  }, [candidates, positionFilter, searchQuery]);

  const handleExportCsv = () => {
    const headers = [
      '候选人编号',
      '姓名',
      '手机号',
      '年龄',
      '毕业院校',
      '学历',
      '应聘岗位',
      '当前阶段',
      '评估结论',
      '期望薪资',
      '下一步预约时间',
      '跟进面试官',
      '来源渠道',
      '反馈耗时(小时)',
      '最新面评摘要',
    ];
    const rows = candidates.map((c) => [
      c.id,
      c.name,
      c.phone,
      c.age,
      c.university,
      c.education,
      c.position,
      c.stage,
      c.result,
      c.expectedSalary,
      c.nextInterviewTime,
      c.interviewer,
      c.channel,
      c.feedbackHours ?? '待反馈',
      `"${(c.evaluationSummary || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `腾讯智能表格_招聘自动化实时台账_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-full bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      {/* Tencent SmartSheet Style Header */}
      <div className="px-4 py-3 bg-gradient-to-r from-emerald-700 to-teal-700 text-white flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center">
            <FileSpreadsheet className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-semibold text-sm">腾讯在线文档 · 智能表格（招聘实时数据底座）</h2>
              <span className="px-1.5 py-0.5 text-[10px] rounded bg-emerald-400/20 text-emerald-100 border border-emerald-300/30">
                API 实时双向同步
              </span>
            </div>
            <p className="text-[11px] text-emerald-100">
              主档案表 + 流转审计流水双表驱动 · 原生仪表盘零代码可视化
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowDashboard((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-medium transition"
          >
            <BarChart2 className="w-3.5 h-3.5" />
            {showDashboard ? '收起仪表盘' : '展开仪表盘'}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-emerald-800 hover:bg-emerald-50 text-xs font-semibold transition shadow-2xs"
          >
            <Download className="w-3.5 h-3.5" />
            导出 Excel
          </button>
        </div>
      </div>

      {/* Collapsible Native BI Dashboard View */}
      {showDashboard && (
        <div className="p-3.5 bg-slate-50/90 border-b border-slate-200 space-y-3 shrink-0">
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-4 gap-2.5">
            <div className="p-2.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>候选人总档案</span>
                <Users className="w-3.5 h-3.5 text-blue-600" />
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg font-bold text-slate-900">{metrics.total}</span>
                <span className="text-[10px] text-emerald-600 font-medium">零手工录入</span>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>在途面试推进</span>
                <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg font-bold text-indigo-700">{metrics.inFlight}</span>
                <span className="text-[10px] text-slate-500">人实时跟踪中</span>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>平均反馈耗时</span>
                <Clock className="w-3.5 h-3.5 text-emerald-600" />
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-lg font-bold text-emerald-700">{metrics.avgFeedback}h</span>
                <span className="text-[10px] text-emerald-600 font-medium">↓ 较人工省88%</span>
              </div>
            </div>

            <div
              className={`p-2.5 rounded-xl border shadow-2xs transition ${
                metrics.overdueCount > 0
                  ? 'bg-rose-50/80 border-rose-200'
                  : 'bg-emerald-50/60 border-emerald-200'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-slate-600">
                <span>超24h未反馈</span>
                {metrics.overdueCount > 0 ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                )}
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span
                  className={`text-lg font-bold ${
                    metrics.overdueCount > 0 ? 'text-rose-600' : 'text-emerald-700'
                  }`}
                >
                  {metrics.overdueCount}
                </span>
                <span className="text-[10px] text-slate-600">
                  {metrics.overdueCount > 0 ? '人待机器人催评' : '全部按时闭环'}
                </span>
              </div>
            </div>
          </div>

          {/* Charts Row: Conversion Funnel + Position Progress */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
            {/* Funnel Chart */}
            <div className="p-3 rounded-xl bg-white border border-slate-200/90">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-800">📊 招聘全链路转化漏斗（实时重算）</span>
                <span className="text-[10px] text-slate-400">智能表格仪表盘视图</span>
              </div>
              <div className="space-y-1.5">
                {metrics.funnel.map((step) => (
                  <div key={step.label} className="flex items-center gap-2 text-[11px]">
                    <span className="w-28 text-slate-600 truncate shrink-0">{step.label}</span>
                    <div className="flex-1 h-4 bg-slate-100 rounded-md overflow-hidden relative">
                      <div
                        className={`h-full ${step.color} transition-all duration-500 rounded-md`}
                        style={{ width: `${Math.max(step.pct, 6)}%` }}
                      />
                    </div>
                    <span className="w-16 text-right font-mono text-slate-700 font-medium shrink-0">
                      {step.count}人 ({step.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Position Breakdown & SLA Monitor */}
            <div className="p-3 rounded-xl bg-white border border-slate-200/90 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-800">🎯 各岗位在途分布与录用进展</span>
                <span className="text-[10px] text-emerald-600 font-medium">实时联动</span>
              </div>
              <div className="space-y-2">
                {Object.entries(metrics.posMap).map(([pos, stat]) => (
                  <div key={pos} className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-slate-700 truncate w-32">{pos}</span>
                    <div className="flex-1 mx-2 h-2 bg-slate-100 rounded-full overflow-hidden flex">
                      <div
                        className="bg-blue-500 h-full transition-all duration-500"
                        style={{ width: `${(stat.active / Math.max(stat.total, 1)) * 100}%` }}
                        title={`在途 ${stat.active} 人`}
                      />
                      <div
                        className="bg-emerald-500 h-full transition-all duration-500"
                        style={{ width: `${(stat.hiredOrOffer / Math.max(stat.total, 1)) * 100}%` }}
                        title={`Offer/入职 ${stat.hiredOrOffer} 人`}
                      />
                    </div>
                    <span className="text-[10px] text-slate-500 shrink-0 font-mono">
                      在途{stat.active} / 录用{stat.hiredOrOffer} / 共{stat.total}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SmartSheet View Tabs & Filter Bar */}
      <div className="px-3.5 py-2 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveView('table')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition ${
              activeView === 'table' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            候选人主档案表 ({candidates.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveView('kanban')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition ${
              activeView === 'kanban' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Kanban className="w-3.5 h-3.5" />
            阶段看板视图
          </button>
          <button
            type="button"
            onClick={() => setActiveView('logs')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition ${
              activeView === 'logs' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            流转审计日志表 ({auditLogs.length})
          </button>
        </div>

        {activeView === 'table' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setHrSalaryVisible((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition ${
                hrSalaryVisible
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
              title="模拟腾讯智能表格「列权限保护」：默认仅 HR 角色可解锁查看候选人期望薪资列"
            >
              {hrSalaryVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              {hrSalaryVisible ? '薪资列: HR已解锁' : '薪资列: 权限隐藏'}
            </button>

            <select
              value={positionFilter}
              onChange={(e) => setPositionFilter(e.target.value)}
              className="px-2 py-1 rounded-lg border border-slate-200 text-xs text-slate-700 bg-white focus:outline-none focus:border-emerald-500"
            >
              {positions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜姓名/编号/院校..."
                className="pl-7 pr-2.5 py-1 w-36 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
        )}
      </div>

      {/* Main View Content */}
      <div className="flex-1 overflow-auto">
        {activeView === 'table' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200 text-[11px] text-slate-500 font-semibold">
              <tr>
                <th className="py-2.5 px-3 whitespace-nowrap">编号 / 姓名</th>
                <th className="py-2.5 px-3 whitespace-nowrap">应聘岗位</th>
                <th className="py-2.5 px-3 whitespace-nowrap">当前阶段 & 结论</th>
                <th className="py-2.5 px-3 whitespace-nowrap">下一步排期 / SLA</th>
                <th className="py-2.5 px-3 whitespace-nowrap">期望薪资(权限列)</th>
                <th className="py-2.5 px-3 whitespace-nowrap">院校学历 / 渠道</th>
                <th className="py-2.5 px-3 min-w-[200px]">AI 提炼面评与技能标签</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCandidates.map((c) => (
                <tr
                  key={c.id}
                  className={`hover:bg-slate-50/90 transition ${c.justUpdated ? 'animate-flash-row' : ''}`}
                >
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        {c.id}
                      </span>
                      <span className="font-semibold text-slate-900">{c.name}</span>
                      {c.justUpdated && (
                        <span className="px-1.5 py-0.2 rounded-full bg-emerald-600 text-white text-[9px] font-semibold">
                          刚刚同步
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono mt-0.5" title="完整11位号码已入库；开启大群脱敏时仅在群聊回执隐藏中间四位">
                      {c.phone}
                    </div>
                  </td>

                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="font-medium text-slate-800">{c.position}</div>
                    <div className="text-[10px] text-slate-400">面试官: {c.interviewer}</div>
                  </td>

                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${STAGE_BADGE_STYLES[c.stage]}`}
                      >
                        {c.stage}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
                          RESULT_BADGE_STYLES[c.result] || RESULT_BADGE_STYLES['待评估']
                        }`}
                      >
                        {c.result}
                      </span>
                    </div>
                  </td>

                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {c.isOverdue24h ? (
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold text-[11px]">
                          ⚠️ 超时 {c.overdueHours}h 未反馈
                        </span>
                        <button
                          type="button"
                          onClick={() => onTriggerSlaRemindForCandidate(c)}
                          className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-medium transition"
                        >
                          一键@催评
                        </button>
                      </div>
                    ) : (
                      <div>
                        <div className="text-slate-700 font-medium">{c.nextInterviewTime || '-'}</div>
                        <div className="text-[10px] text-slate-400">
                          {c.feedbackHours !== null ? `反馈耗时: ${c.feedbackHours}h` : `更新于 ${c.updatedAt}`}
                        </div>
                      </div>
                    )}
                  </td>

                  <td className="py-2.5 px-3 whitespace-nowrap font-mono">
                    {hrSalaryVisible ? (
                      <span className="text-amber-700 font-semibold">{c.expectedSalary}</span>
                    ) : (
                      <span className="text-slate-400 text-[11px]">🔒 ****** (仅HR可见)</span>
                    )}
                  </td>

                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="text-slate-700">
                      {c.university} · {c.education}
                    </div>
                    <div className="text-[10px] text-slate-400">来源: {c.channel}</div>
                  </td>

                  <td className="py-2.5 px-3">
                    <div className="text-slate-700 line-clamp-2 leading-snug">{c.evaluationSummary}</div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {c.skills.slice(0, 4).map((sk) => (
                        <span
                          key={sk}
                          className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 text-[10px]"
                        >
                          {sk}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {activeView === 'kanban' && (
          <div className="p-3.5 flex gap-3 overflow-x-auto h-full bg-slate-50/60">
            {KANBAN_COLUMNS.map((stage) => {
              const items = candidates.filter((c) => c.stage === stage);
              return (
                <div
                  key={stage}
                  className="w-56 shrink-0 flex flex-col bg-slate-100/90 rounded-xl border border-slate-200/80 overflow-hidden"
                >
                  <div className="px-3 py-2 bg-white border-b border-slate-200 flex items-center justify-between">
                    <span className="font-semibold text-xs text-slate-800">{stage}</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                      {items.length}
                    </span>
                  </div>
                  <div className="p-2 space-y-2 overflow-y-auto flex-1">
                    {items.map((c) => (
                      <div
                        key={c.id}
                        className={`p-2.5 rounded-lg bg-white border shadow-2xs space-y-1.5 ${
                          c.justUpdated ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-xs text-slate-900">{c.name}</span>
                          <span className="font-mono text-[10px] text-slate-400">#{c.id}</span>
                        </div>
                        <div className="text-[11px] text-blue-700 font-medium">{c.position}</div>
                        <div className="text-[10px] text-slate-500">
                          {c.university} · {c.education}
                        </div>
                        {c.isOverdue24h && (
                          <div className="text-[10px] text-rose-600 font-semibold bg-rose-50 px-1.5 py-0.5 rounded">
                            ⚠️ 超时 {c.overdueHours}h 未反馈
                          </div>
                        )}
                        <div className="text-[10px] text-slate-500 line-clamp-2 pt-1 border-t border-slate-100">
                          {c.evaluationSummary}
                        </div>
                      </div>
                    ))}
                    {items.length === 0 && (
                      <div className="text-center py-6 text-[11px] text-slate-400">暂无候选人</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {activeView === 'logs' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 sticky top-0 border-b border-slate-200 text-[11px] text-slate-500 font-semibold">
              <tr>
                <th className="py-2.5 px-3">流水编号 / 时间</th>
                <th className="py-2.5 px-3">候选人</th>
                <th className="py-2.5 px-3">触发动作类型</th>
                <th className="py-2.5 px-3">状态变更轨迹</th>
                <th className="py-2.5 px-3">反馈耗时</th>
                <th className="py-2.5 px-3">操作人</th>
                <th className="py-2.5 px-3">面评 / 审计备注</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.logId} className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="font-mono text-[11px] font-semibold text-slate-700">{log.logId}</div>
                    <div className="text-[10px] text-slate-400">{log.timestamp}</div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="font-semibold text-slate-900">{log.candidateName}</div>
                    <div className="text-[10px] text-slate-500">
                      #{log.candidateId} · {log.position}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-medium">
                      {log.actionType}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap text-[11px]">
                    <span className="text-slate-500">{log.fromState}</span>
                    <span className="mx-1.5 text-emerald-600 font-bold">➔</span>
                    <span className="font-semibold text-slate-900">{log.toState}</span>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[11px] text-emerald-700">
                    {log.feedbackLatency}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">{log.operator}</td>
                  <td className="py-2.5 px-3 text-slate-600 max-w-xs truncate" title={log.summary}>
                    {log.summary}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  ClipboardList,
  Eye,
  EyeOff,
  Link2,
  RefreshCw,
  Settings,
  Sparkles,
} from 'lucide-react';
import {
  AuditLogItem,
  Candidate,
  ChatMessage,
  LlmSettings,
  SessionDraft,
  XRayTrace,
} from './types';
import {
  INITIAL_CANDIDATES,
  INITIAL_LOGS,
  INITIAL_MESSAGES,
  PROVIDER_CONFIGS,
} from './mockData';
import {
  analyzeMessageWithAi,
  computeNextTargetStage,
  maskPhoneForPublicChat,
  pushToRealWeComWebhook,
} from './aiEngine';
import { SenderProfile, WeComChatPanel } from './components/WeComChatPanel';
import { AiXRayPanel } from './components/AiXRayPanel';
import { SmartSheetPanel } from './components/SmartSheetPanel';
import { CollectionFormModal, SettingsModal } from './components/Modals';
import { CandidateApplyPage } from './components/CandidateApplyPage';

const STORAGE_KEY_SETTINGS = 'recruit_ai_copilot_settings_v1';
const STORAGE_KEY_ROOM = 'recruit_ai_copilot_room_v1';

const DEFAULT_SETTINGS: LlmSettings = {
  provider: 'bailian',
  apiKey: '',
  baseUrl: PROVIDER_CONFIGS.bailian.baseUrl,
  model: PROVIDER_CONFIGS.bailian.model,
  visionModel: PROVIDER_CONFIGS.bailian.visionModel,
  wecomWebhookUrl: '',
  autoSyncWebhook: true,
};

function nowHHMM(): string {
  return new Date().toTimeString().slice(0, 5);
}

function getOrCreateRoomId(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room')?.trim();
    if (urlRoom) {
      localStorage.setItem(STORAGE_KEY_ROOM, urlRoom);
      return urlRoom;
    }
    const existing = localStorage.getItem(STORAGE_KEY_ROOM);
    if (existing) return existing;
    const generated = `R${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    localStorage.setItem(STORAGE_KEY_ROOM, generated);
    return generated;
  } catch {
    return `R${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  }
}

const WorkbenchApp: React.FC = () => {
  const [roomId] = useState<string>(() => getOrCreateRoomId());
  const [syncedFormCount, setSyncedFormCount] = useState(0);
  const seenSubmissionsRef = useRef<Set<string>>(new Set());
  const isPublicGroupRef = useRef(true);
  const candidatesRef = useRef<Candidate[]>(INITIAL_CANDIDATES);

  const [candidates, setCandidates] = useState<Candidate[]>(INITIAL_CANDIDATES);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>(INITIAL_LOGS);
  const [undoHistory, setUndoHistory] = useState<
    Array<{ candidates: Candidate[]; auditLogs: AuditLogItem[]; label: string }>
  >([]);
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [sessionDraft, setSessionDraft] = useState<SessionDraft | null>(null);
  const [latestTrace, setLatestTrace] = useState<XRayTrace | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPublicGroup, setIsPublicGroup] = useState(true);
  const [showXRay, setShowXRay] = useState(true);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [hasServerKey, setHasServerKey] = useState(false);
  const [serverModelLabel, setServerModelLabel] = useState('');
  const [webhookToast, setWebhookToast] = useState<string | null>(null);

  const applyUrl = useMemo(() => {
    try {
      const u = new URL(window.location.href);
      u.search = `?mode=apply&room=${encodeURIComponent(roomId)}`;
      u.hash = '';
      return u.toString();
    } catch {
      return `/?mode=apply&room=${encodeURIComponent(roomId)}`;
    }
  }, [roomId]);

  useEffect(() => {
    isPublicGroupRef.current = isPublicGroup;
  }, [isPublicGroup]);

  useEffect(() => {
    candidatesRef.current = candidates;
  }, [candidates]);

  const [llmSettings, setLlmSettings] = useState<LlmSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SETTINGS);
      if (saved) return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    } catch {}
    return DEFAULT_SETTINGS;
  });

  useEffect(() => {
    fetch('/api/ai')
      .then((r) => r.json())
      .then((data) => {
        if (data?.ok && data.hasServerKey) {
          setHasServerKey(true);
          setServerModelLabel(`${data.serverProvider} / ${data.serverModel}`);
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveSettings = (next: LlmSettings) => {
    setLlmSettings(next);
    try {
      localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(next));
    } catch {}
  };

  const maybeSyncRealWeCom = useCallback(async (markdownText: string) => {
    if (!llmSettings.autoSyncWebhook || !llmSettings.wecomWebhookUrl.trim()) return;
    const res = await pushToRealWeComWebhook(llmSettings.wecomWebhookUrl, markdownText);
    if (res.ok) {
      setWebhookToast('✅ 已同步推送卡片至真实企业微信群');
      setTimeout(() => setWebhookToast(null), 3200);
    }
  }, [llmSettings.autoSyncWebhook, llmSettings.wecomWebhookUrl]);

  const clearRowFlashLater = useCallback((targetId: string) => {
    setTimeout(() => {
      setCandidates((prev) =>
        prev.map((c) => (c.id === targetId ? { ...c, justUpdated: false } : c))
      );
    }, 3200);
  }, []);

  // Poll real-time submissions from standalone candidate form link (?mode=apply&room=xxx)
  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const resp = await fetch(`/api/submissions?room=${encodeURIComponent(roomId)}`);
        if (!resp.ok) return;
        const data = await resp.json();
        if (!active || !data?.ok || !Array.isArray(data.submissions)) return;

        // Process oldest unseen first so chat order stays chronological
        const unseen = [...data.submissions]
          .reverse()
          .filter((sub: any) => !seenSubmissionsRef.current.has(`${sub.submissionId}:${sub.submittedAt}`));

        if (unseen.length === 0) return;

        for (const sub of unseen) {
          seenSubmissionsRef.current.add(`${sub.submissionId}:${sub.submittedAt}`);
          setSyncedFormCount((c) => c + 1);

          const snapshot = candidatesRef.current;
          const existing = snapshot.find((c) => c.phone === sub.phone);
          const wasUpdated = Boolean(existing);
          const maxNum = snapshot.reduce((mx, item) => {
            const n = parseInt(item.id.replace(/\D/g, ''), 10);
            return Number.isFinite(n) && n > mx ? n : mx;
          }, 113);
          const assignedId = existing ? existing.id : `C${maxNum + 1}`;

          const nextCandidates: Candidate[] = existing
            ? snapshot.map((c) =>
                c.id === existing.id
                  ? {
                      ...c,
                      name: sub.name,
                      age: sub.age,
                      university: sub.university,
                      education: sub.education,
                      position: sub.position,
                      expectedSalary: sub.expectedSalary || c.expectedSalary,
                      skills: sub.skills?.length ? sub.skills : c.skills,
                      evaluationSummary:
                        sub.selfIntro || `求职者通过表单链接重新更新了基本信息（${sub.university}·${sub.education}）`,
                      updatedAt: nowHHMM(),
                      justUpdated: true,
                    }
                  : c
              )
            : [
                {
                  id: assignedId,
                  name: sub.name,
                  phone: sub.phone,
                  age: sub.age || 23,
                  university: sub.university,
                  education: sub.education || '本科',
                  position: sub.position,
                  stage: '简历初筛',
                  result: '待评估',
                  expectedSalary: sub.expectedSalary || '面议',
                  nextInterviewTime: '待HR初筛约面',
                  interviewer: '林HR',
                  channel: '企微收集表',
                  feedbackHours: null,
                  isOverdue24h: false,
                  evaluationSummary:
                    sub.selfIntro ||
                    `求职者通过独立应聘表单链接自助填报入库${sub.resumeFileName ? `（含简历《${sub.resumeFileName}》）` : ''}`,
                  skills: sub.skills?.length ? sub.skills : ['表单投递'],
                  updatedAt: nowHHMM(),
                  justUpdated: true,
                },
                ...snapshot,
              ];

          candidatesRef.current = nextCandidates;
          setCandidates(nextCandidates);
          clearRowFlashLater(assignedId);

          setAuditLogs((prev) => [
            {
              logId: `LOG-${1004 + prev.length}`,
              timestamp: nowHHMM(),
              candidateId: assignedId,
              candidateName: sub.name,
              position: sub.position,
              actionType: '收集表入库',
              fromState: wasUpdated ? '手机号去重更新' : '求职者独立表单链接',
              toState: '简历初筛 (待评估)',
              operator: '求职者自助填表',
              feedbackLatency: '实时 (跨端同步)',
              summary: `${sub.university}·${sub.education}（${sub.age}岁）通过表单链接自助提交`,
            },
            ...prev,
          ]);

          const phoneText = isPublicGroupRef.current
            ? `${maskPhoneForPublicChat(sub.phone)} (大群脱敏，表内已存完整11位)`
            : sub.phone;

          const botText =
            `📋 **收到求职者「表单链接」实时新投递**｜已自动写入《候选人主档案表》：\n` +
            `• 候选人：**${sub.name}** (#${assignedId} · ${sub.university} · ${sub.education} · ${sub.age}岁)\n` +
            `• 应聘岗位：**${sub.position}**｜手机：${phoneText}\n` +
            `• 技术栈：${(sub.skills || ['表单投递']).join(' / ')}\n` +
            `• 状态：已自动排入 **简历初筛** 队列（手机/新标签页提交已跨端同步）`;

          setMessages((prev) => [
            ...prev,
            {
              id: `msg-sub-${sub.submissionId}-${Date.now()}`,
              senderRole: 'bot',
              senderName: '招聘AI小助手',
              timestamp: nowHHMM(),
              text: botText,
              cardMeta: {
                quickActions: [
                  {
                    label: `✅ ${sub.name}初筛通过，约明天下午2点一面`,
                    sendText: `@小助手 ${sub.name} ${sub.position} 简历初筛通过，约明天下午两点一面`,
                  },
                ],
              },
            },
          ]);

          setWebhookToast(`🎉 收到求职者表单投递：${sub.name}（${sub.position}），已自动入表！`);
          setTimeout(() => setWebhookToast(null), 4500);
          maybeSyncRealWeCom(`### 📋 求职者表单链接自动建档\n${botText}`);
        }
      } catch {
        // Ignore transient polling failures
      }
    };

    poll();
    const timer = window.setInterval(poll, 2500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [roomId, clearRowFlashLater, maybeSyncRealWeCom]);

  // Handle Collection Form Submission (Channel 2: 腾讯智能表格收集表)
  const handleFormCreateCandidate = (newCandData: Omit<Candidate, 'id' | 'updatedAt' | 'justUpdated'>) => {
    const nextNum = 101 + candidates.length + 1;
    const newId = `C${nextNum}`;
    const newCandidate: Candidate = {
      ...newCandData,
      id: newId,
      updatedAt: nowHHMM(),
      justUpdated: true,
    };

    setUndoHistory((h) => [
      ...h,
      { candidates, auditLogs, label: `收集表新建档案 ${newCandidate.name}` },
    ]);
    setCandidates((prev) => [newCandidate, ...prev]);
    clearRowFlashLater(newId);

    const newLog: AuditLogItem = {
      logId: `LOG-${1004 + auditLogs.length}`,
      timestamp: nowHHMM(),
      candidateId: newId,
      candidateName: newCandidate.name,
      position: newCandidate.position,
      actionType: '收集表入库',
      fromState: '外部投递',
      toState: '简历初筛 (待评估)',
      operator: '候选人自助扫码',
      feedbackLatency: '实时 (0s)',
      summary: `${newCandidate.university}·${newCandidate.education}，通过智能表格收集表自动入库`,
    };
    setAuditLogs((prev) => [newLog, ...prev]);

    const botMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      senderRole: 'bot',
      senderName: '招聘AI小助手',
      timestamp: nowHHMM(),
      text:
        `📋 **腾讯智能表格「收集表」新投递自动入库通知**：\n` +
        `• 候选人：**${newCandidate.name}** (#${newId} · ${newCandidate.university} · ${newCandidate.education})\n` +
        `• 应聘岗位：**${newCandidate.position}**｜技术栈：${newCandidate.skills.join(' / ')}\n` +
        `• 状态：已自动排入 **简历初筛** 队列，请 @林HR 或面试官直接在群内评估是否约一面。`,
      cardMeta: {
        quickActions: [
          {
            label: `✅ 初筛通过，约明天一面`,
            sendText: `@小助手 ${newCandidate.name} 简历初筛通过，约明天下午两点一面`,
          },
        ],
      },
    };
    setMessages((prev) => [...prev, botMsg]);
    maybeSyncRealWeCom(`### 📋 收集表自动建档通知\n${botMsg.text}`);
  };

  // Handle Proactive 24h SLA Overdue Reminder
  const handleTriggerSlaForCandidate = (overdueCand?: Candidate) => {
    const target = overdueCand || candidates.find((c) => c.isOverdue24h);
    if (!target) {
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-sla-ok-${Date.now()}`,
          senderRole: 'bot',
          senderName: '招聘AI小助手',
          timestamp: nowHHMM(),
          text: '✅ **SLA 定时巡检完成**：当前《候选人主档案表》所有已面候选人均已在 24 小时内录入面评结论，无超时积压记录！',
        },
      ]);
      return;
    }

    const alertMsg: ChatMessage = {
      id: `msg-sla-${Date.now()}`,
      senderRole: 'bot',
      senderName: '招聘AI小助手',
      timestamp: nowHHMM(),
      text:
        `⏰ **【24h 超时未反馈自动催评预警】**\n` +
        `@${target.interviewer} 您好！系统巡检发现候选人 **${target.name}**（#${target.id} · ${target.position}）距约定 **${target.stage}** 时间已过去 **${target.overdueHours || 26} 小时**，智能表格仍处于「待评估」状态。\n` +
        `👉 请直接在本群回复一句话结论或点击下方快捷反馈：`,
      cardType: 'sla_alert',
      cardMeta: {
        quickActions: [
          {
            label: `✅ ${target.name}一面通过，明天下午3点复试`,
            sendText: `@小助手 ${target.name} ${target.position} 一面通过，自动化脚本扎实，约明天下午3点复试`,
          },
          {
            label: `❌ ${target.name}一面淘汰`,
            sendText: `@小助手 ${target.name} ${target.position} 一面淘汰，代码实操暂未达标`,
          },
        ],
      },
    };
    setMessages((prev) => [...prev, alertMsg]);
    maybeSyncRealWeCom(`### ⏰ 24h 超时自动催评提醒\n${alertMsg.text}`);
  };

  // Main Chat -> AI Pipeline -> State & SmartSheet Update Handler
  const handleSendMessage = async (payload: {
    text: string;
    aiPromptText?: string;
    sender: SenderProfile;
    imageDataUrl?: string;
    displayImageUrl?: string;
    fileAttachment?: { fileName: string; fileSize: string; previewText: string };
    isSampleScreenshot?: boolean;
  }) => {
    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      senderRole: payload.sender.role,
      senderName: payload.sender.name,
      senderTitle: payload.sender.title,
      avatarBg: payload.sender.avatarBg,
      timestamp: nowHHMM(),
      text: payload.text,
      imageUrl: payload.displayImageUrl || payload.imageDataUrl,
      fileAttachment: payload.fileAttachment,
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsProcessing(true);

    try {
      const { schema, trace } = await analyzeMessageWithAi({
        text: payload.aiPromptText || payload.text,
        imageDataUrl: payload.imageDataUrl,
        hasAttachmentResume: Boolean(payload.fileAttachment),
        isSampleScreenshot: payload.isSampleScreenshot,
        candidates,
        sessionDraft,
        isPublicGroup,
        senderName: payload.sender.name,
        llmSettings,
        hasServerKey,
      });

      setLatestTrace(trace);

      // Branch 1: Rollback Last Operation
      if (schema.intent === 'rollback_last') {
        if (undoHistory.length === 0) {
          setMessages((prev) => [
            ...prev,
            {
              id: `msg-b-${Date.now()}`,
              senderRole: 'bot',
              senderName: '招聘AI小助手',
              timestamp: nowHHMM(),
              text: `ℹ️ @${payload.sender.name} 当前暂无可回滚的历史变更快照。`,
            },
          ]);
        } else {
          const lastSnap = undoHistory[undoHistory.length - 1];
          setCandidates(lastSnap.candidates);
          setAuditLogs([
            {
              logId: `LOG-REV-${Date.now().toString().slice(-4)}`,
              timestamp: nowHHMM(),
              candidateId: '-',
              candidateName: '快照回滚',
              position: '-',
              actionType: '一键撤销回滚',
              fromState: lastSnap.label,
              toState: '已恢复变更前快照',
              operator: `${payload.sender.name} (${payload.sender.title})`,
              feedbackLatency: '实时',
              summary: `群内指令撤销：${lastSnap.label}`,
            },
            ...lastSnap.auditLogs,
          ]);
          setUndoHistory((h) => h.slice(0, -1));
          setSessionDraft(null);
          setMessages((prev) => [
            ...prev,
            {
              id: `msg-b-${Date.now()}`,
              senderRole: 'bot',
              senderName: '招聘AI小助手',
              timestamp: nowHHMM(),
              text: `↩️ **撤销回滚成功**｜已将腾讯智能表格恢复至「${lastSnap.label}」之前的状态快照，并记录审计流水。`,
            },
          ]);
        }
        return;
      }

      // Branch 2: Analytics Query (ChatBI)
      if (schema.intent === 'query_analytics') {
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-b-${Date.now()}`,
            senderRole: 'bot',
            senderName: '招聘AI小助手',
            timestamp: nowHHMM(),
            text: schema.validation.reply_message,
          },
        ]);
        return;
      }

      // Branch 3: Blocked by Duplicate Names -> Store Disambiguation Draft
      if (schema.validation.has_duplicate_names && schema.candidate_match.raw_name) {
        const dups = candidates.filter((c) => c.name === schema.candidate_match.raw_name);
        setSessionDraft({
          type: 'disambiguate_name',
          senderName: payload.sender.name,
          createdAt: nowHHMM(),
          partialData: {
            rawName: schema.candidate_match.raw_name,
            stage: schema.extracted_data.stage,
            result: schema.extracted_data.result,
            expectedSalary: schema.extracted_data.expected_salary,
            nextInterviewTime: schema.extracted_data.next_interview_time,
            evaluationSummary: schema.extracted_data.evaluation_summary,
          },
          missingFields: [],
          duplicateCandidates: dups,
        });

        setMessages((prev) => [
          ...prev,
          {
            id: `msg-b-${Date.now()}`,
            senderRole: 'bot',
            senderName: '招聘AI小助手',
            timestamp: nowHHMM(),
            text: schema.validation.reply_message,
            cardMeta: {
              quickActions: dups.map((d, idx) => ({
                label: `选 ${idx + 1}️⃣ ${d.name} (${d.position}·${d.university})`,
                sendText: `@小助手 ${idx + 1}`,
              })),
            },
          },
        ]);
        return;
      }

      // Branch 4: Blocked by Missing Required Fields -> Store Slot-Filling Draft
      if (!schema.validation.is_ready_to_write) {
        if (schema.candidate_match.matched_candidate_id) {
          setSessionDraft({
            type: 'missing_slot',
            senderName: payload.sender.name,
            createdAt: nowHHMM(),
            partialData: {
              candidateId: schema.candidate_match.matched_candidate_id,
              rawName: schema.candidate_match.raw_name,
              position: schema.candidate_match.target_position,
              stage: schema.extracted_data.stage,
              result: null,
              expectedSalary: schema.extracted_data.expected_salary,
              nextInterviewTime: schema.extracted_data.next_interview_time,
              evaluationSummary: schema.extracted_data.evaluation_summary,
            },
            missingFields: schema.validation.missing_fields,
          });
        }

        setMessages((prev) => [
          ...prev,
          {
            id: `msg-b-${Date.now()}`,
            senderRole: 'bot',
            senderName: '招聘AI小助手',
            timestamp: nowHHMM(),
            text: schema.validation.reply_message,
            cardMeta: schema.candidate_match.matched_candidate_id
              ? {
                  quickActions: [
                    { label: '补充回复：一面通过，约下周三复试', sendText: '@小助手 一面通过，约下周三下午两点复试' },
                    { label: '补充回复：一面淘汰', sendText: '@小助手 一面淘汰，工程实战经验不足' },
                    { label: '补充回复：先待定', sendText: '@小助手 待定，和后面候选人对比一下' },
                  ],
                }
              : undefined,
          },
        ]);
        return;
      }

      // Branch 5: Create New Candidate from Resume (PDF / Word / Text / Image)
      if (schema.intent === 'create_from_resume') {
        const nextNum = 101 + candidates.length + 1;
        const newId = `C${nextNum}`;
        const newName = schema.candidate_match.raw_name || '新投递候选人';
        const newPos = schema.candidate_match.target_position || '待分配岗位';
        const targetStage = schema.extracted_data.stage || '简历初筛';
        const newCand: Candidate = {
          id: newId,
          name: newName,
          phone: schema.extracted_data.phone || '待补充',
          age: schema.extracted_data.age || 24,
          university: schema.extracted_data.university || '院校待核实',
          education: schema.extracted_data.education || '本科',
          position: newPos,
          stage: targetStage,
          result: '待评估',
          expectedSalary: schema.extracted_data.expected_salary || '面议',
          nextInterviewTime: schema.extracted_data.next_interview_time || '待HR初筛约面',
          interviewer: '林HR',
          channel: 'AI简历建档',
          feedbackHours: null,
          isOverdue24h: false,
          evaluationSummary:
            schema.extracted_data.evaluation_summary || 'AI 自动解析简历文件建档',
          skills:
            schema.extracted_data.evaluation_tags.length > 0
              ? schema.extracted_data.evaluation_tags
              : ['PDF简历解析'],
          updatedAt: nowHHMM(),
          justUpdated: true,
        };

        setUndoHistory((h) => [...h, { candidates, auditLogs, label: `AI简历建档 ${newName}` }]);
        setCandidates((prev) => [newCand, ...prev]);
        clearRowFlashLater(newId);
        setSessionDraft(null);

        const logItem: AuditLogItem = {
          logId: `LOG-${1004 + auditLogs.length}`,
          timestamp: nowHHMM(),
          candidateId: newId,
          candidateName: newName,
          position: newPos,
          actionType: 'AI简历建档',
          fromState: payload.fileAttachment?.fileName || '简历文件投递',
          toState: `${targetStage} (待评估)`,
          operator: `${payload.sender.name} (${payload.sender.title})`,
          feedbackLatency: '实时',
          summary: newCand.evaluationSummary,
        };
        setAuditLogs((prev) => [logItem, ...prev]);

        setMessages((prev) => [
          ...prev,
          {
            id: `msg-b-${Date.now()}`,
            senderRole: 'bot',
            senderName: '招聘AI小助手',
            timestamp: nowHHMM(),
            text: schema.validation.reply_message,
            cardMeta: {
              quickActions: [
                {
                  label: `✅ ${newName}初筛通过，约明天下午2点一面`,
                  sendText: `@小助手 ${newName} ${newPos} 简历初筛通过，约明天下午两点一面`,
                },
              ],
            },
          },
        ]);
        maybeSyncRealWeCom(`### 📄 AI 简历自动建档完成\n${schema.validation.reply_message}`);
        return;
      }

      // Branch 6: Validated Status Update (Single-turn, Slot-Filled, or Disambiguated)
      const targetId = schema.candidate_match.matched_candidate_id;
      const targetCand = candidates.find(
        (c) => c.id === targetId || (schema.candidate_match.raw_name && c.name === schema.candidate_match.raw_name)
      );

      if (targetCand) {
        const resVal = schema.extracted_data.result || '通过';
        const nextStage = computeNextTargetStage(
          targetCand.stage,
          schema.extracted_data.stage,
          resVal
        );
        const wasOverdue = targetCand.isOverdue24h;
        const computedFeedbackHours = targetCand.feedbackHours ?? Number((1.2 + Math.random() * 1.6).toFixed(1));

        setUndoHistory((h) => [
          ...h,
          { candidates, auditLogs, label: `更新 ${targetCand.name} 为 ${nextStage}` },
        ]);

        setCandidates((prev) =>
          prev.map((c) => {
            if (c.id !== targetCand.id) return c;
            return {
              ...c,
              stage: nextStage,
              result: resVal === '淘汰' ? '淘汰' : resVal === '待定' ? '待定' : '通过',
              expectedSalary: schema.extracted_data.expected_salary || c.expectedSalary,
              nextInterviewTime:
                resVal === '淘汰'
                  ? '-'
                  : schema.extracted_data.next_interview_time || c.nextInterviewTime,
              interviewer: nextStage === 'HR面与谈薪' ? '林HR' : nextStage === '业务复试' ? '王总' : c.interviewer,
              feedbackHours: computedFeedbackHours,
              isOverdue24h: false,
              overdueHours: undefined,
              evaluationSummary: schema.extracted_data.evaluation_summary || c.evaluationSummary,
              updatedAt: nowHHMM(),
              justUpdated: true,
            };
          })
        );
        clearRowFlashLater(targetCand.id);
        setSessionDraft(null);

        const logItem: AuditLogItem = {
          logId: `LOG-${1004 + auditLogs.length}`,
          timestamp: nowHHMM(),
          candidateId: targetCand.id,
          candidateName: targetCand.name,
          position: targetCand.position,
          actionType: payload.imageDataUrl
            ? '多模态截图更新'
            : wasOverdue
              ? 'SLA催办响应'
              : '群聊状态流转',
          fromState: `${targetCand.stage} (${targetCand.result})`,
          toState: `${nextStage} (${resVal})`,
          operator: `${payload.sender.name} (${payload.sender.title})`,
          feedbackLatency: `${computedFeedbackHours} 小时`,
          summary: schema.extracted_data.evaluation_summary || payload.text,
        };
        setAuditLogs((prev) => [logItem, ...prev]);

        setMessages((prev) => [
          ...prev,
          {
            id: `msg-b-${Date.now()}`,
            senderRole: 'bot',
            senderName: '招聘AI小助手',
            timestamp: nowHHMM(),
            text: schema.validation.reply_message,
          },
        ]);
        maybeSyncRealWeCom(`### ✅ 招聘状态实时同步回执\n${schema.validation.reply_message}`);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleResetDemo = () => {
    setCandidates(INITIAL_CANDIDATES);
    setAuditLogs(INITIAL_LOGS);
    setMessages(INITIAL_MESSAGES);
    setSessionDraft(null);
    setLatestTrace(null);
    setUndoHistory([]);
    seenSubmissionsRef.current.clear();
    setSyncedFormCount(0);
    fetch(`/api/submissions?room=${encodeURIComponent(roomId)}`, { method: 'DELETE' }).catch(() => {});
  };

  const isLiveConfigured = Boolean(llmSettings.apiKey.trim() || hasServerKey);

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-slate-100 text-slate-900 overflow-x-hidden">
      {/* Top Enterprise Header Bar */}
      <header className="px-4 lg:px-6 py-2.5 bg-slate-900 text-white border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-emerald-500 flex items-center justify-center shadow-sm">
            <Bot className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-sm sm:text-base tracking-tight">
                RecruitAI 招聘自动化工作台
              </h1>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30 text-[11px] font-medium">
                <Sparkles className="w-3 h-3" />
                企业微信 × AI Agent × 腾讯智能表格
              </span>
            </div>
            <p className="text-[11px] text-slate-400 hidden md:block">
              生产方案：企微智能机器人 + 腾讯智能表格 API（月成本 &lt; ¥50）｜当前视图：免权限全链路在线实测沙盒
            </p>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center flex-wrap gap-2">
          {webhookToast && (
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs animate-fade-in-up">
              {webhookToast}
            </span>
          )}

          <button
            type="button"
            onClick={() => setFormModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition shadow-xs"
          >
            <ClipboardList className="w-3.5 h-3.5" />
            求职者表单链接 / 收集表
            {syncedFormCount > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-white/25 text-[10px] font-mono">
                +{syncedFormCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowXRay((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-medium transition"
          >
            {showXRay ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {showXRay ? '隐藏AI透视窗' : '显示AI透视窗'}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
              isLiveConfigured
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-blue-600 hover:bg-blue-500 border-blue-500 text-white'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            {isLiveConfigured
              ? `已接大模型 (${llmSettings.apiKey ? PROVIDER_CONFIGS[llmSettings.provider].badge : serverModelLabel})`
              : '配置百炼 / 硅基流动 / DeepSeek Key'}
            {llmSettings.wecomWebhookUrl && <Link2 className="w-3.5 h-3.5 text-emerald-300" />}
          </button>

          <button
            type="button"
            onClick={handleResetDemo}
            title="重置演示数据"
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main 3-Column Interactive Sandbox */}
      <main className="flex-1 p-3 lg:p-4 overflow-hidden">
        <div
          className={`h-full grid gap-3.5 ${
            showXRay
              ? 'grid-cols-1 lg:grid-cols-12'
              : 'grid-cols-1 lg:grid-cols-12'
          }`}
        >
          {/* Left Column: WeCom Group Chat Simulator */}
          <section className={`${showXRay ? 'lg:col-span-4' : 'lg:col-span-5'} h-[640px] lg:h-full min-h-0`}>
            <WeComChatPanel
              messages={messages}
              isProcessing={isProcessing}
              isPublicGroup={isPublicGroup}
              onToggleGroupPrivacy={() => setIsPublicGroup((v) => !v)}
              sessionDraft={sessionDraft}
              onSendMessage={handleSendMessage}
              onTriggerSlaCheck={() => handleTriggerSlaForCandidate()}
            />
          </section>

          {/* Center Column: AI X-Ray Console */}
          {showXRay && (
            <section className="lg:col-span-3 h-[520px] lg:h-full min-h-0">
              <AiXRayPanel
                trace={latestTrace}
                sessionDraft={sessionDraft}
                onClearDraft={() => setSessionDraft(null)}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            </section>
          )}

          {/* Right Column: Tencent SmartSheet & BI Dashboard */}
          <section className={`${showXRay ? 'lg:col-span-5' : 'lg:col-span-7'} h-[720px] lg:h-full min-h-0`}>
            <SmartSheetPanel
              candidates={candidates}
              auditLogs={auditLogs}
              onTriggerSlaRemindForCandidate={(cand) => handleTriggerSlaForCandidate(cand)}
            />
          </section>
        </div>
      </main>

      {/* Modals */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={llmSettings}
        onSave={handleSaveSettings}
        hasServerKey={hasServerKey}
        serverModelLabel={serverModelLabel}
      />

      <CollectionFormModal
        open={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        applyUrl={applyUrl}
        roomId={roomId}
        syncedFormCount={syncedFormCount}
        onSubmitCandidate={handleFormCreateCandidate}
      />
    </div>
  );
};

export const App: React.FC = () => {
  const { isApplyMode, urlRoom } = useMemo(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const apply = params.get('mode') === 'apply' || window.location.pathname === '/apply';
      return {
        isApplyMode: apply,
        urlRoom: params.get('room')?.trim() || 'default',
      };
    } catch {
      return { isApplyMode: false, urlRoom: 'default' };
    }
  }, []);

  if (isApplyMode) {
    return <CandidateApplyPage room={urlRoom} />;
  }

  return <WorkbenchApp />;
};

export default App;

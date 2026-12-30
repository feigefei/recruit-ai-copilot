export type RecruitmentStage =
  | '简历初筛'
  | '业务一面'
  | '业务复试'
  | 'HR面与谈薪'
  | 'Offer待入职'
  | '已入职'
  | '已淘汰/人才库';

export type StageResult = '待评估' | '通过' | '淘汰' | '待定';

export interface Candidate {
  id: string;
  name: string;
  phone: string;
  age: number;
  university: string;
  education: '大专' | '本科' | '硕士' | '博士';
  position: string;
  stage: RecruitmentStage;
  result: StageResult;
  expectedSalary: string;
  nextInterviewTime: string;
  interviewer: string;
  channel: 'BOSS直聘' | '内推' | '企微收集表' | '猎聘' | 'AI简历建档';
  feedbackHours: number | null;
  isOverdue24h: boolean;
  overdueHours?: number;
  evaluationSummary: string;
  skills: string[];
  updatedAt: string;
  justUpdated?: boolean;
}

export interface AuditLogItem {
  logId: string;
  timestamp: string;
  candidateId: string;
  candidateName: string;
  position: string;
  actionType: 'AI简历建档' | '收集表入库' | '群聊状态流转' | '多模态截图更新' | 'SLA催办响应' | '一键撤销回滚';
  fromState: string;
  toState: string;
  operator: string;
  feedbackLatency: string;
  summary: string;
}

export interface SessionDraft {
  type: 'missing_slot' | 'disambiguate_name';
  senderName: string;
  createdAt: string;
  partialData: {
    candidateId?: string | null;
    rawName?: string | null;
    position?: string | null;
    stage?: RecruitmentStage | null;
    result?: '通过' | '淘汰' | '待定' | null;
    expectedSalary?: string | null;
    nextInterviewTime?: string | null;
    evaluationSummary?: string | null;
    evaluationTags?: string[];
  };
  missingFields: string[];
  duplicateCandidates?: Candidate[];
}

export type AiIntent =
  | 'create_from_resume'
  | 'update_status'
  | 'fill_missing_slot'
  | 'disambiguate_select'
  | 'query_analytics'
  | 'rollback_last'
  | 'ignore_noise';

export interface AiSchemaOutput {
  intent: AiIntent;
  candidate_match: {
    matched_candidate_id: string | null;
    raw_name: string | null;
    target_position: string | null;
    phone_last4: string | null;
  };
  extracted_data: {
    age?: number | null;
    phone?: string | null;
    education: '大专' | '本科' | '硕士' | '博士' | null;
    university: string | null;
    stage: RecruitmentStage | null;
    result: '通过' | '淘汰' | '待定' | null;
    expected_salary: string | null;
    next_interview_time: string | null;
    evaluation_tags: string[];
    evaluation_summary: string | null;
  };
  validation: {
    is_ready_to_write: boolean;
    missing_fields: string[];
    has_duplicate_names: boolean;
    privacy_masked: boolean;
    confidence_score: number;
    reply_message: string;
  };
}

export interface GuardrailCheck {
  label: string;
  status: 'pass' | 'warn' | 'block';
  detail: string;
}

export interface XRayTrace {
  traceId: string;
  timestamp: string;
  engineMode: 'live_llm' | 'smart_local';
  providerLabel: string;
  latencyMs: number;
  ackMs: number;
  injectedClock: string;
  sessionMemoryStatus: string;
  guardrailChecks: GuardrailCheck[];
  schemaJson: AiSchemaOutput;
  systemPromptPreview: string;
}

export interface ChatMessage {
  id: string;
  senderRole: 'interviewer' | 'hr' | 'director' | 'bot' | 'system';
  senderName: string;
  senderTitle?: string;
  avatarBg?: string;
  timestamp: string;
  text: string;
  imageUrl?: string;
  fileAttachment?: {
    fileName: string;
    fileSize: string;
    previewText: string;
  };
  cardType?: 'success_receipt' | 'follow_up_ask' | 'disambiguate_ask' | 'sla_alert' | 'analytics_report' | 'rollback_receipt';
  cardMeta?: {
    candidateId?: string;
    candidateName?: string;
    position?: string;
    fromStage?: string;
    toStage?: string;
    nextTime?: string;
    salaryDisplay?: string;
    summary?: string;
    quickActions?: Array<{ label: string; sendText: string }>;
  };
}

export type LlmProviderId = 'bailian' | 'siliconflow' | 'deepseek' | 'custom';

export interface LlmSettings {
  provider: LlmProviderId;
  apiKey: string;
  baseUrl: string;
  model: string;
  visionModel: string;
  wecomWebhookUrl: string;
  autoSyncWebhook: boolean;
}

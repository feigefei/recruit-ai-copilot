import { AuditLogItem, Candidate, ChatMessage, LlmProviderId } from './types';

export const STANDARD_POSITIONS: string[] = [
  'AI Agent开发实习生',
  'FDE实习生',
  'Java后端开发',
  '测试开发工程师',
  'AI算法工程师',
  '前端开发工程师',
];

export const PROVIDER_CONFIGS: Record<
  LlmProviderId,
  {
    label: string;
    badge: string;
    baseUrl: string;
    model: string;
    visionModel: string;
    hint: string;
  }
> = {
  bailian: {
    label: '阿里云百炼 (DashScope)',
    badge: '百炼 Qwen + VL',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    visionModel: 'qwen-vl-plus',
    hint: '推荐：单个百炼 API Key 同时原生支持文本抽取 (qwen-plus / deepseek-v3) 与面评截图识别 (qwen-vl-plus)',
  },
  siliconflow: {
    label: '硅基流动 (SiliconFlow)',
    badge: 'SiliconFlow V3 + VL',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'deepseek-ai/DeepSeek-V3',
    visionModel: 'Qwen/Qwen2.5-VL-72B-Instruct',
    hint: '推荐：支持 DeepSeek-V3 高速 JSON 抽取与 Qwen2.5-VL 多模态简历/截图解析',
  },
  deepseek: {
    label: 'DeepSeek 官方开放平台',
    badge: 'DeepSeek-V3 官方',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    visionModel: '',
    hint: '官方文本旗舰模型，极低成本 JSON Schema 抽取（图片消息将自动调用内置 OCR 辅助后交由 DeepSeek 结构化）',
  },
  custom: {
    label: '自定义 OpenAI 兼容接口',
    badge: 'Custom API',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    visionModel: 'gpt-4o-mini',
    hint: '兼容任意支持 /v1/chat/completions 规范的模型网关（如豆包、智谱、OneAPI 等）',
  },
};

export const INITIAL_CANDIDATES: Candidate[] = [
  {
    id: 'C101',
    name: '李明',
    phone: '13810425520',
    age: 26,
    university: '东南大学',
    education: '硕士',
    position: 'Java后端开发',
    stage: '业务一面',
    result: '待评估',
    expectedSalary: '待确认',
    nextInterviewTime: '今日 14:00 (刚结束)',
    interviewer: '张工',
    channel: 'BOSS直聘',
    feedbackHours: null,
    isOverdue24h: false,
    evaluationSummary: '简历初筛通过：3年高并发微服务与SpringCloud经验',
    skills: ['Java', 'SpringCloud', 'Redis', 'Kafka'],
    updatedAt: '14:05',
  },
  {
    id: 'C102',
    name: '王浩',
    phone: '13928768821',
    age: 25,
    university: '华中科技大学',
    education: '本科',
    position: 'Java后端开发',
    stage: '业务一面',
    result: '待评估',
    expectedSalary: '22k*14',
    nextInterviewTime: '今日 11:00',
    interviewer: '张工',
    channel: '内推',
    feedbackHours: null,
    isOverdue24h: false,
    evaluationSummary: '同名候选人样本A（Java方向，尾号8821）',
    skills: ['Java', 'MySQL', 'JVM调优'],
    updatedAt: '11:30',
  },
  {
    id: 'C103',
    name: '王浩',
    phone: '18611943319',
    age: 27,
    university: '北京邮电大学',
    education: '硕士',
    position: 'AI算法工程师',
    stage: '业务一面',
    result: '待评估',
    expectedSalary: '32k*15',
    nextInterviewTime: '今日 15:00',
    interviewer: '王总',
    channel: '猎聘',
    feedbackHours: null,
    isOverdue24h: false,
    evaluationSummary: '同名候选人样本B（大模型RAG与Agent方向，尾号3319）',
    skills: ['LLM', 'RAG', 'PyTorch', 'Agent'],
    updatedAt: '15:10',
  },
  {
    id: 'C104',
    name: '陈思远',
    phone: '13760284092',
    age: 24,
    university: '西安电子科技大学',
    education: '本科',
    position: '测试开发工程师',
    stage: '业务一面',
    result: '待评估',
    expectedSalary: '18k*14',
    nextInterviewTime: '今日 16:00',
    interviewer: '张工',
    channel: 'BOSS直聘',
    feedbackHours: null,
    isOverdue24h: false,
    evaluationSummary: '熟悉接口自动化与CI/CD质量门禁建设',
    skills: ['Python', 'Pytest', 'Jenkins', 'Docker'],
    updatedAt: '16:00',
  },
  {
    id: 'C105',
    name: '孙悦',
    phone: '13584179104',
    age: 25,
    university: '重庆邮电大学',
    education: '本科',
    position: '测试开发工程师',
    stage: '业务一面',
    result: '待评估',
    expectedSalary: '20k*14',
    nextInterviewTime: '昨日 14:00 (已超时)',
    interviewer: '张工',
    channel: 'BOSS直聘',
    feedbackHours: null,
    isOverdue24h: true,
    overdueHours: 27.5,
    evaluationSummary: '⚠️ 距约定一面时间已超 27.5 小时未录入面评结论',
    skills: ['Playwright', 'Appium', 'UI自动化'],
    updatedAt: '昨日 14:00',
  },
  {
    id: 'C106',
    name: '赵宇轩',
    phone: '15820937741',
    age: 24,
    university: '深圳大学',
    education: '本科',
    position: '前端开发工程师',
    stage: '业务一面',
    result: '待评估',
    expectedSalary: '19k*13',
    nextInterviewTime: '今日 10:30',
    interviewer: '张工',
    channel: '企微收集表',
    feedbackHours: null,
    isOverdue24h: false,
    evaluationSummary: '校招/社招收集表自动入库，待一面评估',
    skills: ['React', 'TypeScript', 'Vite'],
    updatedAt: '10:30',
  },
  {
    id: 'C107',
    name: '周芷若',
    phone: '18501622048',
    age: 27,
    university: '浙江大学',
    education: '硕士',
    position: 'AI算法工程师',
    stage: 'HR面与谈薪',
    result: '通过',
    expectedSalary: '35k*15',
    nextInterviewTime: '2027-01-02 15:00',
    interviewer: '林HR',
    channel: '内推',
    feedbackHours: 1.8,
    isOverdue24h: false,
    evaluationSummary: '一面、复试均高分通过，多模态评测工程经验丰富',
    skills: ['VLM', 'SFT', 'vLLM', '评测体系'],
    updatedAt: '昨日 18:20',
  },
  {
    id: 'C108',
    name: '林泽宇',
    phone: '13677356198',
    age: 26,
    university: '四川大学',
    education: '本科',
    position: '测试开发工程师',
    stage: 'Offer待入职',
    result: '通过',
    expectedSalary: '23k*14',
    nextInterviewTime: '2027-01-12 报到',
    interviewer: '林HR',
    channel: 'BOSS直聘',
    feedbackHours: 2.4,
    isOverdue24h: false,
    evaluationSummary: '谈薪一致，已发正式 Offer，待下月初入职',
    skills: ['云测平台', '性能压测', 'Go'],
    updatedAt: '12-28 17:00',
  },
  {
    id: 'C109',
    name: '许嘉琪',
    phone: '15051291183',
    age: 28,
    university: '南京航空航天大学',
    education: '硕士',
    position: 'Java后端开发',
    stage: '已入职',
    result: '通过',
    expectedSalary: '28k*15',
    nextInterviewTime: '已入职在岗',
    interviewer: '林HR',
    channel: '内推',
    feedbackHours: 1.5,
    isOverdue24h: false,
    evaluationSummary: '全流程耗时 6 天极速发放 Offer 并顺利入职',
    skills: ['分布式架构', 'SpringBoot', 'K8s'],
    updatedAt: '12-25 09:30',
  },
  {
    id: 'C110',
    name: '郑凯',
    phone: '13140875930',
    age: 25,
    university: '武汉理工大学',
    education: '本科',
    position: '前端开发工程师',
    stage: '业务复试',
    result: '通过',
    expectedSalary: '21k*14',
    nextInterviewTime: '2027-01-03 10:30',
    interviewer: '王总',
    channel: 'BOSS直聘',
    feedbackHours: 3.1,
    isOverdue24h: false,
    evaluationSummary: '一面通过，数据可视化大屏与Canvas性能优化亮眼，待总监复试',
    skills: ['React', 'ECharts', 'WebGL'],
    updatedAt: '昨日 16:40',
  },
  {
    id: 'C111',
    name: '刘子涵',
    phone: '15908148320',
    age: 23,
    university: '广东工业大学',
    education: '本科',
    position: '测试开发工程师',
    stage: '已淘汰/人才库',
    result: '淘汰',
    expectedSalary: '16k*13',
    nextInterviewTime: '-',
    interviewer: '张工',
    channel: '企微收集表',
    feedbackHours: 2.0,
    isOverdue24h: false,
    evaluationSummary: '一面淘汰：代码手撕题与自动化脚本实操暂未达标，已归入人才库',
    skills: ['功能测试', 'SQL', 'Postman'],
    updatedAt: '12-27 11:20',
  },
  {
    id: 'C112',
    name: '陆沉',
    phone: '18810294418',
    age: 22,
    university: '北京航空航天大学',
    education: '硕士',
    position: 'AI Agent开发实习生',
    stage: '业务复试',
    result: '通过',
    expectedSalary: '350/天',
    nextInterviewTime: '2027-01-04 14:30',
    interviewer: '王总',
    channel: 'AI简历建档',
    feedbackHours: 1.4,
    isOverdue24h: false,
    evaluationSummary: '一面通过：Multi-Agent 编排、Function Calling 与 Dify/LangGraph 实战经验扎实',
    skills: ['AI Agent', 'LangGraph', 'Python', 'RAG'],
    updatedAt: '昨日 19:10',
  },
  {
    id: 'C113',
    name: '江屿',
    phone: '13621907735',
    age: 23,
    university: '上海交通大学',
    education: '本科',
    position: 'FDE实习生',
    stage: '业务一面',
    result: '待评估',
    expectedSalary: '300/天',
    nextInterviewTime: '今日 16:30',
    interviewer: '张工',
    channel: 'BOSS直聘',
    feedbackHours: null,
    isOverdue24h: false,
    evaluationSummary: '客户现场方案交付与快速原型开发能力突出，熟悉全栈与大模型 API 集成',
    skills: ['FDE', '全栈开发', 'LLM集成', '客户方案落地'],
    updatedAt: '15:40',
  },
];

export const INITIAL_LOGS: AuditLogItem[] = [
  {
    logId: 'LOG-1003',
    timestamp: '昨日 18:20',
    candidateId: 'C107',
    candidateName: '周芷若',
    position: 'AI算法工程师',
    actionType: '群聊状态流转',
    fromState: '业务复试 (待评估)',
    toState: 'HR面与谈薪 (复试通过)',
    operator: '王总 (技术总监)',
    feedbackLatency: '1.8 小时',
    summary: '多模态评测工程经验丰富，推进HR谈薪',
  },
  {
    logId: 'LOG-1002',
    timestamp: '昨日 16:40',
    candidateId: 'C110',
    candidateName: '郑凯',
    position: '前端开发工程师',
    actionType: '群聊状态流转',
    fromState: '业务一面 (待评估)',
    toState: '业务复试 (一面通过)',
    operator: '张工 (面试官)',
    feedbackLatency: '3.1 小时',
    summary: '可视化大屏经验亮眼，约下周复试',
  },
  {
    logId: 'LOG-1001',
    timestamp: '12-28 17:00',
    candidateId: 'C108',
    candidateName: '林泽宇',
    position: '测试开发工程师',
    actionType: '群聊状态流转',
    fromState: 'HR面与谈薪',
    toState: 'Offer待入职 (23k*14)',
    operator: '林HR (招聘负责人)',
    feedbackLatency: '2.4 小时',
    summary: '谈薪一致，已发正式 Offer',
  },
];

export const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'msg-init-1',
    senderRole: 'system',
    senderName: '系统提示',
    timestamp: '09:30',
    text: '已接入「企业微信智能机器人 API 模式」与「腾讯智能表格双向同步接口」｜当前群聊已开启大群薪资隐私保护',
  },
  {
    id: 'msg-init-2',
    senderRole: 'bot',
    senderName: '招聘AI小助手',
    senderTitle: '机器人',
    timestamp: '09:30',
    text: '👋 早上好！今日共有 **5 位** 候选人安排一面（李明、王浩×2、陈思远、赵宇轩）。\n\n面试官面完无需打开表格，直接在群内 **@小助手 说一句话、丢简历文件、或发面评截图**，我将自动完成 JSON Schema 结构化抽取、防漏校验与腾讯智能表格实时更新。',
  },
];

export const SAMPLE_RESUME_TEXT = `【个人简历 - AI测试开发工程师】
姓名：林书瑶    年龄：26岁    手机：18852946729
毕业院校：哈尔滨工业大学（硕士 · 计算机科学与技术）
求职岗位：测试开发工程师    期望薪资：26k*15
工作与项目经历：
- 曾任某头部互联网质量效能部高级测开，主导大模型应用评测平台与自动化回归流水线建设；
- 精通 Python / Go、Pytest、Playwright 及 LLM 幻觉自动化评估（RAGAS），将回归效率提升 65%。`;

// Dynamically generates a crisp, authentic PNG screenshot DataURL for VLM vision testing!
export function generateSampleScreenshotDataUrl(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // WeCom card background
  ctx.fillStyle = '#F3F5F9';
  ctx.fillRect(0, 0, 640, 360);

  // Header bar
  ctx.fillStyle = '#2B6CB0';
  ctx.fillRect(0, 0, 640, 52);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 18px "Microsoft YaHei", sans-serif';
  ctx.fillText('企业微信 · 技术面试即时评估备忘截图', 20, 33);

  // White card
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(20, 68, 600, 270, 12);
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const lines = [
    { label: '候选人姓名：', val: '孙悦（编号 C105 · 手机尾号 9104）', bold: true, color: '#0F172A' },
    { label: '应聘岗位：', val: '测试开发工程师（重庆邮电大学 · 本科）', bold: false, color: '#334155' },
    { label: '面试轮次与结论：', val: '业务一面 — 通过 ✅（建议推进业务复试）', bold: true, color: '#059669' },
    { label: '期望薪资沟通：', val: '21k * 14薪', bold: false, color: '#334155' },
    { label: '建议复试时间：', val: '明天下午 15:00（由王总复试）', bold: false, color: '#2563EB' },
    { label: '面试官核心评价：', val: 'Playwright与Pytest自动化框架功底扎实，逻辑清晰', bold: false, color: '#475569' },
  ];

  let y = 108;
  lines.forEach((item) => {
    ctx.font = 'bold 15px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#64748B';
    ctx.fillText(item.label, 42, y);

    ctx.font = `${item.bold ? 'bold ' : ''}16px "Microsoft YaHei", sans-serif`;
    ctx.fillStyle = item.color;
    ctx.fillText(item.val, 175, y);
    y += 38;
  });

  return canvas.toDataURL('image/png');
}

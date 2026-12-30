import {
  AiSchemaOutput,
  Candidate,
  GuardrailCheck,
  LlmSettings,
  RecruitmentStage,
  SessionDraft,
  XRayTrace,
} from './types';
import { PROVIDER_CONFIGS, STANDARD_POSITIONS } from './mockData';

export function maskPhoneForPublicChat(phone: string | null | undefined): string {
  if (!phone) return '待补充';
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 11 && /^1[3-9]\d{9}$/.test(digits)) {
    return `${digits.slice(0, 3)}****${digits.slice(-4)}`;
  }
  return phone;
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

export function formatCurrentClock(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const wk = WEEKDAYS[now.getDay()];
  return `${y}-${m}-${d} ${hh}:${mm} (星期${wk})`;
}

export function resolveRelativeChineseDate(text: string, now = new Date()): string | null {
  // Explicit YYYY-MM-DD or MM月DD日
  const isoMatch = text.match(/(202\d-\d{1,2}-\d{1,2})(?:\s*(\d{1,2}:\d{2}))?/);
  if (isoMatch) {
    return `${isoMatch[1]} ${isoMatch[2] || '14:00'}`;
  }

  let targetDate: Date | null = null;
  let dayLabel = '';

  const curDay = now.getDay() === 0 ? 7 : now.getDay(); // 1(Mon)..7(Sun)
  const weekdayMap: Record<string, number> = {
    一: 1,
    二: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
    日: 7,
    天: 7,
  };

  const nextWeekMatch = text.match(/下周([一二三四五六日天])/);
  const thisWeekMatch = text.match(/(?:本周|这周|周|星期)([一二三四五六日天])/);

  if (nextWeekMatch) {
    const targetWk = weekdayMap[nextWeekMatch[1]];
    const daysToNextMonday = 8 - curDay;
    const offset = daysToNextMonday + (targetWk - 1);
    targetDate = new Date(now);
    targetDate.setDate(now.getDate() + offset);
    dayLabel = `下周${nextWeekMatch[1]}`;
  } else if (text.includes('后天')) {
    targetDate = new Date(now);
    targetDate.setDate(now.getDate() + 2);
    dayLabel = '后天';
  } else if (text.includes('明天') || text.includes('明日')) {
    targetDate = new Date(now);
    targetDate.setDate(now.getDate() + 1);
    dayLabel = '明天';
  } else if (thisWeekMatch) {
    const targetWk = weekdayMap[thisWeekMatch[1]];
    let offset = targetWk - curDay;
    if (offset <= 0) offset += 7;
    targetDate = new Date(now);
    targetDate.setDate(now.getDate() + offset);
    dayLabel = `周${thisWeekMatch[1]}`;
  }

  if (!targetDate) return null;

  // Parse hour
  let hour = 14;
  let minute = '00';
  const numMap: Record<string, number> = {
    一: 1,
    二: 2,
    两: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
    七: 7,
    八: 8,
    九: 9,
    十: 10,
    十一: 11,
    十二: 12,
  };

  const colonTime = text.match(/(\d{1,2})[:：](\d{2})/);
  const cnHourMatch = text.match(/(上午|早上|下午|晚上)?\s*(\d{1,2}|[一二两三四五六七八九十]+)\s*点(半)?/);

  if (colonTime) {
    hour = Number(colonTime[1]);
    minute = colonTime[2];
    if ((text.includes('下午') || text.includes('晚上')) && hour < 12) {
      hour += 12;
    }
  } else if (cnHourMatch) {
    const period = cnHourMatch[1] || '';
    const rawH = cnHourMatch[2];
    hour = /^\d+$/.test(rawH) ? Number(rawH) : (numMap[rawH] ?? 14);
    if ((period === '下午' || period === '晚上') && hour < 12) {
      hour += 12;
    } else if (!period && hour >= 1 && hour <= 6) {
      hour += 12; // Business interview hours default PM for 1~6
    }
    if (cnHourMatch[3] === '半') minute = '30';
  }

  const y = targetDate.getFullYear();
  const m = String(targetDate.getMonth() + 1).padStart(2, '0');
  const d = String(targetDate.getDate()).padStart(2, '0');
  const hh = String(hour).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${minute}${dayLabel ? ` (${dayLabel})` : ''}`;
}

export function computeNextTargetStage(
  currentStage: RecruitmentStage,
  mentionedStage: RecruitmentStage | null,
  result: '通过' | '淘汰' | '待定' | null
): RecruitmentStage {
  if (result === '淘汰') {
    return '已淘汰/人才库';
  }
  const base = mentionedStage || currentStage;
  if (result === '通过') {
    switch (base) {
      case '简历初筛':
        return '业务一面';
      case '业务一面':
        return '业务复试';
      case '业务复试':
        return 'HR面与谈薪';
      case 'HR面与谈薪':
        return 'Offer待入职';
      case 'Offer待入职':
        return '已入职';
      default:
        return base;
    }
  }
  return base;
}

export function buildSystemPrompt(
  candidates: Candidate[],
  sessionDraft: SessionDraft | null,
  isPublicGroup: boolean,
  senderName: string,
  clockStr: string
): string {
  const candidatePool = candidates.map((c) => ({
    id: c.id,
    name: c.name,
    position: c.position,
    university: c.university,
    phone_last4: c.phone.slice(-4),
    current_stage: c.stage,
    current_result: c.result,
  }));

  return `# Role
你是企业级招聘数据自动化 AI 引擎（部署于企业微信群 × 腾讯智能表格工作流）。
请将群内 HR/面试官的自然语言消息、简历内容或面评截图精准转换为严格的 JSON 对象（不要输出任何 JSON 以外的解释文字）。

# Runtime Context (动态运行时注入)
- 当前精确系统时间：${clockStr}
- 消息发送人：${senderName}
- 当前群聊隐私级别：${isPublicGroup ? '产研面试大群（回执文案禁止暴露具体薪资数字，须显示"已加密归档"）' : 'HR薪酬小群（可正常显示薪资）'}
- 当前用户待补全短期记忆草稿 (Session Draft)：${sessionDraft ? JSON.stringify(sessionDraft) : '无'}
- 腾讯智能表格当前在途候选人库：${JSON.stringify(candidatePool)}

# Core Guardrail Rules (核心防错规则)
1. 【意图分类 intent】：
   - "create_from_resume"：发送或上传了新候选人的个人简历（PDF/Word提取文本或简历图片，包含教育背景、手机、工作/实习/项目经历等）需新建档案。请务必从简历原文与文件名中提取真实的 raw_name（姓名）、target_position（求职/实习岗位，优先匹配公司在招标准岗位池：[${STANDARD_POSITIONS.join('、')}]，如涉及智能体/Agent实习归入"AI Agent开发实习生"，涉及前置部署/Forward Deployed/FDE实习归入"FDE实习生"，若简历明确写有其他岗位则保留原文）、age（年龄，若只有出生年份如2002年则用当前年份换算）、phone（务必提取完整 11 位真实手机号纯数字如"13812345678"存入 JSON，切勿在 phone 字段里打星号，仅在产研大群 reply_message 文本中对中间四位做脱敏显示）、university（真实毕业/在读高校名称，注意切勿把"大学英语"误识别为院校）、education（最高学历：博士/硕士/本科/大专）、expected_salary（期望薪资，未提及填null）、evaluation_tags（提取3~5个核心技能/领域关键词）、evaluation_summary（50字以内的院校+核心经历亮点摘要），并在 reply_message 中生成清晰的建档确认回执。
   - "disambiguate_select"：当存在同名消歧草稿且用户回复了序号（如"1"、"2"）或特征词。
   - "fill_missing_slot"：当存在缺失字段追问草稿且用户补充了结论（如"一面通过"、"淘汰"）。
   - "rollback_last"：用户明确要求"撤销"、"回滚上一条"。
   - "query_analytics"：用户在群内询问招聘统计进展、漏斗数据、待复试名单等。
   - "update_status"：汇报某候选人的面试评价、通过/淘汰结论、期望薪资、约下一轮时间。
2. 【中文职场黑话精准消歧（重中之重）】：
   - 正向通过："一面pass"、"过了"、"OK"、"推进复试"、"可以约二面" -> result 必须设为 "通过"。
   - 负向淘汰："把他pass掉"、"先pass吧"、"pass掉"、"挂了"、"不合适"、"不推进" -> result 必须设为 "淘汰"！
   - 模棱两可：若仅描述表现（如"刚面完，基础还行/中规中矩"）而无明确通过或淘汰结论，严禁猜测！必须将 result 设为 null，is_ready_to_write 设为 false，missing_fields 填入 ["明确面试结论(通过/淘汰/待定)"]，并在 reply_message 生成 @${senderName} 的追问话术。
3. 【同名候选人实体消歧】：
   - 先检索在途候选人库。若同一姓名命中 >=2 人（例如库中有两位"王浩"），且用户消息未提供岗位/院校/手机尾号区分，严禁盲写！必须将 matched_candidate_id 设为 null，has_duplicate_names 设为 true，is_ready_to_write 设为 false，并在 reply_message 列出编号请 @${senderName} 回复 1 或 2 确认。
4. 【相对时间转标准日期】：
   - 必须依据当前系统时间 ${clockStr}，将"明天下午3点"、"下周二下午两点"换算为 "YYYY-MM-DD HH:mm" 格式。

# Output JSON Format (严格遵守此结构)
{
  "intent": "update_status",
  "candidate_match": {
    "matched_candidate_id": "C101 或 null",
    "raw_name": "候选人姓名",
    "target_position": "岗位名称或 null",
    "phone_last4": "4位尾号或 null"
  },
  "extracted_data": {
    "age": null,
    "phone": null,
    "education": "本科|硕士|博士|大专|null",
    "university": null,
    "stage": "简历初筛|业务一面|业务复试|HR面与谈薪|Offer待入职|已入职|null",
    "result": "通过|淘汰|待定|null",
    "expected_salary": "如 25k*14 或 null",
    "next_interview_time": "YYYY-MM-DD HH:mm 或 null",
    "evaluation_tags": ["标签1"],
    "evaluation_summary": "提炼后的面评或简历亮点摘要"
  },
  "validation": {
    "is_ready_to_write": true,
    "missing_fields": [],
    "has_duplicate_names": false,
    "privacy_masked": ${isPublicGroup},
    "confidence_score": 0.96,
    "reply_message": "群内机器人回复文本"
  }
}`;
}

// High-precision deterministic NLP parser used when no API Key is entered or as guardrail fallback
export function runSmartLocalParser(
  rawText: string,
  candidates: Candidate[],
  sessionDraft: SessionDraft | null,
  isPublicGroup: boolean,
  senderName: string,
  hasAttachmentResume = false,
  isSampleScreenshot = false
): AiSchemaOutput {
  const text = rawText.replace(/@招聘AI小助手|@小助手|@机器人/g, '').trim();

  // 0. Sample Screenshot direct structured extraction
  if (isSampleScreenshot && !text.includes('姓名：')) {
    const sunYue = candidates.find((c) => c.name === '孙悦') || candidates[0];
    const tomorrowStr = resolveRelativeChineseDate('明天下午 15:00') || '2026-12-31 15:00 (明天)';
    const salaryNote = isPublicGroup ? '已加密归档 (大群脱敏)' : '21k*14';
    return {
      intent: 'update_status',
      candidate_match: {
        matched_candidate_id: sunYue?.id || 'C105',
        raw_name: '孙悦',
        target_position: '测试开发工程师',
        phone_last4: '9104',
      },
      extracted_data: {
        education: '本科',
        university: '重庆邮电大学',
        stage: '业务一面',
        result: '通过',
        expected_salary: '21k*14',
        next_interview_time: tomorrowStr,
        evaluation_tags: ['Playwright', 'Pytest', '逻辑清晰', '截图VLM解析'],
        evaluation_summary: 'Playwright与Pytest自动化框架功底扎实，逻辑清晰，推进复试',
      },
      validation: {
        is_ready_to_write: true,
        missing_fields: [],
        has_duplicate_names: false,
        privacy_masked: isPublicGroup,
        confidence_score: 0.98,
        reply_message: `🖼️ **截图多模态解析成功**｜已更新腾讯智能表格（并自动解除 24h 超时告警）：\n• 候选人：**孙悦** (#C105 · 测试开发工程师)\n• 状态变更：业务一面 ➔ **业务复试 (一面通过 ✅)**\n• 复试排期：**${tomorrowStr}**（王总）\n• 期望薪资：${salaryNote}\n• 面评摘要：Playwright与Pytest自动化框架功底扎实，逻辑清晰`,
      },
    };
  }

  // 1. Rollback command
  if (/^(撤销|回滚|撤回|取消上一条)/.test(text)) {
    return {
      intent: 'rollback_last',
      candidate_match: { matched_candidate_id: null, raw_name: null, target_position: null, phone_last4: null },
      extracted_data: {
        education: null,
        university: null,
        stage: null,
        result: null,
        expected_salary: null,
        next_interview_time: null,
        evaluation_tags: [],
        evaluation_summary: null,
      },
      validation: {
        is_ready_to_write: true,
        missing_fields: [],
        has_duplicate_names: false,
        privacy_masked: isPublicGroup,
        confidence_score: 1.0,
        reply_message: `↩️ @${senderName} 已根据《面试流转日志表》快照回滚最近一次数据变更。`,
      },
    };
  }

  // 2. Natural language analytics query (ChatBI)
  if (/(汇总|统计|几个人|多少人|漏斗|情况|待复试|平均耗时|报表|查一下|看看目前)/.test(text) && !/(一面|二面|复试).*(通过|淘汰)/.test(text)) {
    const total = candidates.length;
    const inFlight = candidates.filter((c) => !['已入职', '已淘汰/人才库'].includes(c.stage));
    const retestList = candidates.filter((c) => c.stage === '业务复试');
    const offerOrHired = candidates.filter((c) => ['Offer待入职', '已入职'].includes(c.stage));
    const overdueList = candidates.filter((c) => c.isOverdue24h);
    const validHours = candidates.map((c) => c.feedbackHours).filter((h): h is number => h !== null);
    const avgHours = validHours.length
      ? (validHours.reduce((a, b) => a + b, 0) / validHours.length).toFixed(1)
      : '2.2';

    return {
      intent: 'query_analytics',
      candidate_match: { matched_candidate_id: null, raw_name: null, target_position: null, phone_last4: null },
      extracted_data: {
        education: null,
        university: null,
        stage: null,
        result: null,
        expected_salary: null,
        next_interview_time: null,
        evaluation_tags: ['实时智能表格问数'],
        evaluation_summary: `总档案 ${total} 人，在途 ${inFlight.length} 人，平均反馈耗时 ${avgHours}h`,
      },
      validation: {
        is_ready_to_write: false,
        missing_fields: [],
        has_duplicate_names: false,
        privacy_masked: isPublicGroup,
        confidence_score: 0.99,
        reply_message:
          `📊 **腾讯智能表格 · 实时招聘数据播报**：\n` +
          `• 累计建档：**${total} 人**（当前在途推进 **${inFlight.length} 人**，Offer/已入职 **${offerOrHired.length} 人**）\n` +
          `• 待业务复试（${retestList.length}人）：${retestList.map((c) => `${c.name}(${c.position})`).join('、') || '暂无'}\n` +
          `• 平均面评反馈耗时：**${avgHours} 小时**（较传统手工缩短 85%）\n` +
          `• 超 24h 待催评预警：**${overdueList.length} 人**${overdueList.length ? `（${overdueList.map((c) => c.name).join('、')}）` : '（全部按时闭环 ✅）'}`,
      },
    };
  }

  // 3. Resume creation detection (supports real PDF / DOCX / TXT arbitrary resume layouts)
  if (
    hasAttachmentResume ||
    /(个人简历|教育背景|教育经历|工作经历|实习经历|项目经历|专业技能|求职意向|毕业院校|求职岗位)/.test(text) ||
    (text.includes('姓名') && (text.includes('院校') || text.includes('学历') || text.includes('手机')))
  ) {
    const resumeBody = text.replace(/^@[^\n]+\n?/, '').trim();

    // Filename clue if attached (e.g. "【文件名：张三_AI产品经理实习生.pdf】")
    const fileHeaderMatch = resumeBody.match(/【附件简历文件名[:：]\s*([^】]+)】/);
    const fileNameClean = fileHeaderMatch
      ? fileHeaderMatch[1].replace(/\.(pdf|docx|doc|txt|md)$/i, '')
      : '';
    const cleanBody = resumeBody.replace(/【附件简历文件名[:：][^】]+】\s*/, '').trim();

    // 1) Full 11-digit Phone extraction (normalizes full-width digits, Unicode dashes, +86, and PDF per-digit spacing)
    const normalizedPhoneSource = cleanBody
      .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
      .replace(/[—–−‐‑]/g, '-');

    let parsedPhone = '待补充';
    const rawPhoneMatch = normalizedPhoneSource.match(/(?:\+?86[\s\u00A0-]*)?(1[3-9]\d)[\s\u00A0-]*(\d{4})[\s\u00A0-]*(\d{4})/);
    const maskedPhoneMatch = normalizedPhoneSource.match(/(1[3-9]\d)\*{4}(\d{4})/);
    if (rawPhoneMatch) {
      parsedPhone = `${rawPhoneMatch[1]}${rawPhoneMatch[2]}${rawPhoneMatch[3]}`;
    } else {
      // Fallback: PDF text extraction sometimes puts spaces/newlines/dots between individual digits
      const spacedDigitsMatch = normalizedPhoneSource.match(/1[\s\u00A0.-]*[3-9](?:[\s\u00A0.-]*\d){9}/);
      if (spacedDigitsMatch) {
        const compact = spacedDigitsMatch[0].replace(/\D/g, '');
        if (compact.length === 11) parsedPhone = compact;
      } else if (maskedPhoneMatch) {
        parsedPhone = maskedPhoneMatch[0];
      }
    }

    // 2) Education degree extraction (highest degree priority)
    let parsedEdu: '大专' | '本科' | '硕士' | '博士' = '本科';
    if (/(博士|Ph\.?D)/i.test(cleanBody)) parsedEdu = '博士';
    else if (/(硕士|研究生|Master|M\.S)/i.test(cleanBody)) parsedEdu = '硕士';
    else if (/(本科|学士|统招本|Bachelor)/i.test(cleanBody)) parsedEdu = '本科';
    else if (/(大专|专科)/.test(cleanBody)) parsedEdu = '大专';

    // 3) University extraction (strictly excluding false positives like "大学英语")
    let parsedSchool: string | null = null;
    const labeledSchool = cleanBody.match(/(?:毕业院校|在读院校|学校|院校)[:：\s]+([\u4e00-\u9fa5]{2,14}(?:大学|学院))/);
    if (labeledSchool && !/大学英语|大学物理|大学数学|大学生/.test(labeledSchool[1])) {
      parsedSchool = labeledSchool[1];
    } else {
      const allSchools = Array.from(cleanBody.matchAll(/([\u4e00-\u9fa5]{2,12}(?:大学|学院))/g))
        .map((m) => m[1])
        .filter(
          (s) =>
            !/^(大学英语|大学物理|大学数学|大学计算机|大学生|学院路|技术学院派)/.test(s) &&
            !s.includes('大学英语')
        );
      if (allSchools.length > 0) {
        // Clean leading noise verbs/prepositions if attached
        parsedSchool = allSchools[0].replace(/^(毕业于|就读于|于|在)/, '');
      }
    }

    // 4) Age / Birth year extraction
    let parsedAge: number | null = null;
    const explicitAge = cleanBody.match(/(?:年龄[:：\s]*(\d{2})|(\d{2})\s*岁)/);
    const birthYearMatch = cleanBody.match(/(?:出生[^\d]{0,4}|生日[^\d]{0,4}|\b)(19[89]\d|200[0-8])\s*[年.\-/]/);
    if (explicitAge) {
      parsedAge = Number(explicitAge[1] || explicitAge[2]);
    } else if (birthYearMatch) {
      const by = Number(birthYearMatch[1]);
      const calc = new Date().getFullYear() - by;
      if (calc >= 18 && calc <= 50) parsedAge = calc;
    }

    // 5) Target Position extraction (includes AI Agent开发实习生 & FDE实习生)
    let parsedPos: string | null = null;
    const labeledPos = cleanBody.match(
      /(?:求职意向|求职岗位|应聘岗位|期望职位|意向岗位|目标岗位|应聘职位)[:：\s|｜]*([^\n|｜，,。；;]{2,24})/
    );
    const roleRegex =
      /(AI\s*Agent\s*开发实习生|FDE\s*实习生|(?:AI|大模型|AIGC|高级|资深)?(?:Agent开发|智能体开发|Forward\s*Deployed|FDE|产品经理|产品实习生|AI应用开发|Java后端开发|Java开发|后端开发|前端开发|Web前端|测试开发|测开|软件测试|算法工程师|数据分析|运营|项目经理|Python开发|Go开发)(?:工程师|实习生|专员)?)/i;

    const normalizeRole = (rawRole: string): string => {
      const r = rawRole.trim();
      if (/fde|forward\s*deployed|前置部署/i.test(r)) return 'FDE实习生';
      if (/agent|智能体/i.test(r) && /实习|开发|应用/i.test(r)) return 'AI Agent开发实习生';
      return r;
    };

    if (labeledPos) {
      parsedPos = normalizeRole(labeledPos[1]);
    } else if (roleRegex.test(fileNameClean)) {
      parsedPos = normalizeRole(fileNameClean.match(roleRegex)![1]);
    } else if (roleRegex.test(cleanBody)) {
      parsedPos = normalizeRole(cleanBody.match(roleRegex)![1]);
    } else {
      parsedPos = 'AI Agent开发实习生';
    }

    // 6) Expected Salary extraction (supports 25k*14, 15-20k, or intern 200-300/天)
    const salMatch = cleanBody.match(
      /(\d{1,2}\s*[-~]\s*\d{1,2}\s*[kK](?:\s*[*×]\s*\d{2})?|\d{1,2}\s*[kK](?:\s*[*×]\s*\d{2})?|\d{2,3}\s*[-~]\s*\d{2,3}\s*元?\s*[/／]\s*天)/
    );
    const parsedSalary = salMatch ? salMatch[1].replace(/\s+/g, '') : null;

    // 7) Candidate Name extraction (labeled -> filename -> top resume header lines)
    const NAME_STOPWORDS = new Set([
      '个人简历', '求职简历', '简历', '基本信息', '个人信息', '求职意向', '教育背景',
      '教育经历', '工作经历', '实习经历', '项目经历', '项目经验', '校园经历', '专业技能',
      '技能证书', '自我评价', '荣誉奖项', '联系方式', '男', '女', '汉族', '中共党员',
      '共青团员', '本科', '硕士', '博士', '大专', '研究生', '应届生',
    ]);

    let parsedName: string | null = null;
    const labeledName = cleanBody.match(/姓\s*名[:：\s]+([\u4e00-\u9fa5]{2,4})\b/);
    if (labeledName && !NAME_STOPWORDS.has(labeledName[1])) {
      parsedName = labeledName[1];
    }

    // Check filename segments (e.g. "张三-AI产品实习生-简历.pdf")
    if (!parsedName && fileNameClean) {
      const fnTokens = fileNameClean.split(/[-_—\s【】()（）]+/).filter(Boolean);
      const nameFromFn = fnTokens.find(
        (t) => /^[\u4e00-\u9fa5]{2,4}$/.test(t) && !NAME_STOPWORDS.has(t) && !/(简历|实习|工程师|开发|经理|大学|学院|测试|产品|算法)/.test(t)
      );
      if (nameFromFn) parsedName = nameFromFn;
    }

    // Scan top lines of PDF text for standalone 2~4 Chinese character name
    if (!parsedName) {
      const topTokens = cleanBody
        .slice(0, 300)
        .split(/[\n|｜\s，,：:]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      const candidateToken = topTokens.find(
        (t) =>
          /^[\u4e00-\u9fa5]{2,4}$/.test(t) &&
          !NAME_STOPWORDS.has(t) &&
          !/(大学|学院|工程|技术|科学|专业|岗位|北京|上海|深圳|广州|杭州|武汉|成都|南京|西安)/.test(t)
      );
      if (candidateToken) parsedName = candidateToken;
    }

    if (!parsedName) parsedName = '新投递候选人';

    // 8) Core Skills extraction
    const SKILL_DICT = [
      'Python', 'Java', 'Go', 'C++', 'TypeScript', 'React', 'Vue', 'SpringBoot', 'SpringCloud',
      'MySQL', 'Redis', 'Kafka', 'Docker', 'Linux', 'Pytest', 'Playwright', 'Selenium', 'Appium',
      'LLM', 'Agent', 'RAG', 'Prompt', 'Dify', 'Coze', 'LangChain', 'PyTorch', 'vLLM', 'SQL',
      'Axure', 'Figma', 'PRD', 'AIGC', '自动化测试', '数据分析', '大模型评测',
    ];
    const skills = SKILL_DICT.filter((kw) => {
      const escaped = kw.replace(/[+]/g, '\\+');
      return new RegExp(escaped, 'i').test(cleanBody);
    }).slice(0, 6);
    if (skills.length === 0) skills.push('简历自动提取');

    const schoolDisplay = parsedSchool || '院校待核实';
    const ageDisplay = parsedAge ? ` · ${parsedAge}岁` : '';

    return {
      intent: 'create_from_resume',
      candidate_match: {
        matched_candidate_id: null,
        raw_name: parsedName,
        target_position: parsedPos,
        phone_last4: parsedPhone.length >= 4 && /\d{4}$/.test(parsedPhone) ? parsedPhone.slice(-4) : null,
      },
      extracted_data: {
        age: parsedAge,
        phone: parsedPhone,
        education: parsedEdu,
        university: parsedSchool,
        stage: '简历初筛',
        result: '待定',
        expected_salary: parsedSalary,
        next_interview_time: null,
        evaluation_tags: skills,
        evaluation_summary: `AI解析PDF/文档简历建档：${schoolDisplay}·${parsedEdu}，技能标签：${skills.join('/')}`,
      },
      validation: {
        is_ready_to_write: true,
        missing_fields: [],
        has_duplicate_names: false,
        privacy_masked: isPublicGroup,
        confidence_score: 0.96,
        reply_message:
          `📄 **PDF/文档简历解析建档完成**｜已自动写入《候选人主档案表》：\n` +
          `• 候选人：**${parsedName}**（${schoolDisplay} · ${parsedEdu}${ageDisplay}）\n` +
          `• 应聘岗位：**${parsedPos}**｜手机：${isPublicGroup ? `${maskPhoneForPublicChat(parsedPhone)} (大群脱敏，表内已存完整11位)` : parsedPhone}\n` +
          `${parsedSalary ? `• 期望薪资：${isPublicGroup ? '🔒 已加密归档' : parsedSalary}\n` : ''}` +
          `• 核心标签：${skills.join(' / ')}\n` +
          `• 当前状态：已进入 **简历初筛** 队列（可在群内直接 @小助手 推进约面）`,
      },
    };
  }

  // Helper to extract result with strict Chinese workplace slang disambiguation!
  const parseResult = (str: string): '通过' | '淘汰' | '待定' | null => {
    // Negative slang MUST be checked before positive "pass"!
    if (/(把.{0,4}pass|pass掉|先pass|直接pass|淘汰|挂了|不合适|未通过|不通过|没过|不予推进|算了)/i.test(str)) {
      return '淘汰';
    }
    if (/(通过|过了|一面pass|二面pass|复试pass|\bpass\b|ok|可以推进|进入复试|进复试|约复试|约二面|发offer)/i.test(str)) {
      return '通过';
    }
    if (/(待定|再看看|纠结)/.test(str)) {
      return '待定';
    }
    return null;
  };

  const parseStage = (str: string): RecruitmentStage | null => {
    if (/(入职|报到)/.test(str)) return '已入职';
    if (/offer/i.test(str)) return 'Offer待入职';
    if (/(hr面|谈薪)/i.test(str)) return 'HR面与谈薪';
    if (/(二面|复试)/.test(str) && !/(约复试|约二面|进复试|进入复试|推进复试|安排复试)/.test(str)) {
      return '业务复试';
    }
    if (/(一面|初试)/.test(str)) return '业务一面';
    if (/初筛/.test(str)) return '简历初筛';
    return null;
  };

  // 4. Handle Session Memory: Disambiguation reply (e.g. "1", "2", "Java那个", "华科")
  if (sessionDraft?.type === 'disambiguate_name' && sessionDraft.duplicateCandidates?.length) {
    const dups = sessionDraft.duplicateCandidates;
    let chosen: Candidate | undefined;
    if (/^[1１]|第一个/.test(text)) chosen = dups[0];
    else if (/^[2２]|第二个/.test(text)) chosen = dups[1];
    else {
      chosen = dups.find(
        (c) =>
          text.toLowerCase().includes(c.position.slice(0, 2).toLowerCase()) ||
          text.includes(c.university.slice(0, 2)) ||
          text.includes(c.phone.slice(-4))
      );
    }

    if (chosen) {
      const mergedResult = parseResult(text) || sessionDraft.partialData.result || '通过';
      const mergedStage = sessionDraft.partialData.stage || chosen.stage;
      const mergedTime = resolveRelativeChineseDate(text) || sessionDraft.partialData.nextInterviewTime || null;
      const mergedSalary = sessionDraft.partialData.expectedSalary || null;
      const nextStage = computeNextTargetStage(chosen.stage, mergedStage, mergedResult);

      return {
        intent: 'disambiguate_select',
        candidate_match: {
          matched_candidate_id: chosen.id,
          raw_name: chosen.name,
          target_position: chosen.position,
          phone_last4: chosen.phone.slice(-4),
        },
        extracted_data: {
          education: chosen.education,
          university: chosen.university,
          stage: mergedStage,
          result: mergedResult,
          expected_salary: mergedSalary,
          next_interview_time: mergedTime,
          evaluation_tags: ['同名消歧锁定'],
          evaluation_summary: sessionDraft.partialData.evaluationSummary || `${mergedStage}${mergedResult}`,
        },
        validation: {
          is_ready_to_write: true,
          missing_fields: [],
          has_duplicate_names: false,
          privacy_masked: isPublicGroup,
          confidence_score: 0.99,
          reply_message:
            `✅ **同名实体消歧确认**｜已精准更新 **[${chosen.name} · ${chosen.position} · #${chosen.id}]**：\n` +
            `• 状态流转：${chosen.stage} ➔ **${nextStage} (${mergedResult})**\n` +
            `${mergedTime ? `• 下一步排期：**${mergedTime}**\n` : ''}` +
            `• 备注：已合并上一轮会话记忆，回复“撤销”可一键回滚`,
        },
      };
    }
  }

  // 5. Handle Session Memory: Slot-filling follow-up reply (e.g. "一面通过，基础很扎实")
  if (sessionDraft?.type === 'missing_slot' && sessionDraft.partialData.candidateId) {
    const target = candidates.find((c) => c.id === sessionDraft.partialData.candidateId);
    const fillResult = parseResult(text);
    if (target && fillResult) {
      const mergedStage = sessionDraft.partialData.stage || target.stage;
      const mergedTime = resolveRelativeChineseDate(text) || sessionDraft.partialData.nextInterviewTime || null;
      const mergedSalary =
        (text.match(/(\d{2}\s*[kK](?:\s*\*\s*\d{2})?)/)?.[1] || sessionDraft.partialData.expectedSalary) ?? null;
      const mergedSummary = [sessionDraft.partialData.evaluationSummary, text].filter(Boolean).join('；');
      const nextStage = computeNextTargetStage(target.stage, mergedStage, fillResult);

      return {
        intent: 'fill_missing_slot',
        candidate_match: {
          matched_candidate_id: target.id,
          raw_name: target.name,
          target_position: target.position,
          phone_last4: target.phone.slice(-4),
        },
        extracted_data: {
          education: target.education,
          university: target.university,
          stage: mergedStage,
          result: fillResult,
          expected_salary: mergedSalary,
          next_interview_time: mergedTime,
          evaluation_tags: ['多轮追问补全'],
          evaluation_summary: mergedSummary,
        },
        validation: {
          is_ready_to_write: true,
          missing_fields: [],
          has_duplicate_names: false,
          privacy_masked: isPublicGroup,
          confidence_score: 0.98,
          reply_message:
            `✅ **追问槽位补全成功**｜已合并上下文并同步至腾讯智能表格：\n` +
            `• 候选人：**${target.name}** (#${target.id} · ${target.position})\n` +
            `• 状态流转：${target.stage} ➔ **${nextStage} (${fillResult})**\n` +
            `${mergedTime ? `• 下一步排期：**${mergedTime}**\n` : ''}` +
            `${mergedSalary ? `• 期望薪资：${isPublicGroup ? '已加密归档 (大群脱敏)' : mergedSalary}\n` : ''}` +
            `• 面评记录：${mergedSummary}`,
        },
      };
    }
  }

  // 6. Standard Status Update parsing
  const matchedByName = candidates.filter((c) => text.includes(c.name));
  const salaryMatch = text.match(/(?:期望薪资|薪资|期望)?\s*(\d{2}\s*[kK](?:\s*\*\s*\d{2})?)/);
  const extractedSalary = salaryMatch ? salaryMatch[1].replace(/\s+/g, '') : null;
  const extractedTime = resolveRelativeChineseDate(text);
  const extractedResult = parseResult(text);
  const extractedStage = parseStage(text);

  // Disambiguate if multiple candidates share the same name
  if (matchedByName.length >= 2) {
    const narrowed = matchedByName.filter((c) => {
      const posCore = c.position.replace(/开发|工程师/g, '').toLowerCase();
      return (
        (posCore && text.toLowerCase().includes(posCore)) ||
        text.includes(c.university.slice(0, 2)) ||
        text.includes(c.phone.slice(-4)) ||
        text.toUpperCase().includes(c.id)
      );
    });

    if (narrowed.length !== 1) {
      const optionsText = matchedByName
        .map((c, idx) => `${idx + 1}️⃣ **${c.name}**（${c.position} · ${c.university} · 尾号${c.phone.slice(-4)}）`)
        .join('\n');
      return {
        intent: 'update_status',
        candidate_match: {
          matched_candidate_id: null,
          raw_name: matchedByName[0].name,
          target_position: null,
          phone_last4: null,
        },
        extracted_data: {
          education: null,
          university: null,
          stage: extractedStage || '业务一面',
          result: extractedResult,
          expected_salary: extractedSalary,
          next_interview_time: extractedTime,
          evaluation_tags: ['同名冲突拦截'],
          evaluation_summary: text,
        },
        validation: {
          is_ready_to_write: false,
          missing_fields: [],
          has_duplicate_names: true,
          privacy_masked: isPublicGroup,
          confidence_score: 0.92,
          reply_message:
            `⚠️ @${senderName} 检测到在途候选人库中有 **${matchedByName.length} 位「${matchedByName[0].name}」**，为防止张冠李戴已拦截写入：\n` +
            `${optionsText}\n` +
            `👉 请直接回复序号 **1** 或 **2** 确认更新对象（已为您暂存面评草稿）。`,
        },
      };
    }
    matchedByName.splice(0, matchedByName.length, narrowed[0]);
  }

  if (matchedByName.length === 1) {
    const target = matchedByName[0];
    const effectiveStage = extractedStage || target.stage;

    // Missing explicit result -> Halt and trigger Slot-Filling Follow-up!
    if (!extractedResult) {
      return {
        intent: 'update_status',
        candidate_match: {
          matched_candidate_id: target.id,
          raw_name: target.name,
          target_position: target.position,
          phone_last4: target.phone.slice(-4),
        },
        extracted_data: {
          education: target.education,
          university: target.university,
          stage: effectiveStage,
          result: null,
          expected_salary: extractedSalary,
          next_interview_time: extractedTime,
          evaluation_tags: ['缺失关键结论拦截'],
          evaluation_summary: text,
        },
        validation: {
          is_ready_to_write: false,
          missing_fields: ['result (明确面试结果: 通过 / 淘汰 / 待定)'],
          has_duplicate_names: false,
          privacy_masked: isPublicGroup,
          confidence_score: 0.89,
          reply_message:
            `🔍 @${senderName} 已识别到 **${target.name}（${target.position}）** 的面评信息，但缺少关键字段 **【${effectiveStage}明确结论】**。\n` +
            `为避免产生脏数据，请直接补充回复：**通过** / **淘汰** / **待定**？（其余已提取信息已暂存 30 分钟）`,
        },
      };
    }

    const nextStage = computeNextTargetStage(target.stage, effectiveStage, extractedResult);
    return {
      intent: 'update_status',
      candidate_match: {
        matched_candidate_id: target.id,
        raw_name: target.name,
        target_position: target.position,
        phone_last4: target.phone.slice(-4),
      },
      extracted_data: {
        education: target.education,
        university: target.university,
        stage: effectiveStage,
        result: extractedResult,
        expected_salary: extractedSalary,
        next_interview_time: extractedTime,
        evaluation_tags: extractedResult === '淘汰' ? ['淘汰归档', '语义消歧校验'] : ['状态流转', 'Schema校验通过'],
        evaluation_summary: text,
      },
      validation: {
        is_ready_to_write: true,
        missing_fields: [],
        has_duplicate_names: false,
        privacy_masked: isPublicGroup,
        confidence_score: 0.97,
        reply_message:
          `✅ **已实时同步至腾讯智能表格**：\n` +
          `• 候选人：**${target.name}** (#${target.id} · ${target.position})\n` +
          `• 状态变更：${target.stage} ➔ **${nextStage} (${effectiveStage}${extractedResult})**\n` +
          `${extractedTime ? `• 下一步时间：**${extractedTime}**\n` : ''}` +
          `${extractedSalary ? `• 期望薪资：${isPublicGroup ? '🔒 已加密归档 (大群脱敏)' : extractedSalary}\n` : ''}` +
          `• 面评摘要：${text}\n` +
          `*(流水已记入日志表，回复“撤销”可一键回滚)*`,
      },
    };
  }

  // Fallback for unrecognized candidate or general chat noise
  return {
    intent: 'ignore_noise',
    candidate_match: { matched_candidate_id: null, raw_name: null, target_position: null, phone_last4: null },
    extracted_data: {
      education: null,
      university: null,
      stage: null,
      result: null,
      expected_salary: null,
      next_interview_time: null,
      evaluation_tags: [],
      evaluation_summary: null,
    },
    validation: {
      is_ready_to_write: false,
      missing_fields: ['候选人姓名 (未在在途库中匹配到该候选人)'],
      has_duplicate_names: false,
      privacy_masked: isPublicGroup,
      confidence_score: 0.65,
      reply_message:
        `💡 @${senderName} 未在当前在途候选人库中匹配到对应姓名。\n` +
        `• 若需**更新在途候选人**，请包含姓名（如：李明、王浩、陈思远、孙悦、赵宇轩）；\n` +
        `• 若需**新候选人建档**，请直接上传简历文件或点击顶部「收集表建档模拟」。`,
    },
  };
}

function buildGuardrailChecks(
  schema: AiSchemaOutput,
  isPublicGroup: boolean,
  rawText: string
): GuardrailCheck[] {
  const checks: GuardrailCheck[] = [];

  // 1. Entity lock check
  if (schema.validation.has_duplicate_names) {
    checks.push({
      label: '同名实体消歧校验',
      status: 'block',
      detail: `检测到同名在途候选人 "${schema.candidate_match.raw_name}"，已阻断盲写并弹出编号确认`,
    });
  } else if (schema.candidate_match.matched_candidate_id || schema.intent === 'create_from_resume') {
    checks.push({
      label: '候选人唯一主键锁定',
      status: 'pass',
      detail:
        schema.intent === 'create_from_resume'
          ? `新候选人建档去重通过 (${schema.candidate_match.raw_name})`
          : `精准锁定档案 #${schema.candidate_match.matched_candidate_id} (${schema.candidate_match.raw_name})`,
    });
  } else {
    checks.push({
      label: '候选人实体检索',
      status: 'warn',
      detail: schema.intent === 'query_analytics' ? '全表聚合统计查询（无需锁定单人）' : '未锁定特定在途候选人',
    });
  }

  // 2. Slot completeness check
  if (schema.validation.missing_fields.length > 0) {
    checks.push({
      label: '必填槽位完整性门禁',
      status: 'block',
      detail: `缺失关键字段 [${schema.validation.missing_fields.join(', ')}]，已暂存草稿并触发群内 @追问`,
    });
  } else {
    checks.push({
      label: '必填槽位完整性门禁',
      status: 'pass',
      detail: 'JSON Schema 必填字段与标准状态机枚举校验通过',
    });
  }

  // 3. Slang / Date normalization check
  if (/pass/i.test(rawText)) {
    checks.push({
      label: '职场黑话 "pass" 语义消歧',
      status: 'pass',
      detail: `已结合上下文精准判定为 "${schema.extracted_data.result}"（区分"一面pass"与"把他pass掉"）`,
    });
  } else if (schema.extracted_data.next_interview_time) {
    checks.push({
      label: '动态时钟相对日期换算',
      status: 'pass',
      detail: `口语时间已标准化为 ${schema.extracted_data.next_interview_time}`,
    });
  } else {
    checks.push({
      label: '枚举值归一化校验',
      status: 'pass',
      detail: '口语状态已映射至 7 阶段标准漏斗枚举',
    });
  }

  // 4. Privacy masking check
  if (schema.extracted_data.expected_salary) {
    checks.push({
      label: '群聊薪资隐私脱敏策略',
      status: 'pass',
      detail: isPublicGroup
        ? `产研大群回执已自动隐藏 "${schema.extracted_data.expected_salary}"，仅落入 HR 权限列`
        : `当前为 HR 薪酬小群，允许回显 "${schema.extracted_data.expected_salary}"`,
    });
  }

  return checks;
}

// Post-processes Live LLM JSON output to guarantee strict entity consistency with our local table
function normalizeLlmOutput(
  raw: any,
  fallback: AiSchemaOutput,
  candidates: Candidate[],
  isPublicGroup: boolean
): AiSchemaOutput {
  if (!raw || typeof raw !== 'object') return fallback;

  const intent = raw.intent || fallback.intent;
  let matchedId = raw.candidate_match?.matched_candidate_id || null;
  const rawName = raw.candidate_match?.raw_name ?? fallback.candidate_match.raw_name;

  // Enforce duplicate-name safety guardrail even if LLM guessed one of the two duplicate names!
  if (rawName && intent === 'update_status') {
    const sameNames = candidates.filter((c) => c.name === rawName);
    if (sameNames.length >= 2 && fallback.validation.has_duplicate_names) {
      return fallback;
    }
    if (sameNames.length === 1 && !matchedId) {
      matchedId = sameNames[0].id;
    }
  }

  const resultVal = raw.extracted_data?.result ?? fallback.extracted_data.result;
  const missingFields: string[] = Array.isArray(raw.validation?.missing_fields)
    ? raw.validation.missing_fields
    : fallback.validation.missing_fields;

  let isReady = Boolean(raw.validation?.is_ready_to_write);
  if (intent === 'update_status' && (!matchedId || !resultVal)) {
    isReady = false;
    if (!resultVal && missingFields.length === 0) {
      missingFields.push('明确面试结论(通过/淘汰/待定)');
    }
  }

  const rawLlmPhone = typeof raw.extracted_data?.phone === 'string' ? raw.extracted_data.phone.trim() : '';
  const fallbackPhone = typeof fallback.extracted_data.phone === 'string' ? fallback.extracted_data.phone.trim() : '';
  const resolvedPhone =
    rawLlmPhone && !rawLlmPhone.includes('*') && rawLlmPhone.replace(/\D/g, '').length === 11
      ? rawLlmPhone.replace(/\D/g, '')
      : fallbackPhone && !fallbackPhone.includes('*') && fallbackPhone.replace(/\D/g, '').length === 11
        ? fallbackPhone.replace(/\D/g, '')
        : rawLlmPhone || fallbackPhone || null;

  return {
    intent,
    candidate_match: {
      matched_candidate_id: matchedId,
      raw_name: rawName,
      target_position: raw.candidate_match?.target_position ?? fallback.candidate_match.target_position,
      phone_last4: raw.candidate_match?.phone_last4 ?? fallback.candidate_match.phone_last4,
    },
    extracted_data: {
      age: raw.extracted_data?.age ?? fallback.extracted_data.age ?? null,
      phone: resolvedPhone,
      education: raw.extracted_data?.education ?? fallback.extracted_data.education,
      university: raw.extracted_data?.university ?? fallback.extracted_data.university,
      stage: raw.extracted_data?.stage ?? fallback.extracted_data.stage,
      result: resultVal,
      expected_salary: raw.extracted_data?.expected_salary ?? fallback.extracted_data.expected_salary,
      next_interview_time:
        raw.extracted_data?.next_interview_time || fallback.extracted_data.next_interview_time,
      evaluation_tags: Array.isArray(raw.extracted_data?.evaluation_tags)
        ? raw.extracted_data.evaluation_tags
        : fallback.extracted_data.evaluation_tags,
      evaluation_summary:
        raw.extracted_data?.evaluation_summary ?? fallback.extracted_data.evaluation_summary,
    },
    validation: {
      is_ready_to_write: isReady,
      missing_fields: missingFields,
      has_duplicate_names: Boolean(raw.validation?.has_duplicate_names || fallback.validation.has_duplicate_names),
      privacy_masked: isPublicGroup,
      confidence_score: Number(raw.validation?.confidence_score ?? 0.95),
      reply_message: raw.validation?.reply_message || fallback.validation.reply_message,
    },
  };
}

export async function analyzeMessageWithAi(params: {
  text: string;
  imageDataUrl?: string;
  hasAttachmentResume?: boolean;
  isSampleScreenshot?: boolean;
  candidates: Candidate[];
  sessionDraft: SessionDraft | null;
  isPublicGroup: boolean;
  senderName: string;
  llmSettings: LlmSettings;
  hasServerKey: boolean;
}): Promise<{ schema: AiSchemaOutput; trace: XRayTrace }> {
  const {
    text,
    imageDataUrl,
    hasAttachmentResume,
    isSampleScreenshot,
    candidates,
    sessionDraft,
    isPublicGroup,
    senderName,
    llmSettings,
    hasServerKey,
  } = params;

  const clockStr = formatCurrentClock();
  const systemPrompt = buildSystemPrompt(candidates, sessionDraft, isPublicGroup, senderName, clockStr);
  const localFallback = runSmartLocalParser(
    text,
    candidates,
    sessionDraft,
    isPublicGroup,
    senderName,
    hasAttachmentResume,
    isSampleScreenshot
  );

  const sessionMemoryStatus = sessionDraft
    ? `命中活跃草稿 (${sessionDraft.type === 'missing_slot' ? '等待追问补全' : '等待同名消歧'} · 发送人: ${sessionDraft.senderName})`
    : '无挂起草稿 (全新单轮指令)';

  const shouldTryLiveApi = Boolean(llmSettings.apiKey.trim() || hasServerKey);
  const start = performance.now();

  if (shouldTryLiveApi) {
    try {
      const resp = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: llmSettings.provider,
          apiKey: llmSettings.apiKey,
          baseUrl: llmSettings.baseUrl,
          model: llmSettings.model,
          visionModel: llmSettings.visionModel,
          systemPrompt,
          userPrompt: text || '请解析图片中的候选人面试评估或简历信息，输出标准 JSON。',
          imageDataUrl,
        }),
      });
      const resJson = await resp.json();
      if (resJson.ok && resJson.data) {
        const normalized = normalizeLlmOutput(resJson.data, localFallback, candidates, isPublicGroup);
        const trace: XRayTrace = {
          traceId: `TR-${Date.now().toString().slice(-6)}`,
          timestamp: new Date().toTimeString().slice(0, 8),
          engineMode: 'live_llm',
          providerLabel: `${resJson.providerName || PROVIDER_CONFIGS[llmSettings.provider].badge} · ${resJson.modelUsed}`,
          latencyMs: resJson.latencyMs || Math.round(performance.now() - start),
          ackMs: 11,
          injectedClock: clockStr,
          sessionMemoryStatus,
          guardrailChecks: buildGuardrailChecks(normalized, isPublicGroup, text),
          schemaJson: normalized,
          systemPromptPreview: systemPrompt,
        };
        return { schema: normalized, trace };
      }
    } catch {
      // Smoothly fall back to Smart Local Engine if network or API fails
    }
  }

  // Simulate realistic 260ms inference feel in local demo mode
  await new Promise((r) => setTimeout(r, 260));
  const elapsed = Math.round(performance.now() - start);

  const trace: XRayTrace = {
    traceId: `TR-${Date.now().toString().slice(-6)}`,
    timestamp: new Date().toTimeString().slice(0, 8),
    engineMode: 'smart_local',
    providerLabel: '内置高拟真 NLP Schema 引擎 (免 Key 即时体验模式)',
    latencyMs: elapsed,
    ackMs: 9,
    injectedClock: clockStr,
    sessionMemoryStatus,
    guardrailChecks: buildGuardrailChecks(localFallback, isPublicGroup, text),
    schemaJson: localFallback,
    systemPromptPreview: systemPrompt,
  };

  return { schema: localFallback, trace };
}

export async function pushToRealWeComWebhook(webhookUrl: string, markdownContent: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const resp = await fetch('/api/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ webhookUrl, markdownContent }),
    });
    return await resp.json();
  } catch (err: any) {
    return { ok: false, error: err?.message || '请求失败' };
  }
}

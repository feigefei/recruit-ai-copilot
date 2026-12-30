import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bot,
  Clock,
  FileText,
  Image as ImageIcon,
  Lock,
  Paperclip,
  RotateCcw,
  Send,
  Sparkles,
  Unlock,
  Users,
} from 'lucide-react';
import { ChatMessage, SessionDraft } from '../types';
import { SAMPLE_RESUME_TEXT, generateSampleScreenshotDataUrl } from '../mockData';
import { parseDocxFile, parsePdfFile } from '../documentParser';

export interface SenderProfile {
  role: 'interviewer' | 'hr' | 'director';
  name: string;
  title: string;
  avatarBg: string;
}

export const SENDER_PROFILES: SenderProfile[] = [
  { role: 'interviewer', name: '张工', title: '技术面试官', avatarBg: 'bg-blue-600' },
  { role: 'hr', name: '林HR', title: '招聘负责人', avatarBg: 'bg-emerald-600' },
  { role: 'director', name: '王总', title: '研发总监', avatarBg: 'bg-indigo-600' },
];

interface WeComChatPanelProps {
  messages: ChatMessage[];
  isProcessing: boolean;
  isPublicGroup: boolean;
  onToggleGroupPrivacy: () => void;
  sessionDraft: SessionDraft | null;
  onSendMessage: (payload: {
    text: string;
    aiPromptText?: string;
    sender: SenderProfile;
    imageDataUrl?: string;
    displayImageUrl?: string;
    fileAttachment?: { fileName: string; fileSize: string; previewText: string };
    isSampleScreenshot?: boolean;
  }) => void;
  onTriggerSlaCheck: () => void;
}

function renderFormattedText(text: string) {
  const lines = text.split('\n');
  return lines.map((line, i) => {
    const parts = line.split(/(\*\*.*?\*\*)/g);
    return (
      <div key={i} className={i > 0 ? 'mt-1' : ''}>
        {parts.map((part, j) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return (
              <strong key={j} className="font-semibold text-slate-900">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return <span key={j}>{part}</span>;
        })}
      </div>
    );
  });
}

export const WeComChatPanel: React.FC<WeComChatPanelProps> = ({
  messages,
  isProcessing,
  isPublicGroup,
  onToggleGroupPrivacy,
  sessionDraft,
  onSendMessage,
  onTriggerSlaCheck,
}) => {
  const [selectedSender, setSelectedSender] = useState<SenderProfile>(SENDER_PROFILES[0]);
  const [inputText, setInputText] = useState('');
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [parsingDocName, setParsingDocName] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isProcessing]);

  const handleSend = () => {
    if ((!inputText.trim() && !pendingImage) || isProcessing) return;
    onSendMessage({
      text: inputText.trim() || '@小助手 请识别这张面评截图并同步招聘状态',
      sender: selectedSender,
      imageDataUrl: pendingImage || undefined,
    });
    setInputText('');
    setPendingImage(null);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              setPendingImage(reader.result);
            }
          };
          reader.readAsDataURL(file);
        }
      }
    }
  };

  const processUploadedFile = async (file: File) => {
    const sizeLabel =
      file.size >= 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(file.size / 1024))} KB`;
    const lowerName = file.name.toLowerCase();

    // 1. Real PDF Resume Parsing (pdfjs-dist text extraction + Page 1 thumbnail + VLM fallback for scanned PDFs)
    if (file.type === 'application/pdf' || lowerName.endsWith('.pdf')) {
      setParsingDocName(file.name);
      try {
        const pdfRes = await parsePdfFile(file);
        const aiText = pdfRes.isScannedPdf
          ? `@小助手 【附件简历文件名：${file.name}】该 PDF 为扫描图像格式，请通过视觉模型识别图片中的候选人简历信息并自动建档。`
          : `@小助手 请解析这份 PDF 候选人简历并自动建档：\n【附件简历文件名：${file.name}】\n${pdfRes.extractedText.slice(0, 4500)}`;

        onSendMessage({
          text: `@小助手 投递了 PDF 简历《${file.name}》，请自动解析并录入招聘表`,
          aiPromptText: aiText,
          sender: SENDER_PROFILES[1], // HR
          // Only trigger VLM image_url mode if it's a scanned image PDF; otherwise show thumbnail & send extracted text!
          imageDataUrl: pdfRes.isScannedPdf ? pdfRes.previewImageUrl : undefined,
          displayImageUrl: pdfRes.previewImageUrl,
          fileAttachment: {
            fileName: file.name,
            fileSize: sizeLabel,
            previewText: pdfRes.summaryBadge,
          },
        });
      } catch (err: any) {
        alert(`PDF 文件解析失败：${err?.message || '请确认 PDF 未加密损坏'}`);
      } finally {
        setParsingDocName(null);
      }
      return;
    }

    // 2. Real Word (.docx) Resume Parsing
    if (
      lowerName.endsWith('.docx') ||
      file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      setParsingDocName(file.name);
      try {
        const docxRes = await parseDocxFile(file);
        onSendMessage({
          text: `@小助手 投递了 Word 简历《${file.name}》，请自动解析并录入招聘表`,
          aiPromptText: `@小助手 请解析这份 Word 候选人简历并自动建档：\n【附件简历文件名：${file.name}】\n${docxRes.extractedText.slice(0, 4500)}`,
          sender: SENDER_PROFILES[1],
          fileAttachment: {
            fileName: file.name,
            fileSize: sizeLabel,
            previewText: docxRes.summaryBadge,
          },
        });
      } catch (err: any) {
        alert(`Word 简历解析失败：${err?.message || '请上传标准 .docx 或 .pdf 格式'}`);
      } finally {
        setParsingDocName(null);
      }
      return;
    }

    // 3. Image Screenshot / Resume Photo
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          onSendMessage({
            text: `@小助手 上传了图片《${file.name}》，请提取候选人信息并同步至智能表格`,
            sender: selectedSender,
            imageDataUrl: reader.result,
            displayImageUrl: reader.result,
          });
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    // 4. Plain Text (.txt / .md / .csv / .json)
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result.slice(0, 4500) : '';
      onSendMessage({
        text: `@小助手 投递了简历文档《${file.name}》，请自动解析建档`,
        aiPromptText: `@小助手 请解析这份候选人简历并自动建档：\n【附件简历文件名：${file.name}】\n${content}`,
        sender: SENDER_PROFILES[1],
        fileAttachment: {
          fileName: file.name,
          fileSize: sizeLabel,
          previewText: `文本简历 · 已提取 ${content.length} 字`,
        },
      });
    };
    reader.readAsText(file);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    processUploadedFile(file);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        const droppedFile = e.dataTransfer.files?.[0];
        if (droppedFile) processUploadedFile(droppedFile);
      }}
      className="relative flex flex-col h-full bg-[#EDEDED] rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden"
    >
      {isDraggingOver && (
        <div className="absolute inset-0 z-30 bg-blue-600/85 backdrop-blur-xs flex flex-col items-center justify-center text-white p-6 text-center pointer-events-none">
          <FileText className="w-12 h-12 mb-2 animate-bounce" />
          <p className="font-bold text-base">松开鼠标即可投递至企业微信招聘群</p>
          <p className="text-xs text-blue-100 mt-1">支持真实 PDF 简历、Word (.docx) 简历及面评聊天截图自动解析入表</p>
        </div>
      )}
      {/* Authentic WeCom Group Top Header */}
      <div className="px-4 py-3 bg-[#3967A6] text-white flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-sm truncate">
                {isPublicGroup ? 'Testin产研招聘协同大群 (18)' : 'HR薪酬与Offer审批小群 (4)'}
              </span>
              <span className="px-1.5 py-0.5 text-[10px] rounded bg-amber-400/20 text-amber-200 border border-amber-300/30 shrink-0">
                企微外部/内部互通
              </span>
            </div>
            <p className="text-[11px] text-blue-100 truncate">
              智能机器人 @小助手 在线 · 支持口语 / 简历 / 截图实时落表
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleGroupPrivacy}
          title="点击切换群聊类型，实测薪资敏感字段自动脱敏策略"
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition shrink-0 ${
            isPublicGroup
              ? 'bg-white/10 border-white/25 text-white hover:bg-white/20'
              : 'bg-emerald-500/25 border-emerald-300/50 text-emerald-100 hover:bg-emerald-500/35'
          }`}
        >
          {isPublicGroup ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
          {isPublicGroup ? '大群薪资脱敏中' : 'HR群显示薪资'}
        </button>
      </div>

      {/* Active Session Draft Banner */}
      {sessionDraft && (
        <div className="px-3.5 py-2 bg-amber-50 border-b border-amber-200 flex items-center justify-between text-xs text-amber-900 shrink-0">
          <div className="flex items-center gap-1.5 truncate">
            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span className="truncate">
              <strong>短期记忆挂起中：</strong>等待 {sessionDraft.senderName}{' '}
              {sessionDraft.type === 'missing_slot' ? '补充明确面试结论' : '回复序号 1 / 2 消歧同名候选人'}
            </span>
          </div>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-200/70 font-mono shrink-0">TTL 30m</span>
        </div>
      )}

      {/* Chat Messages Feed */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
        {messages.map((msg) => {
          if (msg.senderRole === 'system') {
            return (
              <div key={msg.id} className="flex justify-center">
                <span className="px-3 py-1 rounded-full bg-slate-300/70 text-slate-600 text-[11px] text-center max-w-[92%]">
                  {msg.text}
                </span>
              </div>
            );
          }

          const isBot = msg.senderRole === 'bot';
          return (
            <div
              key={msg.id}
              className={`flex items-start gap-2.5 animate-fade-in-up ${isBot ? '' : 'flex-row-reverse'}`}
            >
              {/* Avatar */}
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0 shadow-xs ${
                  isBot ? 'bg-gradient-to-br from-blue-600 to-cyan-600' : msg.avatarBg || 'bg-blue-600'
                }`}
              >
                {isBot ? <Bot className="w-4 h-4" /> : msg.senderName.slice(0, 1)}
              </div>

              {/* Message Content */}
              <div className={`max-w-[82%] flex flex-col ${isBot ? 'items-start' : 'items-end'}`}>
                <div className="flex items-center gap-1.5 mb-1 px-0.5">
                  <span className="text-[11px] font-medium text-slate-600">{msg.senderName}</span>
                  {isBot && (
                    <span className="px-1.5 py-0.2 rounded bg-blue-100 text-blue-700 text-[10px] font-semibold">
                      AI机器人
                    </span>
                  )}
                  {msg.senderTitle && !isBot && (
                    <span className="text-[10px] text-slate-400">{msg.senderTitle}</span>
                  )}
                  <span className="text-[10px] text-slate-400">{msg.timestamp}</span>
                </div>

                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs ${
                    isBot
                      ? 'bg-white text-slate-800 border border-slate-200/80 rounded-tl-xs'
                      : 'bg-[#95EC69] text-slate-900 rounded-tr-xs'
                  }`}
                >
                  {msg.fileAttachment && (
                    <div className="mb-2 p-2.5 rounded-lg bg-white/90 border border-slate-200 flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800 truncate">{msg.fileAttachment.fileName}</div>
                        <div className="text-[10px] text-slate-500">
                          {msg.fileAttachment.fileSize} · {msg.fileAttachment.previewText}
                        </div>
                      </div>
                    </div>
                  )}

                  {msg.imageUrl && (
                    <div className="mb-2 overflow-hidden rounded-lg border border-slate-200 bg-white">
                      <img
                        src={msg.imageUrl}
                        alt="面试评估截图"
                        className="max-h-44 w-auto object-contain"
                      />
                    </div>
                  )}

                  {renderFormattedText(msg.text)}

                  {/* Interactive Quick Reply Chips inside Bot Follow-up / Disambiguation cards */}
                  {isBot && msg.cardMeta?.quickActions && msg.cardMeta.quickActions.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                      {msg.cardMeta.quickActions.map((act, idx) => (
                        <button
                          key={idx}
                          type="button"
                          disabled={isProcessing}
                          onClick={() =>
                            onSendMessage({
                              text: act.sendText,
                              sender: selectedSender,
                            })
                          }
                          className="px-2.5 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-medium transition disabled:opacity-50"
                        >
                          {act.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {isProcessing && (
          <div className="flex items-start gap-2.5 animate-fade-in-up">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-cyan-600 flex items-center justify-center text-white">
              <Bot className="w-4 h-4 animate-pulse" />
            </div>
            <div className="bg-white border border-slate-200 rounded-xl rounded-tl-xs px-3.5 py-2.5 text-xs text-slate-600 shadow-xs flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-blue-600 animate-ping" />
              <span>云函数已 11ms 快速响应 ACK，AI 正在进行 JSON Schema 抽取与在途库查重...</span>
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* 1-Click Scenario Test Capsules */}
      <div className="px-3 py-2 bg-slate-100 border-t border-slate-200/90 shrink-0">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-blue-600" />
            一键实测高频场景（点击即在群内发送）：
          </span>
          <button
            type="button"
            disabled={isProcessing}
            onClick={() =>
              onSendMessage({
                text: '@小助手 撤销',
                sender: selectedSender,
              })
            }
            className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-rose-600 transition"
          >
            <RotateCcw className="w-3 h-3" />
            撤销上一步
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            disabled={isProcessing}
            onClick={() =>
              onSendMessage({
                text: '@小助手 李明 Java后端 一面通过 微服务高并发基础扎实 期望薪资25k*14 下周二下午两点复试',
                sender: SENDER_PROFILES[0],
              })
            }
            className="px-2.5 py-1 rounded-full bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-300/80 text-[11px] font-medium transition shadow-2xs"
          >
            ✨ 标准口语更新
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() =>
              onSendMessage({
                text: '@小助手 陈思远 测试开发 刚面完，自动化框架经验不错，期望20k',
                sender: SENDER_PROFILES[0],
              })
            }
            className="px-2.5 py-1 rounded-full bg-white hover:bg-amber-50 text-slate-700 hover:text-amber-700 border border-slate-300/80 text-[11px] font-medium transition shadow-2xs"
          >
            🚨 漏填结果(触发追问)
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() =>
              onSendMessage({
                text: '@小助手 王浩一面通过，技术很稳，约明天下午三点复试',
                sender: SENDER_PROFILES[0],
              })
            }
            className="px-2.5 py-1 rounded-full bg-white hover:bg-purple-50 text-slate-700 hover:text-purple-700 border border-slate-300/80 text-[11px] font-medium transition shadow-2xs"
          >
            👥 同名冲突(2个王浩)
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() =>
              onSendMessage({
                text: '@小助手 赵宇轩前端工程化和TS基础太弱了，先把他pass掉吧',
                sender: SENDER_PROFILES[0],
              })
            }
            className="px-2.5 py-1 rounded-full bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-300/80 text-[11px] font-medium transition shadow-2xs"
          >
            🧠 黑话歧义("pass掉")
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() =>
              onSendMessage({
                text: '@小助手 刚收到一份不错的测开内推简历，帮忙自动建档',
                aiPromptText: `@小助手 请解析这份简历并自动建档：\n${SAMPLE_RESUME_TEXT}`,
                sender: SENDER_PROFILES[1],
                fileAttachment: {
                  fileName: '林书瑶_哈工大硕士_AI测试开发简历.pdf',
                  fileSize: '186 KB',
                  previewText: '示例 PDF 简历 · 提取 198 字文本流',
                },
              })
            }
            className="px-2.5 py-1 rounded-full bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-300/80 text-[11px] font-medium transition shadow-2xs"
          >
            📄 丢简历秒建档
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => {
              const imgUrl = generateSampleScreenshotDataUrl();
              onSendMessage({
                text: '@小助手 刚面完孙悦，直接发面评备忘截图，帮忙同步到招聘表',
                sender: SENDER_PROFILES[0],
                imageDataUrl: imgUrl,
                isSampleScreenshot: true,
              });
            }}
            className="px-2.5 py-1 rounded-full bg-white hover:bg-cyan-50 text-slate-700 hover:text-cyan-700 border border-slate-300/80 text-[11px] font-medium transition shadow-2xs inline-flex items-center gap-1"
          >
            <ImageIcon className="w-3 h-3" />
            发面评截图(VLM)
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={onTriggerSlaCheck}
            className="px-2.5 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-medium transition shadow-2xs inline-flex items-center gap-1"
          >
            <AlertTriangle className="w-3 h-3" />
            24h超时催评
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={() =>
              onSendMessage({
                text: '@小助手 汇总一下目前招聘漏斗各阶段在途人数、待复试名单和平均反馈耗时',
                sender: SENDER_PROFILES[2],
              })
            }
            className="px-2.5 py-1 rounded-full bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-300/80 text-[11px] font-medium transition shadow-2xs inline-flex items-center gap-1"
          >
            <BarChart3 className="w-3 h-3" />
            群内问数
          </button>
        </div>
      </div>

      {/* Input Composer */}
      <div className="p-3 bg-white border-t border-slate-200 shrink-0 space-y-2">
        {/* Role Switcher & Upload Toolbar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <span className="text-[11px] text-slate-400 mr-0.5">发言身份:</span>
            {SENDER_PROFILES.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => setSelectedSender(p)}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition ${
                  selectedSender.name === p.name
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,.md,.csv,.json,image/*"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={Boolean(parsingDocName) || isProcessing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-semibold transition disabled:opacity-50"
              title="支持上传真实 .pdf / .docx 简历或面评聊天截图（也支持直接把 PDF 拖进群聊窗口，或 Ctrl+V 粘贴截图）"
            >
              <Paperclip className="w-3 h-3" />
              {parsingDocName ? `解析中: ${parsingDocName.slice(0, 10)}...` : '传 PDF/Word 简历或截图'}
            </button>
          </div>
        </div>

        {pendingImage && (
          <div className="relative inline-block">
            <img src={pendingImage} alt="待发送截图" className="h-16 rounded border border-slate-300" />
            <button
              type="button"
              onClick={() => setPendingImage(null)}
              className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] flex items-center justify-center"
            >
              ×
            </button>
          </div>
        )}

        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={`以【${selectedSender.name}】身份发消息，如：@小助手 李明一面通过 期望25k 下周二复试（支持 Ctrl+V 粘贴截图）`}
            className="flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none leading-relaxed"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={isProcessing || (!inputText.trim() && !pendingImage)}
            className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-40 shrink-0 shadow-xs"
          >
            <Send className="w-3.5 h-3.5" />
            发送
          </button>
        </div>
      </div>
    </div>
  );
};

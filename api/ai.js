// Vercel Serverless Function & Shared AI Gateway Handler
// Supports: 阿里云百炼 (DashScope), 硅基流动 (SiliconFlow), DeepSeek 官方, Custom OpenAI-compatible endpoints

const PROVIDER_PRESETS = {
  bailian: {
    name: '阿里云百炼 (DashScope)',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
    visionModel: 'qwen-vl-plus',
  },
  siliconflow: {
    name: '硅基流动 (SiliconFlow)',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'deepseek-ai/DeepSeek-V3',
    visionModel: 'Qwen/Qwen2.5-VL-72B-Instruct',
  },
  deepseek: {
    name: 'DeepSeek 官方',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    visionModel: '',
  },
  custom: {
    name: '自定义 OpenAI 兼容接口',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    visionModel: 'gpt-4o-mini',
  },
};

function detectServerEnv() {
  const apiKey =
    process.env.LLM_API_KEY ||
    process.env.DASHSCOPE_API_KEY ||
    process.env.SILICONFLOW_API_KEY ||
    process.env.DEEPSEEK_API_KEY ||
    '';

  let provider = process.env.LLM_PROVIDER || '';
  if (!provider) {
    if (process.env.DASHSCOPE_API_KEY) provider = 'bailian';
    else if (process.env.SILICONFLOW_API_KEY) provider = 'siliconflow';
    else if (process.env.DEEPSEEK_API_KEY) provider = 'deepseek';
    else provider = 'bailian';
  }

  const preset = PROVIDER_PRESETS[provider] || PROVIDER_PRESETS.bailian;
  return {
    apiKey,
    provider,
    baseUrl: process.env.LLM_BASE_URL || preset.baseUrl,
    model: process.env.LLM_MODEL || preset.model,
    visionModel: process.env.LLM_VISION_MODEL || preset.visionModel,
    hasServerWebhook: Boolean(process.env.WECOM_WEBHOOK_URL),
  };
}

function extractJsonObject(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Empty model response');
  }
  const trimmed = rawText.trim();
  // Strip markdown code fences if present
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Failed to parse JSON from LLM output');
  }
}

export async function handleAiRequest(method, body) {
  const serverEnv = detectServerEnv();

  if (method === 'GET') {
    return {
      status: 200,
      json: {
        ok: true,
        hasServerKey: Boolean(serverEnv.apiKey),
        serverProvider: serverEnv.provider,
        serverModel: serverEnv.model,
        serverVisionModel: serverEnv.visionModel,
        hasServerWebhook: serverEnv.hasServerWebhook,
        presets: PROVIDER_PRESETS,
      },
    };
  }

  if (method !== 'POST') {
    return { status: 405, json: { ok: false, error: 'Method Not Allowed' } };
  }

  const {
    provider: reqProvider,
    apiKey: reqApiKey,
    baseUrl: reqBaseUrl,
    model: reqModel,
    visionModel: reqVisionModel,
    systemPrompt,
    userPrompt,
    imageDataUrl,
    testOnly,
  } = body || {};

  const useClientKey = Boolean(reqApiKey && reqApiKey.trim());
  const providerKey = useClientKey ? (reqProvider || 'bailian') : serverEnv.provider;
  const preset = PROVIDER_PRESETS[providerKey] || PROVIDER_PRESETS.bailian;

  const finalApiKey = useClientKey ? reqApiKey.trim() : serverEnv.apiKey;
  const finalBaseUrl = (useClientKey ? (reqBaseUrl || preset.baseUrl) : serverEnv.baseUrl).replace(/\/+$/, '');
  const finalTextModel = useClientKey ? (reqModel || preset.model) : serverEnv.model;
  const finalVisionModel = useClientKey
    ? (reqVisionModel !== undefined ? reqVisionModel : preset.visionModel)
    : serverEnv.visionModel;

  if (!finalApiKey) {
    return {
      status: 200,
      json: {
        ok: false,
        noApiKey: true,
        error: '未配置大模型 API Key，已自动切换至本地高拟真智能引擎',
      },
    };
  }

  if (testOnly) {
    const start = Date.now();
    try {
      const resp = await fetch(`${finalBaseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${finalApiKey}`,
        },
        body: JSON.stringify({
          model: finalTextModel,
          messages: [{ role: 'user', content: '请仅回复 JSON: {"status":"ok"}' }],
          max_tokens: 30,
          temperature: 0,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        return {
          status: 200,
          json: {
            ok: false,
            error: data?.error?.message || `HTTP ${resp.status}: 接口连通失败`,
          },
        };
      }
      return {
        status: 200,
        json: {
          ok: true,
          latencyMs: Date.now() - start,
          modelUsed: finalTextModel,
          providerName: preset.name,
        },
      };
    } catch (err) {
      return {
        status: 200,
        json: { ok: false, error: err?.message || '网络请求异常' },
      };
    }
  }

  const hasImage = Boolean(imageDataUrl && typeof imageDataUrl === 'string' && imageDataUrl.startsWith('data:image/'));
  if (hasImage && !finalVisionModel) {
    return {
      status: 200,
      json: {
        ok: false,
        visionUnsupported: true,
        error: '当前所选平台模型不支持直接视觉识图（建议使用阿里云百炼 qwen-vl-plus 或硅基流动 Qwen2.5-VL），已启用内置多模态 OCR 兜底解析',
      },
    };
  }

  const chosenModel = hasImage ? finalVisionModel : finalTextModel;
  const messages = hasImage
    ? [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: [
            { type: 'image_url', image_url: { url: imageDataUrl } },
            { type: 'text', text: userPrompt },
          ],
        },
      ]
    : [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ];

  const payload = {
    model: chosenModel,
    messages,
    temperature: 0.1,
    max_tokens: 1500,
  };

  // Use json_object mode for text models to guarantee valid JSON output
  if (!hasImage) {
    payload.response_format = { type: 'json_object' };
  }

  const startTime = Date.now();
  try {
    let resp = await fetch(`${finalBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${finalApiKey}`,
      },
      body: JSON.stringify(payload),
    });

    // Some OpenAI-compatible models don't support response_format: json_object; retry once without it
    if (!resp.ok && !hasImage && resp.status === 400) {
      delete payload.response_format;
      resp = await fetch(`${finalBaseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${finalApiKey}`,
        },
        body: JSON.stringify(payload),
      });
    }

    const respJson = await resp.json();
    const latencyMs = Date.now() - startTime;

    if (!resp.ok) {
      return {
        status: 200,
        json: {
          ok: false,
          latencyMs,
          error: respJson?.error?.message || `大模型调用失败 (HTTP ${resp.status})`,
        },
      };
    }

    const rawText = respJson?.choices?.[0]?.message?.content || '';
    const parsedData = extractJsonObject(rawText);

    return {
      status: 200,
      json: {
        ok: true,
        data: parsedData,
        rawText,
        modelUsed: chosenModel,
        providerName: preset.name,
        latencyMs,
        usage: respJson?.usage || null,
      },
    };
  } catch (err) {
    return {
      status: 200,
      json: {
        ok: false,
        latencyMs: Date.now() - startTime,
        error: err?.message || '请求或解析大模型响应失败',
      },
    };
  }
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
  const result = await handleAiRequest(req.method, body);
  res.status(result.status).json(result.json);
}

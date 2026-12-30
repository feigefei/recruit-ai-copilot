// Optional Real WeCom (企业微信群自定义机器人) Webhook Forwarder
// Allows interviewers/users to paste a real WeCom group robot webhook URL and receive live Markdown cards on their phone/desktop WeCom!

const ALLOWED_PREFIX = 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send';

export async function handleWebhookRequest(method, body) {
  if (method !== 'POST') {
    return { status: 405, json: { ok: false, error: 'Method Not Allowed' } };
  }

  const targetUrl = (body?.webhookUrl || process.env.WECOM_WEBHOOK_URL || '').trim();
  const markdownContent = body?.markdownContent || '';

  if (!targetUrl) {
    return { status: 200, json: { ok: false, error: '未提供企业微信 Webhook URL' } };
  }

  if (!targetUrl.startsWith(ALLOWED_PREFIX)) {
    return {
      status: 200,
      json: {
        ok: false,
        error: '安全校验拦截：仅允许企业微信官方群机器人域名 (qyapi.weixin.qq.com)',
      },
    };
  }

  try {
    const resp = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        msgtype: 'markdown',
        markdown: {
          content: markdownContent,
        },
      }),
    });
    const data = await resp.json();
    if (data.errcode !== 0) {
      return {
        status: 200,
        json: { ok: false, error: `企微接口返回错误: ${data.errmsg || data.errcode}` },
      };
    }
    return { status: 200, json: { ok: true, data } };
  } catch (err) {
    return {
      status: 200,
      json: { ok: false, error: err?.message || '推送企业微信 Webhook 失败' },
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
  const result = await handleWebhookRequest(req.method, body);
  res.status(result.status).json(result.json);
}

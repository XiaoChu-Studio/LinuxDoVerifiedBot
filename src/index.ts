import { Hono } from 'hono';

type Bindings = {
  TELEGRAM_BOT_TOKEN: string;
  LINUX_DO_CLIENT_ID: string;
  LINUX_DO_CLIENT_SECRET: string;
  WORKER_URL: string;
  LINUX_DO_AUTH_URL: string;
  LINUX_DO_TOKEN_URL: string;
  LINUX_DO_USER_URL: string;
};

const app = new Hono<{ Bindings: Bindings }>();

// 辅助函数：调用 Telegram API
async function telegramRequest(method: string, token: string, payload: any) {
  const url = `https://api.telegram.org/bot${token}/${method}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return await response.json();
}

// 1. Telegram Webhook 处理
app.post('/webhook', async (c) => {
  const update = await c.req.json();
  const env = c.env;

  // 处理入群申请 (Chat Join Request)
  if (update.chat_join_request) {
    const request = update.chat_join_request;
    const userId = request.from.id;
    const chatId = request.chat.id;
    const userName = request.from.first_name;

    // 构建验证链接
    // state 包含 chatId 和 userId，用于回调时恢复上下文
    const state = btoa(JSON.stringify({ userId, chatId }));
    const verifyUrl = `${env.WORKER_URL}/auth?state=${state}`;

    // 尝试发送私聊消息给用户
    // 注意：如果用户从未与机器人互动，这可能会失败。
    // 建议群组置顶消息引导用户先启动机器人。
    await telegramRequest('sendMessage', env.TELEGRAM_BOT_TOKEN, {
      chat_id: userId,
      text: `你好 ${userName}，请点击下方链接验证你的 Linux DO 身份以加入群组：\n\n[点击验证](${verifyUrl})`,
      parse_mode: 'Markdown',
      disable_web_page_preview: true
    });
  }
  
  // 处理 /start 命令 (如果用户主动私聊机器人)
  if (update.message && update.message.text && update.message.text.startsWith('/start')) {
     // 可以在这里引导用户，或者只是回复一个欢迎信息
     const chatId = update.message.chat.id;
     await telegramRequest('sendMessage', env.TELEGRAM_BOT_TOKEN, {
        chat_id: chatId,
        text: "你好！我是 Linux DO 验证机器人。如果你申请加入群组，请等待验证链接或查看群组说明。"
     });
  }

  return c.text('OK');
});

// 2. 发起 OAuth2 认证
app.get('/auth', (c) => {
  const env = c.env;
  const state = c.req.query('state');

  if (!state) {
    return c.text('缺少 state 参数', 400);
  }

  const params = new URLSearchParams({
    client_id: env.LINUX_DO_CLIENT_ID,
    redirect_uri: `${env.WORKER_URL}/callback`,
    response_type: 'code',
    scope: 'user', // 根据文档，scope 为 user
    state: state,
  });

  return c.redirect(`${env.LINUX_DO_AUTH_URL}?${params.toString()}`);
});

// 3. OAuth2 回调处理
app.get('/callback', async (c) => {
  const env = c.env;
  const code = c.req.query('code');
  const state = c.req.query('state');

  if (!code || !state) {
    return c.text('缺少参数', 400);
  }

  try {
    // 解析 state
    const { userId, chatId } = JSON.parse(atob(state));

    // 换取 Access Token
    const tokenResponse = await fetch(env.LINUX_DO_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json',
      },
      body: new URLSearchParams({
        client_id: env.LINUX_DO_CLIENT_ID,
        client_secret: env.LINUX_DO_CLIENT_SECRET,
        code: code,
        redirect_uri: `${env.WORKER_URL}/callback`,
        grant_type: 'authorization_code',
      }),
    });

    const tokenData: any = await tokenResponse.json();

    if (!tokenData.access_token) {
      return c.text(`验证失败：无法获取令牌 - ${JSON.stringify(tokenData)}`, 400);
    }

    // 获取用户信息 (可选，如果需要检查注册时间或信任等级)
    const userResponse = await fetch(env.LINUX_DO_USER_URL, {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
      },
    });
    const userData = await userResponse.json();

    // 可以在这里添加额外的验证逻辑，例如：
    // if (userData.trust_level < 1) return c.text("需要信任等级 1 以上");

    // 验证通过，批准入群
    const approveResult: any = await telegramRequest('approveChatJoinRequest', env.TELEGRAM_BOT_TOKEN, {
      chat_id: chatId,
      user_id: userId,
    });

    if (approveResult.ok) {
        // 通知用户
        await telegramRequest('sendMessage', env.TELEGRAM_BOT_TOKEN, {
            chat_id: userId,
            text: "验证成功！你已获准加入群组。"
        });
        return c.html('<h1>验证成功！</h1><p>你现在可以关闭此页面并在 Telegram 中查看群组。</p>');
    } else {
        return c.text(`批准入群失败: ${approveResult.description}`);
    }

  } catch (error: any) {
    return c.text(`发生错误: ${error.message}`, 500);
  }
});

export default app;

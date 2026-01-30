# Linux DO Telegram 验证机器人

这是一个基于 Cloudflare Workers 的 Telegram 机器人，用于验证入群申请者的 Linux DO 身份。

## 功能

1.  拦截 Telegram 群组的入群申请 (`chat_join_request`)。
2.  发送包含 OAuth2 验证链接的私聊消息给申请者。
3.  用户通过 Linux DO 登录授权。
4.  验证成功后，自动批准用户加入群组。

## 部署步骤

### 1. 准备工作

*   **Telegram Bot**: 在 [@BotFather](https://t.me/BotFather) 创建机器人，获取 Token。
*   **Linux DO Connect**: 在 [Linux DO Connect](https://connect.linux.do/) 申请应用，获取 Client ID 和 Client Secret。
    *   **回调地址 (Redirect URI)**: 稍后填写，格式为 `https://<你的Worker域名>/callback`。

### 2. 安装依赖

```bash
npm install
```

### 3. 配置密钥

#### 方法 A：使用 Cloudflare Dashboard (推荐，无需命令行)

如果你不想使用命令行，可以在部署后直接在网页上配置：

1.  登录 [Cloudflare Dashboard](https://dash.cloudflare.com/)。
2.  进入 **Workers & Pages** -> 选择你的项目 (`linuxdo-telegram-bot`)。
3.  点击 **Settings (设置)** -> **Variables and Secrets (变量和机密)**。
4.  点击 **Add (添加)**，依次添加以下变量：

    | 变量名 | 类型 | 说明 |
    | :--- | :--- | :--- |
    | `TELEGRAM_BOT_TOKEN` | Secret (加密) | 你的 Telegram Bot Token |
    | `LINUX_DO_CLIENT_ID` | Secret (加密) | Linux DO Client ID |
    | `LINUX_DO_CLIENT_SECRET` | Secret (加密) | Linux DO Client Secret |
    | `WORKER_URL` | Text (文本) | 你的 Worker 完整域名 (如 https://xxx.workers.dev) |

#### 方法 B：使用 Wrangler CLI (命令行)

```bash
# Telegram 机器人 Token
npx wrangler secret put TELEGRAM_BOT_TOKEN

# Linux DO Client ID
npx wrangler secret put LINUX_DO_CLIENT_ID

# Linux DO Client Secret
npx wrangler secret put LINUX_DO_CLIENT_SECRET

# Worker 的完整 URL (例如 https://linuxdo-bot.yourname.workers.dev)
# 注意：你需要先部署一次才能知道具体域名，或者在 dashboard 查看
npx wrangler secret put WORKER_URL
```

### 4. 部署

```bash
npm run deploy
```

部署完成后，你会获得 Worker 的 URL (例如 `https://linuxdo-telegram-bot.xxxx.workers.dev`)。

### 5. 完成配置

1.  **设置 Linux DO 回调地址**:
    回到 Linux DO Connect 设置页面，将回调地址设置为：
    `https://你的Worker域名/callback`

2.  **设置 Telegram Webhook**:
    使用浏览器或 curl 设置 Webhook，将 update 推送到你的 Worker：
    ```
    https://api.telegram.org/bot<YOUR_BOT_TOKEN>/setWebhook?url=https://你的Worker域名/webhook&allowed_updates=["chat_join_request","message"]
    ```

3.  **群组设置**:
    *   将机器人拉入群组并设为**管理员**。
    *   确保机器人拥有 **"Invite users via link" (邀请用户)** 的权限（用于批准入群）。
    *   **重要**: 开启群组的 **"Approve new members" (批准新成员)** 选项。
        *   进入群组管理 -> Group Type -> Manage Invite Links -> Create a New Link -> Request Admin Approval (开启)。
        *   或者直接在 Group Type 中开启 "Approve new members"。

## 注意事项

*   如果用户从未与机器人私聊过，机器人可能无法主动发送验证链接。建议在群组简介中引导用户先点击机器人并点击 "Start"。
*   本项目使用 Cloudflare Workers 免费版即可运行。

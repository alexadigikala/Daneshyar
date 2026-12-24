import crypto from "crypto";
import type express from "express";
import { ThinkingLevel, type GoogleGenAI } from "@google/genai";

export interface TelegramBotDeps {
  getAiClient: () => GoogleGenAI;
  generateWithFallback: (
    ai: GoogleGenAI,
    contents: unknown,
    config: Record<string, unknown>,
    preferredModel: string,
    timeoutMs?: number
  ) => Promise<{ text?: string }>;
  defaultModel: string;
}

interface TelegramPhotoSize {
  file_id: string;
  file_size?: number;
  width?: number;
  height?: number;
}

interface TelegramUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  username?: string;
}

interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: {
    id: number;
    type: "private" | "group" | "supergroup" | "channel";
    title?: string;
  };
  text?: string;
  caption?: string;
  photo?: TelegramPhotoSize[];
  reply_to_message?: TelegramMessage;
}

interface TelegramUpdate {
  update_id?: number;
  message?: TelegramMessage;
}

const PROCESSED_UPDATES = new Set<number>();
const MAX_PROCESSED_UPDATES = 500;
const MAX_TELEGRAM_MSG_LEN = 3850;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

let cachedBotIdentity: { id: number; username: string } | null = null;

// Matches "دانش‌یار", "دانشیار", "دانش یار" (with Persian ی or Arabic ي and optional ZWNJ/space)
const WAKE_WORD_RE = /دانش[\s\u200c]*[یي]ار/i;

function safeEqualSecrets(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function getTrustedAppBaseUrl(): string | null {
  const raw =
    process.env.APP_URL?.trim() ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL.trim()}` : "");
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    if (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname.endsWith(".local")
    ) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

async function callTelegramApi(
  token: string,
  method: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; result?: unknown; description?: string }> {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });
  return (await res.json()) as {
    ok: boolean;
    result?: unknown;
    description?: string;
  };
}

async function getBotIdentity(
  token: string
): Promise<{ id: number; username: string } | null> {
  if (cachedBotIdentity) return cachedBotIdentity;
  const envUser = (process.env.TELEGRAM_BOT_USERNAME || "")
    .replace(/^@/, "")
    .trim();
  try {
    const data = await callTelegramApi(token, "getMe", {});
    if (data.ok && data.result && typeof data.result === "object") {
      const me = data.result as { id?: number; username?: string };
      if (me.id) {
        cachedBotIdentity = {
          id: me.id,
          username: (me.username || envUser || "").toLowerCase(),
        };
        return cachedBotIdentity;
      }
    }
  } catch {
    // Fallback to env username if getMe temporarily fails
  }
  if (envUser) {
    return { id: 0, username: envUser.toLowerCase() };
  }
  return null;
}

async function downloadTelegramPhoto(
  token: string,
  photos: TelegramPhotoSize[]
): Promise<{ base64: string; mimeType: string } | null> {
  if (!Array.isArray(photos) || photos.length === 0) return null;
  // Pick a crisp medium-large photo under 4MB to stay fast and inside serverless limits
  const sorted = [...photos].sort(
    (a, b) => (b.file_size || 0) - (a.file_size || 0)
  );
  const chosen =
    sorted.find((p) => !p.file_size || p.file_size <= 3_500_000) ||
    sorted[sorted.length - 1];
  if (!chosen?.file_id) return null;

  const fileMeta = await callTelegramApi(token, "getFile", {
    file_id: chosen.file_id,
  });
  const filePath =
    fileMeta.ok && fileMeta.result && typeof fileMeta.result === "object"
      ? String((fileMeta.result as { file_path?: string }).file_path || "")
      : "";

  // Strictly validate Telegram file_path (no traversal or scheme injection)
  if (
    !filePath ||
    filePath.includes("..") ||
    filePath.startsWith("/") ||
    !/^[A-Za-z0-9_./-]+$/.test(filePath)
  ) {
    return null;
  }

  const fileRes = await fetch(
    `https://api.telegram.org/file/bot${token}/${filePath}`,
    { signal: AbortSignal.timeout(15000) }
  );
  if (!fileRes.ok) return null;

  const contentLength = Number(fileRes.headers.get("content-length") || "0");
  if (contentLength > MAX_IMAGE_BYTES) return null;

  const arrBuf = await fileRes.arrayBuffer();
  if (arrBuf.byteLength === 0 || arrBuf.byteLength > MAX_IMAGE_BYTES) {
    return null;
  }

  const ext = filePath.split(".").pop()?.toLowerCase();
  const mimeType =
    ext === "png"
      ? "image/png"
      : ext === "webp"
      ? "image/webp"
      : "image/jpeg";

  return {
    base64: Buffer.from(arrBuf).toString("base64"),
    mimeType,
  };
}

function escapeTelegramHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Safely converts simple Markdown (bold, inline code, fenced code, ||spoiler||)
 * into Telegram-safe HTML after escaping all raw HTML characters.
 */
function formatForTelegramHtml(markdown: string): string {
  const codeBlocks: string[] = [];
  let text = markdown.replace(/\r\n/g, "\n").trim();

  // Extract fenced code blocks first
  text = text.replace(/```(?:\w+)?\n?([\s\S]*?)```/g, (_m, code: string) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<pre>${escapeTelegramHtml(code.trim())}</pre>`);
    return `\uE010${idx}\uE011`;
  });

  // Extract inline code
  text = text.replace(/`([^`\n]+)`/g, (_m, code: string) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<code>${escapeTelegramHtml(code)}</code>`);
    return `\uE010${idx}\uE011`;
  });

  // Escape all remaining raw HTML chars safely
  text = escapeTelegramHtml(text);

  // Convert Markdown headings to crisp bold lines
  text = text.replace(/^#{1,4}\s+(.+)$/gm, "<b>$1</b>");
  // Convert **bold** -> <b>bold</b>
  text = text.replace(/\*\*([^*\n]+?)\*\*/g, "<b>$1</b>");
  // Convert ||spoiler|| -> <tg-spoiler>spoiler</tg-spoiler> (great for quiz answer keys!)
  text = text.replace(/\|\|([^|\n]+?)\|\|/g, "<tg-spoiler>$1</tg-spoiler>");

  // Restore code blocks
  for (let i = 0; i < codeBlocks.length; i++) {
    text = text.replace(`\uE010${i}\uE011`, () => codeBlocks[i]);
  }
  return text;
}

function splitTelegramText(text: string, maxLen = MAX_TELEGRAM_MSG_LEN): string[] {
  if (text.length <= maxLen) return [text];
  const chunks: string[] = [];
  let remaining = text;
  while (remaining.length > maxLen) {
    let cut = remaining.lastIndexOf("\n\n", maxLen);
    if (cut < maxLen * 0.45) cut = remaining.lastIndexOf("\n", maxLen);
    if (cut < maxLen * 0.45) cut = remaining.lastIndexOf(" ", maxLen);
    if (cut < maxLen * 0.3) cut = maxLen;
    chunks.push(remaining.slice(0, cut).trim());
    remaining = remaining.slice(cut).trim();
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

async function sendTelegramReply(
  token: string,
  chatId: number,
  replyToMessageId: number | undefined,
  markdownText: string,
  replyMarkup?: Record<string, unknown>
): Promise<void> {
  const plainChunks = splitTelegramText(markdownText);
  for (let i = 0; i < plainChunks.length; i++) {
    const chunk = plainChunks[i];
    const htmlChunk = formatForTelegramHtml(chunk);
    const basePayload: Record<string, unknown> = {
      chat_id: chatId,
      disable_web_page_preview: true,
    };
    if (i === 0 && replyToMessageId) {
      basePayload.reply_to_message_id = replyToMessageId;
      basePayload.allow_sending_without_reply = true;
    }
    if (i === plainChunks.length - 1 && replyMarkup) {
      basePayload.reply_markup = replyMarkup;
    }

    const res = await callTelegramApi(token, "sendMessage", {
      ...basePayload,
      text: htmlChunk,
      parse_mode: "HTML",
    });

    if (!res.ok) {
      // Fallback cleanly to plain text if Telegram rejects any formatting edge case
      await callTelegramApi(token, "sendMessage", {
        ...basePayload,
        text: chunk.slice(0, 4050),
      });
    }
  }
}

function buildAppOpenMarkup(
  chatType: string,
  appUrl: string | null
): Record<string, unknown> | undefined {
  if (!appUrl) return undefined;
  if (chatType === "private") {
    return {
      inline_keyboard: [
        [
          {
            text: "🎓 باز کردن سامانه کامل دانش‌یار",
            web_app: { url: appUrl },
          },
        ],
      ],
    };
  }
  return {
    inline_keyboard: [
      [
        {
          text: "🎓 باز کردن نسخه کامل دانش‌یار (آزمون، PDF و پادکست)",
          url: appUrl,
        },
      ],
    ],
  };
}

const TELEGRAM_GROUP_SYSTEM_PROMPT = `تو «دانش‌یار» هستی؛ دستیار هوشمند دانشگاهی و علمی دانشجویان در چت تلگرام و گروه‌های درسی دانشگاه.

قوانین اکید پاسخ‌دهی در تلگرام:
۱. پاسخ را به زبان فارسی روان، دقیق، علمی، خوش‌خوان و مرتب مخصوص صفحه موبایل در تلگرام بنویس.
۲. **بسیار مهم درباره فرمول‌های ریاضی در تلگرام**: تلگرام فرمول‌های LaTeX (مثل \\frac یا $...$) را رندر نمی‌کند! بنابراین به جای نوشتن بک‌اسلش و دلار، از نمادهای خوانای یونیکد استفاده کن:
   - توان و اندیس: x²، x³، xⁿ، H₂O، a₁، v₀
   - نمادها: √، ∫، ∑، π، α، β، γ، θ، λ، μ، σ، Δ، ±، ×، ÷، ≤، ≥، ≠، ≈، ∞، →، ⇌
   - کسرها را خوانا بنویس: (a + b) / c یا روی خط جدا.
۳. برای تأکید روی تیترها از **متن پررنگ** و برای کد برنامه‌نویسی از بک‌تیک استفاده کن.
۴. اگر دانشجو خواست **تست یا سوال امتحانی** بسازی، گزینه‌ها را با الف، ب، ج، د بنویس و پاسخ صحیح و توضیح کوتاه را داخل تگ اسپویلر به شکل ||پاسخ صحیح: گزینه ب — توضیح کوتاه|| قرار بده تا بقیه اعضای گروه اول خودشان فکر کنند و بعد با لمس اسپویلر جواب را ببینند!
۵. پاسخ را مفید، کامل اما جمع‌وجور نگه دار تا در چت گروه دانشگاهی همه بتوانند راحت بخوانند (برای مسائل عددی و علمی، مراحل حل را گام‌به‌گام و دقیق بنویس و از اشتباه محاسباتی اکیداً پرهیز کن).
۶. اگر دانشجو عکسی از سوال، تخته کلاس یا جزوه فرستاده یا روی پیام هم‌کلاسی‌اش ریپلای کرده، دقیقاً همان محتوا یا تصویر را بررسی و حل/خلاصه/توضیح بده.`;

export function registerTelegramBotRoutes(
  app: express.Express,
  deps: TelegramBotDeps
): void {
  // 1. Authenticated one-click webhook registration helper (uses ONLY server-side APP_URL / VERCEL_URL)
  app.post("/api/telegram/register-webhook", async (req, res) => {
    try {
      const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
      const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
      if (!token || !webhookSecret) {
        res.status(503).json({
          error:
            "متغیرهای TELEGRAM_BOT_TOKEN و TELEGRAM_WEBHOOK_SECRET در تنظیمات سرور مقداردهی نشده‌اند.",
        });
        return;
      }

      const authHeader = String(req.header("authorization") || "");
      const bearer = authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : "";
      const providedSecret =
        bearer || String(req.header("x-webhook-secret") || "").trim();

      if (!providedSecret || !safeEqualSecrets(providedSecret, webhookSecret)) {
        res.status(401).json({ error: "کلید احراز هویت معتبر نیست." });
        return;
      }

      const appBaseUrl = getTrustedAppBaseUrl();
      if (!appBaseUrl) {
        res.status(400).json({
          error:
            "نشانی HTTPS عمومی برنامه (APP_URL یا VERCEL_URL) در محیط سرور یافت نشد.",
        });
        return;
      }

      const webhookUrl = `${appBaseUrl}/api/telegram/webhook`;
      const hookResult = await callTelegramApi(token, "setWebhook", {
        url: webhookUrl,
        secret_token: webhookSecret,
        allowed_updates: ["message"],
      });

      await callTelegramApi(token, "setMyCommands", {
        commands: [
          { command: "start", description: "شروع و باز کردن اپلیکیشن دانش‌یار" },
          { command: "help", description: "راهنمای صدا زدن دانش‌یار در گروه" },
          { command: "ask", description: "پرسش درسی یا توضیح مفهوم" },
          { command: "solve", description: "حل گام‌به‌گام تمرین و مسئله" },
          { command: "summary", description: "خلاصه‌سازی متن یا جزوه" },
          { command: "quiz", description: "ساخت تست امتحانی با پاسخ مخفی" },
          { command: "app", description: "لینک باز کردن سامانه کامل دانش‌یار" },
        ],
      });

      await callTelegramApi(token, "setChatMenuButton", {
        menu_button: {
          type: "web_app",
          text: "دانش‌یار",
          web_app: { url: appBaseUrl },
        },
      });

      res.json({
        ok: hookResult.ok,
        webhookUrl,
        description: hookResult.description || "Webhook registered",
      });
    } catch (err) {
      console.error("[Telegram Register Error]", err);
      res.status(500).json({ error: "خطا در ثبت وب‌هوک تلگرام." });
    }
  });

  // 2. Main Telegram Bot Webhook (supports Private Chat + University Group Wake-Word "دانش‌یار" + Reply + Photo)
  app.post("/api/telegram/webhook", async (req, res) => {
    try {
      const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
      if (!token) {
        res.status(503).json({ ok: false, error: "Bot token not configured" });
        return;
      }

      // Always require a configured webhook secret and verify Telegram's header in constant time
      const configuredSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
      if (!configuredSecret) {
        res.status(503).json({
          ok: false,
          error: "Webhook secret not configured",
        });
        return;
      }
      const headerSecret = String(
        req.header("x-telegram-bot-api-secret-token") || ""
      ).trim();
      if (!headerSecret || !safeEqualSecrets(headerSecret, configuredSecret)) {
        res.status(401).json({ ok: false });
        return;
      }

      const update = req.body as TelegramUpdate | undefined;
      if (!update || typeof update !== "object") {
        res.status(200).json({ ok: true });
        return;
      }

      // Deduplicate Telegram retries
      if (typeof update.update_id === "number") {
        if (PROCESSED_UPDATES.has(update.update_id)) {
          res.status(200).json({ ok: true });
          return;
        }
        PROCESSED_UPDATES.add(update.update_id);
        if (PROCESSED_UPDATES.size > MAX_PROCESSED_UPDATES) {
          const oldest = PROCESSED_UPDATES.values().next().value;
          if (oldest !== undefined) PROCESSED_UPDATES.delete(oldest);
        }
      }

      const msg = update.message;
      if (!msg || !msg.chat?.id || msg.from?.is_bot) {
        res.status(200).json({ ok: true });
        return;
      }

      const chatId = msg.chat.id;
      const chatType = msg.chat.type;
      const isGroup = chatType === "group" || chatType === "supergroup";
      const rawText = String(msg.text || msg.caption || "").trim();
      const appUrl = getTrustedAppBaseUrl();
      const botIdentity = await getBotIdentity(token);
      const botUsername = botIdentity?.username || "";

      // Check command
      const cmdMatch = rawText.match(/^\/([a-zA-Z0-9_]+)(?:@([a-zA-Z0-9_]+))?(?:\s+([\s\S]*))?$/);
      const command = cmdMatch ? cmdMatch[1].toLowerCase() : "";
      const cmdTargetBot = cmdMatch?.[2]?.toLowerCase() || "";
      const cmdArg = (cmdMatch?.[3] || "").trim();

      // Ignore commands explicitly aimed at a different bot in a group
      if (command && cmdTargetBot && botUsername && cmdTargetBot !== botUsername) {
        res.status(200).json({ ok: true });
        return;
      }

      const isWakeWord = WAKE_WORD_RE.test(rawText);
      const isBotMention =
        Boolean(botUsername) &&
        new RegExp(`@${botUsername}\\b`, "i").test(rawText);
      const isReplyToBot = Boolean(
        msg.reply_to_message?.from?.is_bot &&
          ((botIdentity?.id && msg.reply_to_message.from.id === botIdentity.id) ||
            (botUsername &&
              msg.reply_to_message.from.username?.toLowerCase() === botUsername))
      );

      // In university groups, stay silent on normal chatter unless explicitly called!
      if (isGroup && !command && !isWakeWord && !isBotMention && !isReplyToBot) {
        res.status(200).json({ ok: true });
        return;
      }

      // Handle /start, /help, /app immediately without spending AI quota
      if (command === "start" || command === "help" || command === "app") {
        const welcomeText = isGroup
          ? `سلام به همه بچه‌های گروه! 👋🎓\nمن **دانش‌یار** هستم، دستیار هوشمند درسی شما.\n\nهر وقت تو گروه کارم داشتید، کافیه اسمم (**دانش‌یار**) رو صدا بزنید و بگید چیکار کنم:\n• «دانش‌یار مشتق ضمنی رو ساده توضیح بده»\n• «دانش‌یار از قوانین نیوتن ۳ تا تست با جواب مخفی بساز»\n• روی پیام یا عکس جزوه هم‌کلاسیتون ریپلای کنید و بنویسید: «دانش‌یار اینو حل کن» یا «دانش‌یار اینو خلاصه کن»\n• عکس تمرین بفرستید و تو کپشنش بنویسید: «دانش‌یار حلش کن»`
          : `سلام! به **دانش‌یار** خوش آمدید 🎓\n\nهم می‌توانید همین‌جا سوال، جزوه یا عکس تمرین بفرستید تا مستقیم پاسخ بدهم، هم با دکمه زیر وارد **نسخه کامل سامانه دانش‌یار** (آزمون‌ساز، تحقیق‌ساز، پادکست درسی و خروجی PDF) شوید.\n\nبرای استفاده در گروه دانشگاهی، من را به گروه اضافه کنید و در چت گروه فقط صدا بزنید **«دانش‌یار ...»** تا همان‌جا پاسخ بدهم!`;

        await sendTelegramReply(
          token,
          chatId,
          msg.message_id,
          welcomeText,
          buildAppOpenMarkup(chatType, appUrl)
        );
        res.status(200).json({ ok: true });
        return;
      }

      // Clean user prompt (strip wake word / @mention / slash command prefix)
      let userRequest = command ? cmdArg : rawText;
      if (!command) {
        if (botUsername) {
          userRequest = userRequest.replace(
            new RegExp(`@${botUsername}\\b`, "gi"),
            ""
          );
        }
        userRequest = userRequest
          .replace(/^(?:سلام\s+)?(?:آقای\s+|خانم\s+|ربات\s+)?دانش[\s\u200c]*[یي]ار[\s،,:؛!؟\-]*/i, "")
          .trim();
      }

      // Map slash commands to helpful Persian intent prefixes
      if (command === "solve") {
        userRequest = `این تمرین یا مسئله را گام‌به‌گام و دقیق حل کن:\n${userRequest}`.trim();
      } else if (command === "summary") {
        userRequest = `این مطلب را دقیق، منظم و نکته‌محور خلاصه کن:\n${userRequest}`.trim();
      } else if (command === "quiz" || command === "exam") {
        userRequest = `از این موضوع ۳ تا ۵ سوال چهارگزینه‌ای استاندارد بساز و پاسخ صحیح هر سوال را داخل اسپویلر ||...|| قرار بده:\n${userRequest}`.trim();
      } else if (command === "translate") {
        userRequest = `این متن علمی را دقیق و روان به فارسی دانشگاهی ترجمه کن:\n${userRequest}`.trim();
      }

      // Include replied-to message text and/or photo (amazing for group chats!)
      const repliedMsg = msg.reply_to_message;
      const repliedText = String(
        repliedMsg?.text || repliedMsg?.caption || ""
      ).trim();

      // If student ONLY typed "دانش‌یار" with no instruction and no photo/reply, reply warmly!
      const hasPhoto = Boolean(
        (msg.photo && msg.photo.length > 0) ||
          (repliedMsg?.photo && repliedMsg.photo.length > 0)
      );
      if (!userRequest && !repliedText && !hasPhoto) {
        await sendTelegramReply(
          token,
          chatId,
          msg.message_id,
          "جانم، گوش می‌کنم! 🎓\nبگو چه کاری براتون انجام بدم (مثلاً: «دانش‌یار این تمرین رو حل کن»، «دانش‌یار خلاصه کن» یا «دانش‌یار چند تا تست بساز»)."
        );
        res.status(200).json({ ok: true });
        return;
      }

      // Show "typing..." status immediately in the group
      await callTelegramApi(token, "sendChatAction", {
        chat_id: chatId,
        action: "typing",
      }).catch(() => {});

      // Download photo if attached directly OR inside the replied-to message
      let imagePayload: { base64: string; mimeType: string } | null = null;
      if (msg.photo && msg.photo.length > 0) {
        imagePayload = await downloadTelegramPhoto(token, msg.photo);
      } else if (repliedMsg?.photo && repliedMsg.photo.length > 0) {
        imagePayload = await downloadTelegramPhoto(token, repliedMsg.photo);
      }

      const senderName = msg.from?.first_name
        ? msg.from.first_name.slice(0, 40)
        : "دانشجو";

      const cappedRequest = userRequest.slice(0, 3500);
      const cappedReplied = repliedText.slice(0, 3500);

      let finalPrompt = "";
      if (cappedReplied) {
        finalPrompt += `پیام مرجعی که روی آن ریپلای شده:\n"""\n${cappedReplied}\n"""\n\n`;
      }
      finalPrompt += `درخواست ${senderName}: ${
        cappedRequest || "لطفاً این تصویر/پیام را به صورت دقیق بررسی، حل یا توضیح بده."
      }`;

      const parts: Array<Record<string, unknown>> = [{ text: finalPrompt }];
      if (imagePayload) {
        parts.push({
          inlineData: {
            mimeType: imagePayload.mimeType,
            data: imagePayload.base64,
          },
        });
      }

      const ai = deps.getAiClient();
      const aiResponse = await deps.generateWithFallback(
        ai,
        parts,
        {
          systemInstruction: TELEGRAM_GROUP_SYSTEM_PROMPT,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
        deps.defaultModel,
        45000
      );

      const answerText = (aiResponse.text || "").trim();
      if (!answerText) {
        await sendTelegramReply(
          token,
          chatId,
          msg.message_id,
          "متأسفانه الان پاسخی تولید نشد؛ لطفاً یک‌بار دیگر سوالتان را بفرستید."
        );
      } else {
        await sendTelegramReply(token, chatId, msg.message_id, answerText);
      }

      res.status(200).json({ ok: true });
    } catch (err) {
      console.error("[Telegram Webhook Error]", err);
      // Try to notify the student cleanly without exposing internal error details
      try {
        const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
        const chatId = (req.body as TelegramUpdate | undefined)?.message?.chat
          ?.id;
        const msgId = (req.body as TelegramUpdate | undefined)?.message
          ?.message_id;
        if (token && chatId) {
          await sendTelegramReply(
            token,
            chatId,
            msgId,
            "الان سرور کمی شلوغ است یا سهمیه موقت پر شده؛ لطفاً چند ثانیه دیگر دوباره صدا بزنید 🙏"
          );
        }
      } catch {
        // Ignore secondary failure
      }
      res.status(200).json({ ok: true });
    }
  });
}

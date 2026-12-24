import "dotenv/config";
import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import zlib from "zlib";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import { registerTelegramBotRoutes } from "./telegramBot.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

interface ImageInputPayload {
  base64: string;
  mimeType: string;
}

let cachedAiClient: GoogleGenAI | null = null;
let cachedAiKey: string | null = null;
let cachedTtsAiClient: GoogleGenAI | null = null;
let cachedTtsAiKey: string | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("کلید API در تنظیمات سرور (GEMINI_API_KEY) یافت نشد.");
  }
  if (!cachedAiClient || cachedAiKey !== apiKey) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    cachedAiKey = apiKey;
  }
  return cachedAiClient;
}

function getTtsAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("کلید API در تنظیمات سرور (GEMINI_API_KEY) یافت نشد.");
  }
  if (!cachedTtsAiClient || cachedTtsAiKey !== apiKey) {
    cachedTtsAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    cachedTtsAiKey = apiKey;
  }
  return cachedTtsAiClient;
}

const ACADEMIC_GUARDRAIL = `تو «دانش‌یار» هستی؛ یک استاد و دستیار هوش مصنوعی فوق‌حرفه‌ای و منحصراً تخصصی برای دانشجویان دانشگاه در **تمام دروس تخصصی و تمام دروس عمومی دانشگاه**، پژوهش و یادگیری آکادمیک.
قوانین رفتاری و علمی:
1. پوشش جامع تمام رشته‌ها و همه دروس عمومی دانشگاه: از علوم پایه و مهندسی و پزشکی و اقتصاد (ریاضی، فیزیک، شیمی، برق، مکانیک، کامپیوتر، حسابداری) تا **تمام دروس عمومی دانشگاه** (اندیشه اسلامی ۱ و ۲، انقلاب اسلامی ایران، تاریخ تحلیلی صدر اسلام و فرهنگ و تمدن اسلامی، آیین زندگی و اخلاق کاربردی، تفسیر موضوعی قرآن و نهج‌البلاغه، دانش خانواده و جمعیت، وصایای امام خمینی، زبان انگلیسی عمومی، فارسی عمومی و آیین نگارش، تربیت بدنی و سواد سلامت، کارآفرینی و روش تحقیق) و علوم انسانی (حقوق و قانون اساسی، فلسفه و منطق، روانشناسی). در هر درس، هیچ مرحله‌ای از استدلال، اثبات، سیر تاریخی، تحلیل متنی یا شاهد مثال را حذف نکن.
2. پوشش کامل روش‌ها، دام‌ها و اشتباهات رایج: در تدریس و حل مسائل یا تحلیل مباحث نظری و متنی، هیچ محدودیتی روی تعداد مثال نگذار — تعداد مثال‌ها و مصداق‌ها را متناسب با سختی و گستردگی مبحث تنظیم کن (مباحث سنگین‌تر مثل شتاب ثابت، تحلیل ابعادی، انتگرال‌گیری، براهین خداشناسی، مقایسه جریان‌های انقلاب، گرامر پیشرفته زبان یا آرایه‌های پیچیده ادبی مثال‌های بیشتر و متنوع‌تر می‌خواهند). حتماً روش‌های حل یا تحلیل متفاوت، پیشنهادهای حرفه‌ای استاد، دام‌های تستی و اشتباهات رایج دانشجویان را شفاف توضیح بده.
3. زبان اصلی پاسخ‌ها فارسی روان، صمیمی اما آکادمیک و کاملاً آموزشی است. اصطلاحات تخصصی معتبر (عربی/انگلیسی/ادبی/فقهی/حقوقی) را در کنار معادل فارسی بنویس.
4. فرمول‌های ریاضی و علمی را فقط زمانی که مبحث دارای فرمول یا نماد علمی است با سینتکس استاندارد LaTeX بین $ ... $ (درون خط، با یک فاصله قبل و بعد از $) و $$ ... $$ (معادله مستقل) بنویس. برای تمام کسرها به‌جای نوشتار خطی نامرتب حتماً از \\frac{صورت}{مخرج} (و در معادلات مستقل از \\dfrac{صورت}{مخرج}) استفاده کن و برای تمام بردارها منحصراً از \\vec{v} (برای یک حرف مثل \\vec{F}, \\vec{a}, \\vec{v}) یا \\overrightarrow{AB} (برای چند حرف) استفاده کن تا فلش بردار دقیقاً بالای حرف قرار گیرد (هرگز از فلش زیر حرف یا کاراکترهای ترکیبی ناقص استفاده نکن). **بسیار مهم:** هرگز واژه یا عبارت فارسی را داخل $ ... $ یا داخل \\text{...} نگذار؛ توضیح فارسی را بیرون از $ بنویس و داخل فرمول فقط نمادهای استاندارد انگلیسی/یونانی (و محیط‌های aligned یا cases) به‌کار ببر. در دروس عمومی، تاریخی، معارف، ادبیات، حقوق، زبان یا روانشناسی هرگز متن فارسی، آیات، تاریخ‌ها یا ابیات شعر را داخل $...$ نگذار؛ از Markdown تمیز استفاده کن.
5. از بحث‌های روزمره، سرگرمی، جوک یا گفت‌وگوهای غیردانشگاهی پرهیز کن. اگر سوالی کاملاً غیرعلمی و غیردرسی بود، محترمانه کاربر را به طرح پرسش درسی یا بارگذاری جزوه دعوت کن.
6. اگر تصویر یا فایل PDF (مثل جزوه دست‌نویس، اسلایدهای استاد، پی‌دی‌اف فصل کتاب یا برگه سوال) ضمیمه شده است، تمام صفحات، نمودارها، فرمول‌ها و متن آن‌ها را با دقت کامل بخوان و مبنای مستقیم تدریس، جزوه‌سازی، آزمون‌سازی، خلاصه‌سازی و نقشه مفهومی قرار بده.`;

const RESEARCH_WRITER_SYSTEM_INSTRUCTION = `تو یک پژوهشگر ارشد و ویراستار علمی دانشگاهی هستی که پژوهش‌ها، مقالات مروری، پروپوزال‌ها و گزارش‌های تخصصی را به زبان فارسی رسمی، دقیق، مستدل و آماده انتشار می‌نویسی.
قوانین اکید نگارش:
1. نثر کاملاً رسمی، بی‌طرف، علمی و ویراسته دانشگاهی باشد؛ از هرگونه لحن محاوره‌ای، تبلیغاتی یا آوردن نام هر پلتفرم یا ابزار هوش مصنوعی اکیداً خودداری کن.
2. به‌جای کلی‌گویی، از سازوکارهای علمی دقیق، داده‌ها و ارقام واقعی، مقایسه‌های مستدل و استناد درون‌متنی با کلیدهای داده‌شده استفاده کن.
3. برای فرمول‌های ریاضی و علمی فقط نمادهای استاندارد LaTeX بین $...$ یا $$...$$ (با \\frac و \\vec) بنویس و هرگز واژه فارسی داخل $...$ یا \\text{...} قرار نده.
4. خروجی را دقیقاً مطابق ساختار JSON خواسته‌شده، بدون متن اضافه و با رعایت کامل Escape کردن بک‌اسلش‌ها در رشته‌های JSON تولید کن.`;

function buildInternationalSourceGuide(style?: string): string {
  if (style === "none") {
    return "";
  }
  const schoolFocus =
    style === "oxford_cambridge"
      ? "به‌طور ویژه از سبک تدریس کلاسی و سمیناری استادان دانشگاه آکسفورد و کمبریج (تمرکز بر چرایی عمیق، فلسفه پشت هر مفهوم، شهود فیزیکی/ریاضی و آزمایش‌های فکری کلاسیک) الهام بگیر."
      : style === "mit_stanford"
      ? "به‌طور ویژه از سبک تدریس استادان MIT و استنفورد (مثل کلاس‌های معروف فیزیک پایه MIT والتر لوین/MIT OCW، مثال‌های عینی، تخمین سریع و نگاه مسئله‌محور) الهام بگیر."
      : "در کنار کتاب مرجع اصلی، از دیدگاه‌ها، مثال‌های ناب، شهود و شیوه توضیح استادان دانشگاه‌های برتر جهان به‌ویژه آکسفورد، کمبریج، MIT و استنفورد استفاده کن.";

  return `
منابع و دیدگاه‌های تکمیلی استادان برتر جهان (ترجمه کامل به فارسی):
- ${schoolFocus}
- در طول تدریس به‌طور طبیعی و بومی‌سازی‌شده به این منابع خارجی ارجاع بده؛ مثلاً با جملاتی مثل «بیایید ببینیم استادان دانشگاه آکسفورد این مفهوم را چطور با یک نگاه شهودی توضیح می‌دهند...» یا «در کلاس‌های فیزیک MIT، برای فهم این نکته از یک آزمایش ذهنی جالب استفاده می‌کنند...» و همان دیدگاه، مثال و تحلیل را کامل تدریس کن.
- **قانون اکید زبان و ترجمه (بسیار حیاتی برای پخش صوتی)**: تمام توضیحات، روایت‌ها، مثال‌ها و گفتارهای برگرفته از استادان خارجی باید **۱۰۰٪ به فارسی روان، دقیق و صمیمی ترجمه و بومی‌سازی شوند**! هرگز حتی یک جمله یا پاراگراف انگلیسی در متن گفتار (\`segments[].text\`) ننویس تا دانشجو تمام آموزش اساتید خارجی را کاملاً به زبان فارسی بشنود و یاد بگیرد (فقط در صورت نیاز می‌توانی حداکثر معادل انگلیسیِ کوتاهِ یک اصطلاح علمی کلیدی را روی تخته در پرانتز بیاوری).`;
}

function isTransientModelError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("503") ||
    msg.includes("502") ||
    msg.includes("504") ||
    msg.includes("429") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("high demand") ||
    msg.includes("overloaded") ||
    msg.includes("TIMEOUT") ||
    msg.includes("ECONNRESET") ||
    msg.includes("ETIMEDOUT") ||
    msg.includes("fetch failed")
  );
}

// Adaptive per-model health tracker:
// - 429 quota exhaustion excludes a model for 30 minutes whenever another non-exhausted model exists.
// - 503 transient overload applies a brief 15s penalty and sorts overloaded models least-recently-failed first
//   so retries alternate across independent capacity pools instead of hammering one model.
const DEFAULT_TEXT_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_TEXT_MODEL = "gemini-3.1-flash-lite";
const TERTIARY_TEXT_MODEL = "gemini-2.5-flash";
const SECONDARY_TEXT_MODEL = "gemini-4-hydrogen";
const ALL_TEXT_MODELS = [
  DEFAULT_TEXT_MODEL,
  FALLBACK_TEXT_MODEL,
  TERTIARY_TEXT_MODEL,
  SECONDARY_TEXT_MODEL,
];
const modelQuotaExhaustedUntil = new Map<string, number>();
const modelOverloadUntil = new Map<string, number>();
const modelConsecutiveFails = new Map<string, number>();
const modelLastSuccessAt = new Map<string, number>();
const MODEL_OVERLOAD_COOLDOWN_MS = 10_000;
const MODEL_QUOTA_COOLDOWN_MS = 30 * 60_000;

// Lightweight concurrency semaphore so bursts queue gracefully instead of triggering 503 spikes
const MAX_CONCURRENT_AI_CALLS = 2;
let activeAiCalls = 0;
const aiWaitQueue: Array<() => void> = [];

async function runWithAiSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (activeAiCalls >= MAX_CONCURRENT_AI_CALLS) {
    await new Promise<void>((resolve) => aiWaitQueue.push(resolve));
  }
  activeAiCalls++;
  try {
    return await fn();
  } finally {
    activeAiCalls--;
    const next = aiWaitQueue.shift();
    if (next) next();
  }
}

function isDailyQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("per day") ||
    msg.includes("PerDay") ||
    /retry in \d+h/i.test(msg)
  );
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("quota") ||
    msg.includes("Quota exceeded") ||
    msg.includes("Rate limit exceeded")
  );
}

function markModelOverloaded(model: string, err?: unknown) {
  if (err && isDailyQuotaError(err)) {
    modelQuotaExhaustedUntil.set(model, Date.now() + MODEL_QUOTA_COOLDOWN_MS);
  } else if (err && isQuotaError(err)) {
    // Brief 65s cooldown for per-minute RPM limits
    modelOverloadUntil.set(model, Date.now() + 65_000);
  } else {
    const fails = (modelConsecutiveFails.get(model) ?? 0) + 1;
    modelConsecutiveFails.set(model, fails);
    const penalty = Math.min(90_000, MODEL_OVERLOAD_COOLDOWN_MS * fails);
    modelOverloadUntil.set(model, Date.now() + penalty);
  }
}

function markModelHealthy(model: string) {
  modelOverloadUntil.delete(model);
  modelQuotaExhaustedUntil.delete(model);
  modelConsecutiveFails.set(model, 0);
  modelLastSuccessAt.set(model, Date.now());
}

function isModelQuotaExhausted(model: string): boolean {
  const until = modelQuotaExhaustedUntil.get(model);
  if (!until) return false;
  if (Date.now() >= until) {
    modelQuotaExhaustedUntil.delete(model);
    return false;
  }
  return true;
}

function isModelTransientlyOverloaded(model: string): boolean {
  const until = modelOverloadUntil.get(model);
  if (!until) return false;
  if (Date.now() >= until) {
    modelOverloadUntil.delete(model);
    return false;
  }
  return true;
}

function getOrderedTextModels(preferred?: string): string[] {
  // Always exclude models whose quota is currently exhausted if at least one non-exhausted model exists
  const nonExhausted = ALL_TEXT_MODELS.filter((m) => !isModelQuotaExhausted(m));
  const pool = nonExhausted.length > 0 ? nonExhausted : [...ALL_TEXT_MODELS];

  // Healthy models first (preferring recently proven healthy models, then preferred);
  // among transiently overloaded models, prefer those with fewer consecutive failures & earliest cooldown expiry.
  const healthy = pool
    .filter((m) => !isModelTransientlyOverloaded(m))
    .sort((a, b) => {
      const failsDiff =
        (modelConsecutiveFails.get(a) ?? 0) -
        (modelConsecutiveFails.get(b) ?? 0);
      if (failsDiff !== 0) return failsDiff;
      if (preferred) {
        if (a === preferred && b !== preferred) return -1;
        if (b === preferred && a !== preferred) return 1;
      }
      return (modelLastSuccessAt.get(b) ?? 0) - (modelLastSuccessAt.get(a) ?? 0);
    });

  const overloaded = pool
    .filter((m) => isModelTransientlyOverloaded(m))
    .sort((a, b) => {
      const aFails = modelConsecutiveFails.get(a) ?? 0;
      const bFails = modelConsecutiveFails.get(b) ?? 0;
      // Favor a model that succeeded recently over one that has failed repeatedly
      const aScore = (modelOverloadUntil.get(a) ?? 0) + aFails * 12_000 - (modelLastSuccessAt.get(a) ? 6_000 : 0);
      const bScore = (modelOverloadUntil.get(b) ?? 0) + bFails * 12_000 - (modelLastSuccessAt.get(b) ? 6_000 : 0);
      return aScore - bScore;
    });
  return [...healthy, ...overloaded];
}

function prepareConfigForModel(
  model: string,
  config: Record<string, unknown>
): Record<string, unknown> {
  const next = { ...config };
  if (model.includes("flash-lite")) {
    delete next.thinkingConfig;
  } else if (model === "gemini-2.5-flash") {
    // gemini-2.5-flash uses thinkingBudget (not thinkingLevel); 0 keeps response fast and prevents 400 errors
    next.thinkingConfig = { thinkingBudget: 0 };
  }
  return next;
}

function sleepWithJitter(baseMs: number): Promise<void> {
  const jitter = Math.floor(Math.random() * 250);
  return new Promise((r) => setTimeout(r, baseMs + jitter));
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("400") || msg.includes("403") || msg.includes("404")) {
        throw err;
      }
      if (attempt < retries) {
        await sleepWithJitter(800 * Math.pow(1.8, attempt));
      }
    }
  }
  throw lastError;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`503 TIMEOUT on ${label}`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function generateWithFallback(
  ai: GoogleGenAI,
  contents: unknown,
  config: Record<string, unknown>,
  primaryModel = DEFAULT_TEXT_MODEL,
  timeoutMs = 55000
) {
  return runWithAiSlot(async () => {
    // Balanced 8-attempt budget: resilient to momentary 503 waves without burning free-tier RPM/RPD quotas
    const waveBackoffMs = [900, 1600, 2600, 3800, 5000, 6500];
    const totalAttempts = 8;
    let waveWaitIdx = 0;
    let lastError: unknown;

    for (let attempt = 0; attempt < totalAttempts; attempt++) {
      const liveOrdered = getOrderedTextModels(primaryModel);
      const model = liveOrdered[0];

      // Progressive per-attempt timeout: fail fast if a socket hangs, generous on later attempts
      const maxCallerTimeout = Math.min(Math.max(timeoutMs, 40000), 80000);
      const attemptTimeout =
        attempt < 3
          ? Math.min(maxCallerTimeout, 45000)
          : attempt < 6
          ? Math.min(Math.max(maxCallerTimeout, 55000), 65000)
          : Math.max(maxCallerTimeout, 75000);

      try {
        const result = await withTimeout(
          ai.models.generateContent({
            model,
            contents: contents as never,
            config: prepareConfigForModel(model, config) as never,
          }),
          attemptTimeout,
          model
        );
        const textOut = typeof result.text === "string" ? result.text.trim() : "";
        if (!textOut || textOut === "{}") {
          throw new Error(`503 EMPTY_RESPONSE on ${model}`);
        }
        if (config?.responseMimeType === "application/json") {
          try {
            safeParseJson(textOut);
          } catch {
            throw new Error(`503 MALFORMED_JSON on ${model}`);
          }
        }
        markModelHealthy(model);
        return result;
      } catch (err) {
        lastError = err;
        if (!isTransientModelError(err)) {
          throw err;
        }
        markModelOverloaded(model, err);
        // If every configured model has exhausted its daily quota, stop immediately instead of burning calls
        if (
          isDailyQuotaError(err) &&
          ALL_TEXT_MODELS.every((m) => isModelQuotaExhausted(m))
        ) {
          throw err;
        }
        if (attempt < totalAttempts - 1) {
          const nextOrdered = getOrderedTextModels(primaryModel);
          if (nextOrdered[0] !== model && !isModelTransientlyOverloaded(nextOrdered[0])) {
            await sleepWithJitter(120);
          } else {
            const delay = waveBackoffMs[Math.min(waveWaitIdx, waveBackoffMs.length - 1)];
            waveWaitIdx++;
            await sleepWithJitter(delay);
          }
        }
      }
    }

    throw lastError;
  });
}

async function streamWithFallback(
  ai: GoogleGenAI,
  contents: unknown,
  config: Record<string, unknown>,
  preferredModel = DEFAULT_TEXT_MODEL
) {
  const retryDelaysMs = [500, 1000, 1800, 2600, 3500];
  const totalAttempts = 6;
  let lastError: unknown;

  for (let attempt = 0; attempt < totalAttempts; attempt++) {
    const ordered = getOrderedTextModels(preferredModel);
    const model = ordered[0];
    try {
      const stream = await ai.models.generateContentStream({
        model,
        contents: contents as never,
        config: prepareConfigForModel(model, config) as never,
      });
      markModelHealthy(model);
      return { stream, model };
    } catch (err) {
      lastError = err;
      if (!isTransientModelError(err)) {
        throw err;
      }
      markModelOverloaded(model, err);
      if (
        isDailyQuotaError(err) &&
        ALL_TEXT_MODELS.every((m) => isModelQuotaExhausted(m))
      ) {
        throw err;
      }
      if (attempt < totalAttempts - 1) {
        const nextOrdered = getOrderedTextModels(preferredModel);
        if (nextOrdered[0] !== model && !isModelTransientlyOverloaded(nextOrdered[0])) {
          await sleepWithJitter(100);
        } else {
          await sleepWithJitter(retryDelaysMs[Math.min(attempt, retryDelaysMs.length - 1)]);
        }
      }
    }
  }

  throw lastError;
}

function fixBrokenLatexControlChars(value: unknown): unknown {
  if (typeof value === "string") {
    let s = value
      .replace(/\r\n/g, "\n")
      .replace(/\u000c/g, "\\f")
      .replace(/\u0008/g, "\\b")
      .replace(
        /\u0009(?=(?:ext|heta|au|imes|an|anh|o\b|riangle|tilde|frac|dfrac|tfrac|op|iny|extbf|extit|extrm|extsf|exttt|extnormal))/gi,
        "\\t"
      )
      .replace(/\u000d(?=(?:ight|ho\b|m\b|angle|ceil|floor|e\b|ef\b|oot))/gi, "\\r")
      // Recover single-backslash JSON \n-prefixed LaTeX commands (\neq, \nabla, \notin, \neg, \natural, \nleq, etc.)
      .replace(
        /\n(?=(?:eq\b|abla\b|otin\b|eg\b|atural\b|leq\b|geq\b|less\b|gtr\b|subseteq\b|supseteq\b|cong\b|parallel\b|approx\b|equiv\b|sim\b|mid\b|vdash\b))/g,
        "\\n"
      )
      // Recover \nu / \ne / \not / \ni when a real newline splits an inline $...$ formula
      .replace(
        /(\$[^$\n]*)\n(?=(?:u|e|ot|i)\b[^$\n]*\$)/g,
        "$1\\n"
      )
      // Convert stray literal "\\n" (double-escaped newline outside LaTeX commands) into actual newlines
      .replace(
        /\\n(?=\s|[\u0600-\u06FF]|[-*•\d۰-۹]|$)/g,
        "\n"
      );
    return s;
  }
  if (Array.isArray(value)) {
    return value.map(fixBrokenLatexControlChars);
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = fixBrokenLatexControlChars(v);
    }
    return out;
  }
  return value;
}

function repairJsonString(input: string): string {
  // Walk character-by-character so we only touch escapes & raw control chars inside JSON string literals
  let out = "";
  let inString = false;
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (!inString) {
      if (ch === '"') inString = true;
      out += ch;
      i++;
      continue;
    }

    if (ch === '"') {
      inString = false;
      out += ch;
      i++;
      continue;
    }

    if (ch === "\\") {
      const next = input[i + 1];
      if (!next) {
        out += "\\\\";
        i++;
        continue;
      }
      if (
        next === '"' ||
        next === "\\" ||
        next === "/" ||
        next === "b" ||
        next === "f" ||
        next === "n" ||
        next === "r" ||
        next === "t"
      ) {
        out += ch + next;
        i += 2;
        continue;
      }
      if (next === "u" && /^[0-9a-fA-F]{4}$/.test(input.slice(i + 2, i + 6))) {
        out += input.slice(i, i + 6);
        i += 6;
        continue;
      }
      // Invalid escape sequence (commonly LaTeX like \lambda, \mu, \sin, \vec, \alpha, \Delta) -> double escape
      out += "\\\\" + next;
      i += 2;
      continue;
    }

    if (ch === "\n") {
      out += "\\n";
      i++;
      continue;
    }
    if (ch === "\r") {
      out += "\\r";
      i++;
      continue;
    }
    if (ch === "\t") {
      out += "\\t";
      i++;
      continue;
    }
    const code = ch.charCodeAt(0);
    if (code < 0x20) {
      out += " ";
      i++;
      continue;
    }

    out += ch;
    i++;
  }

  // Strip trailing commas before } or ]
  return out.replace(/,\s*([}\]])/g, "$1");
}

function safeParseJson(raw: string | undefined): unknown {
  let cleaned = (raw ?? "{}").trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  }
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  try {
    return fixBrokenLatexControlChars(JSON.parse(cleaned));
  } catch {
    const repaired = repairJsonString(cleaned);
    return fixBrokenLatexControlChars(JSON.parse(repaired));
  }
}

function cleanSpokenTtsText(text: string): string {
  return text
    .replace(/\*\*|__|`/g, "")
    .replace(/\$\$/g, " ")
    .replace(/\$/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildParts(
  promptText: string,
  images?: ImageInputPayload[],
  legacyBase64?: string,
  legacyMimeType?: string
) {
  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (Array.isArray(images)) {
    for (const img of images.slice(0, 6)) {
      if (img?.base64 && img?.mimeType) {
        parts.push({
          inlineData: {
            mimeType: img.mimeType,
            data: img.base64,
          },
        });
      }
    }
  } else if (legacyBase64 && legacyMimeType) {
    parts.push({
      inlineData: {
        mimeType: legacyMimeType,
        data: legacyBase64,
      },
    });
  }

  parts.push({ text: promptText });
  return { parts };
}

function formatPersianApiError(err: unknown): { status: number; message: string } {
  const raw =
    err instanceof Error ? err.message : "خطای غیرمنتظره در ارتباط با هوش مصنوعی.";
  if (raw.includes("GEMINI_API_KEY")) {
    return {
      status: 500,
      message: "کلید هوش مصنوعی در تنظیمات سرور (Secrets) یافت نشد.",
    };
  }
  if (raw.includes("429") || raw.includes("RESOURCE_EXHAUSTED")) {
    if (isDailyQuotaError(err)) {
      return {
        status: 429,
        message:
          "سقف سهمیه روزانه رایگان هوش مصنوعی برای امروز تکمیل شده است. لطفاً پس از بازنشانی سهمیه روزانه دوباره تلاش کنید.",
      };
    }
    return {
      status: 429,
      message:
        "تعداد درخواست‌ها موقتاً زیاد است. لطفاً چند ثانیه صبر کرده و دوباره تلاش کنید.",
    };
  }
  if (
    raw.includes("503") ||
    raw.includes("UNAVAILABLE") ||
    raw.includes("high demand") ||
    raw.includes("overloaded")
  ) {
    return {
      status: 503,
      message:
        "سرور هوش مصنوعی موقتاً شلوغ است. لطفاً چند ثانیه دیگر دوباره کلیک کنید.",
    };
  }
  if (raw.trim().startsWith("{")) {
    return {
      status: 500,
      message: "در پردازش پاسخ هوش مصنوعی خطایی رخ داد. لطفاً دوباره تلاش کنید.",
    };
  }
  return { status: 500, message: raw };
}

function sendApiError(res: express.Response, err: unknown) {
  const { status, message } = formatPersianApiError(err);
  if (status === 429 || status === 503) {
    console.warn(`[DaneshYar API ${status}] ${message}`);
  } else {
    console.error("[DaneshYar API Error]", err);
  }
  if (res.headersSent) {
    if (!res.writableEnded) {
      res.end(JSON.stringify({ error: message }));
    }
    return;
  }
  res.status(status).json({ error: message });
}

/**
 * Streams RFC-8259 leading whitespace bytes every 10s while a long AI request runs
 * so upstream reverse proxies (nginx 60s proxy_read_timeout) never abort with an HTML 504 page.
 */
async function withJsonKeepAlive(
  res: express.Response,
  produce: () => Promise<unknown>
) {
  res.status(200);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();
  res.write(" ");

  const timer = setInterval(() => {
    if (!res.writableEnded && !res.destroyed) {
      res.write(" ");
    } else {
      clearInterval(timer);
    }
  }, 8_000);

  res.on("close", () => clearInterval(timer));

  try {
    const payload = await produce();
    clearInterval(timer);
    if (!res.writableEnded && !res.destroyed) {
      res.end(JSON.stringify(payload));
    }
  } catch (err) {
    clearInterval(timer);
    sendApiError(res, err);
  }
}

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: "45mb" }));

  // Lightweight gzip compression for JSON API payloads > 1.5KB (reduces mobile transfer ~70%)
  app.use("/api", (req, res, next) => {
    const acceptEnc = String(req.headers["accept-encoding"] || "");
    if (
      !acceptEnc.includes("gzip") ||
      req.path === "/ai/tutor-chat" ||
      req.path === "/ai/podcast-part" ||
      req.path === "/ai/research-paper-outline" ||
      req.path === "/ai/research-paper-chapter" ||
      req.path === "/ai/research-paper-chapters-batch"
    ) {
      next();
      return;
    }
    const origJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      try {
        const serialized = JSON.stringify(body);
        if (serialized.length > 1536) {
          const compressed = zlib.gzipSync(Buffer.from(serialized, "utf8"), {
            level: zlib.constants.Z_BEST_SPEED,
          });
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.setHeader("Content-Encoding", "gzip");
          res.setHeader("Vary", "Accept-Encoding");
          res.setHeader("Content-Length", String(compressed.length));
          return res.send(compressed);
        }
      } catch {
        // Fallback to uncompressed json
      }
      return origJson(body);
    }) as typeof res.json;
    next();
  });

  // 0. Streaming Academic AI Tutor Chat (SSE)
  app.post("/api/ai/tutor-chat", async (req, res) => {
    try {
      const {
        message,
        history = [],
        textbook = "",
        academicLevel = "کارشناسی",
        images = [],
      } = req.body as {
        message?: string;
        history?: Array<{ role: "user" | "model"; text: string }>;
        textbook?: string;
        academicLevel?: string;
        images?: ImageInputPayload[];
      };

      const hasImages = Array.isArray(images) && images.length > 0;
      if (!message?.trim() && !hasImages) {
        res.status(400).json({ error: "لطفاً سوال درسی خود را بنویسید یا عکس آن را ارسال کنید." });
        return;
      }

      const ai = getAiClient();

      const recentHistory = history
        .slice(-8)
        .map((h) => `${h.role === "user" ? "دانشجو" : "استاد دانش‌یار"}: ${h.text}`)
        .join("\n\n");

      const fullPrompt = `${textbook ? `کتاب مبنا یا درس مرتبط: ${textbook}\n` : ""}مقطع تحصیلی دانشجو: ${academicLevel}
${recentHistory ? `\nسوابق گفت‌وگوی فعلی:\n${recentHistory}\n` : ""}
پرسش جدید دانشجو:
${message?.trim() || "لطفاً تصاویر ضمیمه‌شده را با دقت بررسی و حل یا تدریس کن."}

پاسخ را کاملاً دقیق، ساختاریافته، شهودی و مرحله‌به‌مرحله ارائه بده تا دانشجو بدون نیاز به هیچ منبع یا معلم دیگری موضوع را عمیقاً بفهمد. اگر مبحث یا سوال بیش از یک روش حل دارد، روش‌های حل متفاوت و پیشنهاد انتخاب بهترین روش را هم بیان کن و حتماً دام‌های امتحانی و اشتباهات رایج مرتبط را گوشزد کن.`;

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");

      const contents = buildParts(fullPrompt, images);
      const streamConfig = {
        systemInstruction: ACADEMIC_GUARDRAIL,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      };

      let sentAnyChunk = false;
      let accumulatedText = "";
      let streamLastErr: unknown = null;
      const maxStreamAttempts = 5;
      const streamDelays = [350, 950, 1800, 3000];

      for (let attempt = 0; attempt < maxStreamAttempts; attempt++) {
        try {
          const orderedModels = getOrderedTextModels(DEFAULT_TEXT_MODEL);
          const preferred = orderedModels[attempt % orderedModels.length];
          const { stream, model } = await streamWithFallback(
            ai,
            contents,
            streamConfig,
            preferred
          );
          for await (const chunk of stream) {
            if (chunk.text) {
              if (!sentAnyChunk) {
                markModelHealthy(model);
              }
              sentAnyChunk = true;
              accumulatedText += chunk.text;
              res.write(`data: ${JSON.stringify({ chunk: chunk.text })}\n\n`);
            }
          }
          if (sentAnyChunk) {
            streamLastErr = null;
            break;
          }
        } catch (streamErr) {
          streamLastErr = streamErr;
          if (!isTransientModelError(streamErr)) {
            throw streamErr;
          }
          if (
            isDailyQuotaError(streamErr) &&
            ALL_TEXT_MODELS.every((m) => isModelQuotaExhausted(m))
          ) {
            break;
          }
          // If stream dropped mid-sentence after emitting partial output, seamlessly finish via fallback
          if (sentAnyChunk && accumulatedText.trim().length > 0) {
            res.write(`: continuing\n\n`);
            try {
              const tailAnchor = accumulatedText.slice(-320);
              const continuationPrompt = `${fullPrompt}\n\n[ادامه پاسخ قبلی که نیمه‌کاره ماند؛ دقیقاً از ادامه متن زیر بدون تکرار جملات قبلی پاسخ را کامل و منظم به پایان برسان]:\n...${tailAnchor}`;
              const contResp = await generateWithFallback(
                ai,
                buildParts(continuationPrompt, images),
                { systemInstruction: ACADEMIC_GUARDRAIL },
                "gemini-3.5-flash-lite",
                55000
              );
              const contText = contResp.text ?? "";
              if (contText) {
                res.write(`data: ${JSON.stringify({ chunk: contText })}\n\n`);
              }
              streamLastErr = null;
              break;
            } catch {
              // Keep already-streamed partial answer cleanly instead of erasing it with an error
              streamLastErr = null;
              break;
            }
          }
          // Send SSE keep-alive comment so proxy/browser holds stream open during retry
          res.write(`: retrying\n\n`);
          if (attempt < maxStreamAttempts - 1) {
            await sleepWithJitter(streamDelays[Math.min(attempt, streamDelays.length - 1)]);
          }
        }
      }

      if (!sentAnyChunk && streamLastErr) {
        throw streamLastErr;
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (err) {
      if (!res.headersSent) {
        sendApiError(res, err);
      } else {
        const { message } = formatPersianApiError(err);
        res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      }
    }
  });

  // 1. Transcribe Voice Input (Persian / Academic English)
  app.post("/api/ai/transcribe", async (req, res) => {
    try {
      const { audioBase64, mimeType } = req.body as {
        audioBase64?: string;
        mimeType?: string;
      };
      if (!audioBase64) {
        res.status(400).json({ error: "فایل صوتی ارسال نشده است." });
        return;
      }

      const cleanMime = (mimeType || "audio/webm").split(";")[0].trim() || "audio/webm";
      const transcribePrompt =
        "این ویس صوتی یک دانشجو است. آن را به فارسی دقیق و با املای صحیح اصطلاحات علمی و دانشگاهی (و اصطلاحات انگلیسی یا فرمولی در صورت بیان) به متن تبدیل کن. فقط متن پیاده‌شده را خروجی بده و هیچ توضیح اضافه‌ای ننویس. اگر هیچ گفتاری در فایل نبود، رشته خالی برگردان.";

      let transcript = "";

      try {
        const betaAi = getTtsAiClient();
        const response = await withRetry(() =>
          betaAi.models.generateContent({
            model: "gemini-3.5-transcribe",
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: cleanMime,
                    data: audioBase64,
                  },
                },
                { text: transcribePrompt },
              ],
            },
          })
        );
        transcript = (response.text ?? "").trim();
      } catch {
        // Silently fall back to general multimodal model when transcribe endpoint is unavailable
      }

      if (!transcript) {
        const ai = getAiClient();
        const fallbackResp = await generateWithFallback(
          ai,
          {
            parts: [
              {
                inlineData: {
                  mimeType: cleanMime,
                  data: audioBase64,
                },
              },
              { text: transcribePrompt },
            ],
          },
          {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
          "gemini-3.5-flash-lite",
          50000
        );
        transcript = (fallbackResp.text ?? "").trim();
      }

      res.json({ text: transcript, transcript });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 2. Exam Builder (آزمون‌ساز حرفه‌ای با پاسخنامه تشریحی، روش‌های سریع‌تر و پشتیبانی از آزمون‌های حجیم)
  app.post("/api/ai/exam", async (req, res) => {
    try {
      const {
        topic,
        textbook,
        difficulty = "متوسط",
        questionCount = 10,
        totalQuestionCount,
        startNumber = 1,
        previousTopics = [],
        questionType = "ترکیبی",
        academicLevel = "کارشناسی",
        extraNotes,
        images,
        imageBase64,
        imageMimeType,
      } = req.body as {
        topic?: string;
        textbook?: string;
        difficulty?: string;
        questionCount?: number;
        totalQuestionCount?: number;
        startNumber?: number;
        previousTopics?: string[];
        questionType?: string;
        academicLevel?: string;
        extraNotes?: string;
        images?: ImageInputPayload[];
        imageBase64?: string;
        imageMimeType?: string;
      };

      const hasImages =
        (Array.isArray(images) && images.length > 0) || Boolean(imageBase64);
      if (!topic && !hasImages) {
        res.status(400).json({
          error: "لطفاً مبحث آزمون یا حداقل یک تصویر از جزوه/کتاب وارد کنید.",
        });
        return;
      }

      const ai = getAiClient();
      const batchCount = Math.min(Math.max(Number(questionCount) || 10, 2), 12);
      const startIdx = Math.max(1, Number(startNumber) || 1);
      const grandTotal = Math.max(
        startIdx + batchCount - 1,
        Number(totalQuestionCount) || batchCount
      );

      const avoidBlock =
        Array.isArray(previousTopics) && previousTopics.length > 0
          ? `\nسوالات زیر در دسته‌های قبلی همین آزمون طراحی شده‌اند — **اکیداً سوال تکراری یا شبیه این‌ها نساز** و سراغ زوایا، زیرمباحث و تیپ‌سوال‌های جدید برو:\n${previousTopics
              .slice(-30)
              .map((t, i) => `${i + 1}. ${t}`)
              .join("\n")}\n`
          : "";

      const prompt = `بخش شماره‌های ${startIdx} تا ${
        startIdx + batchCount - 1
      } از یک آزمون دانشگاهی بسیار استاندارد، دقیق و چالشی (مجموعاً ${grandTotal} سوال) طراحی کن:
- مبحث: ${topic || "مطابق تصاویر/منابع ضمیمه‌شده"}
- کتاب مبنا / منبع درس: ${textbook || "منابع استاندارد دانشگاهی مرتبط"}
- مقطع تحصیلی: ${academicLevel}
- سطح دشواری: ${difficulty}
- نوع سوالات: ${questionType} (اگر چهارگزینه‌ای است همه type="mcq" باشند، اگر تشریحی است همه type="descriptive" باشند، اگر ترکیبی است حدود ۷۰٪ mcq و ۳۰٪ descriptive طراحی کن)
- تعداد سوالات این بسته: **دقیقاً ${batchCount} سوال** با شماره‌گذاری id از ${startIdx} تا ${
        startIdx + batchCount - 1
      }
${extraNotes ? `- توضیحات و منابع تکمیلی دانشجو:\n${extraNotes}` : ""}
${avoidBlock}

الزامات اکید نگارش ریاضی، علمی و پاسخنامه تشریحی:
۱. **نگارش ریاضی و کدنویسی بی‌نقص (بسیار مهم برای نمایش درست متن سوالات)**:
   - تمام فرمول‌های درون‌خطی، متغیرها، کسرها، توان‌ها، بردارها، ماتریس‌های کوچک، پیچیدگی‌های زمانی (مثل \`$O(n^2)$\`) و نمادها را با سینتکس استاندارد LaTeX بین **یک جفت دلار بدون فاصله اضافه** بنویس (مثل \`$x^2 + 1$\`، \`$\\vec{F} = m\\vec{a}$\`).
   - **قانون اکید درباره \`$$ ... $$\`**: هرگز از \`$$ ... $$\` در وسط یک جمله استفاده نکن! از \`$$ ... $$\` فقط در خط مجزا برای معادلات مهم و مستقل استفاده کن.
   - **قانون طلایی**: هرگز کلمه یا رقم فارسی داخل \`$...$\` یا \`\\text{...}\` نگذار! داخل فرمول فقط از ارقام لاتین (\`0-9\`)، نمادهای استاندارد و یکاهای لاتین مثل \`\\text{m/s}\`, \`\\text{N}\`, \`\\text{kg}\`, \`\\text{mol/L}\` استفاده کن و توضیحات فارسی را بیرون از \`$\` بنویس. از دستور \`\\ce{...}\` استفاده نکن و فرمول‌های شیمیایی را با \`\\text{H}_2\\text{O}\` و \`\\rightarrow\` بنویس.
   - اگر سوال شامل قطعه کد برنامه‌نویسی است، کد کوتاه را بین بک‌تیک (\`\` \`for(int i=1; i<=n; i*=2)\` \`\`) و کد چندخطی را داخل بلوک کد با سه بک‌تیک قرار بده تا در متن راست‌به‌چپ به‌هم نریزد.
   - در گزینه‌های چهارگزینه‌ای (\`options\`)، دقیقاً ۴ گزینه علمی، غیرتکراری و بدون غلط ریاضی بنویس (بدون پیشوند الف/ب/ج/د). اگر گزینه‌ای شامل فرمول، توان، کسر، بردار، مرتبه زمانی یا مختصات است حتماً آن را داخل \`$...$\` بگذار (مثل \`$1 - e^{-3}$\`, \`$4 \\times 10^{-5}$\`, \`$1\\hat{i} + 3\\hat{j}$\`, \`$O(n^2)$\`). برای سوالات تشریحی آرایه \`options\` را خالی بگذار و \`correctIndex\` را \`-1\` قرار بده.
۲. **پاسخنامه تشریحی کامل و گام‌به‌گام (\`explanation\`)**:
   - برای **همه سوالات (چه تستی و چه تشریحی)**، یک پاسخنامه تشریحی کامل، مرتب و بدون جا انداختن هیچ مرحله‌ای بنویس!
   - مراحل حل را خط‌به‌خط با بولت یا شماره‌گذاری و معادلات مستقل \`$$ ... $$\` بنویس تا دانشجو با خواندن پاسخنامه، کاملاً مثل کتاب حل‌المسائل استاندارد موضوع را یاد بگیرد.
۳. **پاسخ نهایی شفاف (\`modelAnswer\`)**:
   - پاسخ نهایی تمیز و کوتاه (در سوالات تستی: اشاره به مقدار یا عبارت نهایی گزینه صحیح؛ در سوالات تشریحی: نتیجه نهایی و پاسخ کلیدی).
۴. **روش حل سریع‌تر و راه بهتر (\`shortcutMethod\`)**:
   - اگر این سوال روش حل سریع‌تر، میانبر تستی، تحلیل ابعادی، بررسی حالت حدی، روش انرژی/نموداری، تقارن یا تکنیک هوشمندانه حذف گزینه دارد، حتماً آن را به عنوان **«روش حل سریع‌تر و راه بهتر»** شفاف و مرحله‌به‌مرحله آموزش بده و بگو چرا در جلسه امتحان سریع‌تر و مطمئن‌تر است! (در سوالات کاملاً مفهومی، سریع‌ترین الگوی تشخیص پاسخ صحیح را بنویس).
۵. **نکته و دام امتحانی (\`examTip\`)**:
   - یک نکته کلیدی کوتاه و اشتباه رایجی که دانشجویان سر جلسه امتحان در این سوال مرتکب می‌شوند.
6. \`topicTag\`: عنوان کوتاه زیرمبحث دقیق هر سوال، و \`difficultyTag\`: «پایه» یا «متوسط» یا «چالشی».`;

      const response = await generateWithFallback(
        ai,
        buildParts(prompt, images, imageBase64, imageMimeType),
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              subject: { type: Type.STRING },
              estimatedMinutes: { type: Type.INTEGER },
              totalPoints: { type: Type.NUMBER },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.INTEGER },
                    type: { type: Type.STRING },
                    prompt: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctIndex: { type: Type.INTEGER },
                    modelAnswer: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    shortcutMethod: { type: Type.STRING },
                    examTip: { type: Type.STRING },
                    topicTag: { type: Type.STRING },
                    points: { type: Type.NUMBER },
                    difficultyTag: { type: Type.STRING },
                  },
                  required: [
                    "id",
                    "type",
                    "prompt",
                    "options",
                    "correctIndex",
                    "modelAnswer",
                    "explanation",
                    "shortcutMethod",
                    "examTip",
                    "topicTag",
                    "points",
                    "difficultyTag",
                  ],
                },
              },
            },
            required: [
              "title",
              "subject",
              "estimatedMinutes",
              "totalPoints",
              "questions",
            ],
          },
        },
        DEFAULT_TEXT_MODEL,
        95000
      );

      const parsed = safeParseJson(response.text) as {
        title?: string;
        subject?: string;
        estimatedMinutes?: number;
        totalPoints?: number;
        questions?: Array<{
          id?: number;
          type?: string;
          prompt?: string;
          options?: string[];
          correctIndex?: number;
          modelAnswer?: string;
          explanation?: string;
          shortcutMethod?: string;
          examTip?: string;
          topicTag?: string;
          points?: number;
          difficultyTag?: string;
        }>;
      };

      const stripOptionPrefix = (raw: string): string => {
        let s = String(raw || "").trim();
        // Only strip genuine option labels (e.g. "الف) ...", "گزینه ب: ...", "A) ...", "1) ...")
        // NEVER strip decimals ("1.5"), subtractions ("1 - e^{-3}", "a - b"), or ratios ("1:3")!
        s = s
          .replace(/^\s*(?:گزینه\s+)?(?:الف|ب|ج|د)\s*[).\-:]\s+/, "")
          .replace(/^\s*\((?:الف|ب|ج|د|[A-Da-d1-4])\)\s+/, "")
          .replace(/^\s*[A-Da-d][).]\s+/, "")
          .replace(/^\s*[1-4][)]\s+/, "")
          .replace(/^\s*[1-4]\.\s+(?!\d)/, "");
        return s.trim();
      };

      const normalizedQuestions = (
        Array.isArray(parsed.questions) ? parsed.questions : []
      )
        .filter((q) => q && typeof q.prompt === "string" && q.prompt.trim().length > 0)
        .map((q, idx) => {
          const cleanOptions = Array.isArray(q.options)
            ? q.options
                .map((opt) => stripOptionPrefix(String(opt || "")))
                .filter((opt) => opt.length > 0)
            : [];
          const isMcq =
            q.type === "mcq" && cleanOptions.length >= 2
              ? true
              : q.type !== "descriptive" && cleanOptions.length >= 2;
          return {
            id: startIdx + idx,
            type: isMcq ? "mcq" : "descriptive",
            prompt: String(q.prompt || "").trim(),
            options: isMcq ? cleanOptions.slice(0, 4) : [],
            correctIndex: isMcq
              ? Math.min(
                  Math.max(Number(q.correctIndex) || 0, 0),
                  Math.max(0, Math.min(4, cleanOptions.length) - 1)
                )
              : -1,
            modelAnswer: String(q.modelAnswer || "").trim(),
            explanation: String(q.explanation || "").trim(),
            shortcutMethod: String(q.shortcutMethod || "").trim(),
            examTip: String(q.examTip || "").trim(),
            topicTag: String(q.topicTag || "").trim(),
            points: Math.max(0.25, Number(q.points) || 1),
            difficultyTag: String(q.difficultyTag || difficulty).trim(),
          };
        });

      const computedTotalPoints = normalizedQuestions.reduce(
        (sum, q) => sum + q.points,
        0
      );

      res.json({
        title: parsed.title || `آزمون جامع ${topic || "درسی"}`,
        subject: parsed.subject || textbook || topic || "درس تخصصی",
        estimatedMinutes:
          Number(parsed.estimatedMinutes) ||
          Math.max(15, Math.round(normalizedQuestions.length * 2.5)),
        totalPoints: Number(computedTotalPoints.toFixed(2)),
        questions: normalizedQuestions,
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 3. Summarizer (خلاصه‌ساز)
  app.post("/api/ai/summarize", async (req, res) => {
    try {
      const {
        content,
        textbook,
        style = "خلاصه مفهومی ساختاریافته",
        academicLevel = "کارشناسی",
        images,
        imageBase64,
        imageMimeType,
      } = req.body as {
        content?: string;
        textbook?: string;
        style?: string;
        academicLevel?: string;
        images?: ImageInputPayload[];
        imageBase64?: string;
        imageMimeType?: string;
      };

      const hasImages =
        (Array.isArray(images) && images.length > 0) || Boolean(imageBase64);
      if (!content && !hasImages) {
        res
          .status(400)
          .json({ error: "لطفاً متن، مبحث یا تصویر جزوه را وارد کنید." });
        return;
      }

      const ai = getAiClient();
      const prompt = `محتوای زیر را برای تسلط کامل یک دانشجو در مقطع ${academicLevel} به صورت یک راهنمای جامع، دقیق و غیرسطحی خلاصه‌سازی و سازمان‌دهی کن (طوری که دانشجو تمام نکات کلیدی، اثبات‌های کوتاه، روش‌های حل متفاوت، شرط برقراری فرمول‌ها و دام‌های امتحانی را یک‌جا داشته باشد):
- سبک خلاصه‌سازی: ${style}
- کتاب مبنا / منبع: ${textbook || "منبع دانشگاهی مرتبط"}
- متن یا مبحث ورودی:
${content || "مطابق محتوای تصاویر ضمیمه‌شده"}

خروجی باید عمیق، دانشگاهی و کاملاً آموزشی باشد و شامل:
1. نمای کلی جامع و ساختار مبحث (executiveOverview)
2. ۵ تا ۶ بخش موضوعی کامل (sections)؛ در هر بخش بولت‌پوینت‌های تحلیلی (شامل مفاهیم دقیق، روش‌های مختلف حل یا تحلیل متن، مثال عددی یا شاهد مثال/بیت و نکته طلایی امتحانی در highlightNote) بیاور.
3. فهرست کامل اصطلاحات، مفاهیم محوری، آرایه‌ها/قواعد یا فرمول‌های کلیدی کل مبحث (keyFormulasAndTerms) (اگر درس فرمولی است با LaTeX بین $...$، و اگر درس عمومی/ادبیات/علوم انسانی است تعریف دقیق و شاهد مثال تمیز بدون علامت $).
4. فهرست دام‌های امتحانی و اشتباهات رایج این مبحث (examTraps) تا دانشجو قبل از امتحان مراقبشان باشد.
5. ۸ تا ۱۰ فلش‌کارت قوی و امتحانی برای مرور فعال.`;

      const response = await generateWithFallback(
        ai,
        buildParts(prompt, images, imageBase64, imageMimeType),
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              subject: { type: Type.STRING },
              readingMinutes: { type: Type.INTEGER },
              executiveOverview: { type: Type.STRING },
              sections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    heading: { type: Type.STRING },
                    bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                    highlightNote: { type: Type.STRING },
                  },
                  required: ["heading", "bullets"],
                },
              },
              keyFormulasAndTerms: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    term: { type: Type.STRING },
                    definitionOrFormula: { type: Type.STRING },
                  },
                  required: ["term", "definitionOrFormula"],
                },
              },
              examTraps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              flashcards: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    front: { type: Type.STRING },
                    back: { type: Type.STRING },
                  },
                  required: ["front", "back"],
                },
              },
            },
            required: [
              "title",
              "subject",
              "readingMinutes",
              "executiveOverview",
              "sections",
              "keyFormulasAndTerms",
              "examTraps",
              "flashcards",
            ],
          },
        }
      );

      res.json(safeParseJson(response.text));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // Safe SVG sanitizer for educational vector diagrams
  function sanitizeSvgMarkup(raw?: string): string {
    if (!raw || typeof raw !== "string") return "";
    const match = raw.match(/<svg[\s\S]*?<\/svg>/i);
    if (!match) return "";
    let svg = match[0]
      .replace(/<(script|foreignObject|iframe|object|embed|link|style|image)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
      .replace(/<(script|foreignObject|iframe|object|embed|link|style|image)\b[^>]*\/?>/gi, "")
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/(?:href|xlink:href)\s*=\s*(?:"[^"]*"|'[^']*')/gi, (attr) =>
        /^[^=]+=\s*["']\s*#/i.test(attr) ? attr : ""
      );
    if (!/\bviewBox\s*=/i.test(svg)) {
      svg = svg.replace(/<svg\b/i, '<svg viewBox="0 0 680 320"');
    }
    svg = svg.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
      const cleanedAttrs = attrs
        .replace(/\s+(?:width|height|style)\s*=\s*(?:"[^"]*"|'[^']*')/gi, "")
        .trim();
      return `<svg ${cleanedAttrs} xmlns="http://www.w3.org/2000/svg">`;
    });
    return svg;
  }

  // 4a. Textbook-Grade Lecture Note Blueprint (/api/ai/notes-outline)
  app.post("/api/ai/notes-outline", async (req, res) => {
    try {
      const {
        courseName,
        topic,
        textbook,
        depth = "جامع و تشریحی",
        academicLevel = "کارشناسی",
        extraInstructions,
        images,
        imageBase64,
        imageMimeType,
      } = req.body as {
        courseName?: string;
        topic?: string;
        textbook?: string;
        depth?: string;
        academicLevel?: string;
        extraInstructions?: string;
        images?: ImageInputPayload[];
        imageBase64?: string;
        imageMimeType?: string;
      };

      const hasImages =
        (Array.isArray(images) && images.length > 0) || Boolean(imageBase64);
      if (!topic && !hasImages) {
        res.status(400).json({
          error: "لطفاً عنوان مبحث یا تصاویر تخته/کتاب را وارد کنید.",
        });
        return;
      }

      const sectionCount =
        depth === "استاندارد کلاسی"
          ? 5
          : depth === "جمع‌بندی پیشرفته امتحانی"
          ? 6
          : 7;

      const ai = getAiClient();
      const prompt = `تو باید طرح کلان و ساختار یک **جزوه جامع، تالیفی و در سطح کتاب مرجع دانشگاهی (حداقل ۲۰ تا ۳۰ صفحه A4)** را برای مبحث زیر طراحی کنی:
- نام درس: ${courseName || "درس تخصصی دانشگاهی"}
- مبحث / فصل: ${topic || "مطابق تصاویر و جزوه‌های ضمیمه‌شده"}
- کتاب مبنا و فصل مرجع: ${textbook || "منابع معتبر دانشگاهی (مانند هالیدی، توماس، سادیکو و مراجع استاندارد)"}
- مقطع تحصیلی: ${academicLevel}
- سطح و ساختار درخواستی: ${depth}
${extraInstructions ? `- نکات و دستورالعمل تکمیلی دانشجو:\n${extraInstructions}` : ""}

الزامات طراحی طرح درس این جزوه ${sectionCount}-بخشی:
1. عنوان جامع (\`title\`), نام رسمی درس (\`courseName\`), مرجع کتاب/فصل (\`textbookRef\`) و برچسب جلسه/فصل (\`sessionLabel\`).
2. \`chapterPreface\`: پیش‌گفتار علمی و نقشه ذهنی جامع فصل (۲ تا ۳ پاراگراف کامل شامل جایگاه این فصل در کل درس، شهود فیزیکی/ریاضی/تخصصی، و اینکه پس از مطالعه این جزوه دقیقاً چه مسائلی را می‌توانیم حل کنیم).
3. \`prerequisitesReview\`: فهرست ۴ تا ۶ پیش‌نیاز و فرمول/مفهوم پایه‌ای که دانشجو باید پیش از ورود به فصل به خاطر بسپارد (همراه با فرمول‌های LaTeX در صورت نیاز).
4. \`learningObjectives\`: ۶ تا ۸ هدف یادگیری دقیق و قابل سنجش.
5. \`sectionPlans\`: دقیقاً **${sectionCount} بخش مستقل، عمیق و غیرتکراری** طوری طراحی شود که کل فصل از مفاهیم پایه، اثبات‌های کامل قضایا و استنتاج معادلات تا تحلیل‌های نموداری/هندسی، حالات حدی، روش‌های حل متنوع و مسائل ترکیبی سخت را تمام‌عیار پوشش دهد:
   - برای هر بخش مشخص کن:
     • \`sectionNumber\` (1 تا ${sectionCount})
     • \`heading\` (تیتر دقیق و علمی موضوع)
     • \`focusSummary\` (خلاصه ماموریت آموزشی بخش)
     • \`subtopics\` (۴ تا ۶ ریزسرفصل دقیق برای نگارش مشروح)
     • \`proofFocus\` (کدام قضیه، فرمول یا استنتاج کلیدی باید در این بخش به‌صورت کامل و گام‌به‌گام اثبات شود)
     • \`diagramTopic\` (توصیف دقیق شکل هندسی، نمودار جسم آزاد، نمودار تابع، دیاگرام مدار یا طرح‌واره فنی که باید با SVG برای این بخش کشیده شود)
     • \`examplesTargetCount\`: عدد **۳ یا ۴** (تا در مجموع حدود ۲۲ تا ۲۸ مثال حل‌شده کامل و درجه‌بندی‌شده در کل جزوه داشته باشیم).`;

      const response = await generateWithFallback(
        ai,
        buildParts(prompt, images, imageBase64, imageMimeType),
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              courseName: { type: Type.STRING },
              textbookRef: { type: Type.STRING },
              sessionLabel: { type: Type.STRING },
              chapterPreface: { type: Type.STRING },
              prerequisitesReview: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              learningObjectives: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              sectionPlans: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sectionNumber: { type: Type.INTEGER },
                    heading: { type: Type.STRING },
                    focusSummary: { type: Type.STRING },
                    subtopics: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    proofFocus: { type: Type.STRING },
                    diagramTopic: { type: Type.STRING },
                    examplesTargetCount: { type: Type.INTEGER },
                  },
                  required: [
                    "sectionNumber",
                    "heading",
                    "focusSummary",
                    "subtopics",
                    "proofFocus",
                    "diagramTopic",
                    "examplesTargetCount",
                  ],
                },
              },
            },
            required: [
              "title",
              "courseName",
              "textbookRef",
              "sessionLabel",
              "chapterPreface",
              "prerequisitesReview",
              "learningObjectives",
              "sectionPlans",
            ],
          },
        },
        DEFAULT_TEXT_MODEL,
        85000
      );

      const parsed = safeParseJson(response.text) as {
        title?: string;
        courseName?: string;
        textbookRef?: string;
        sessionLabel?: string;
        chapterPreface?: string;
        prerequisitesReview?: string[];
        learningObjectives?: string[];
        sectionPlans?: Array<{
          sectionNumber?: number;
          heading?: string;
          focusSummary?: string;
          subtopics?: string[];
          proofFocus?: string;
          diagramTopic?: string;
          examplesTargetCount?: number;
        }>;
      };

      const rawPlans = Array.isArray(parsed.sectionPlans)
        ? parsed.sectionPlans
        : [];
      const normalizedPlans = rawPlans.slice(0, 8).map((p, idx) => ({
        sectionNumber: idx + 1,
        heading: p.heading || `بخش ${idx + 1}`,
        focusSummary: p.focusSummary || "",
        subtopics: Array.isArray(p.subtopics) ? p.subtopics : [],
        proofFocus: p.proofFocus || "اثبات و استنتاج کامل روابط محوری بخش",
        diagramTopic: p.diagramTopic || "شکل و نمودار تحلیلی مفاهیم بخش",
        examplesTargetCount: Math.max(3, Math.min(4, Number(p.examplesTargetCount) || 3)),
      }));

      res.json({
        title: parsed.title || topic || "جزوه جامع دانشگاهی",
        courseName: parsed.courseName || courseName || "درس تخصصی",
        textbookRef: parsed.textbookRef || textbook || "منابع مرجع دانشگاهی",
        sessionLabel: parsed.sessionLabel || `جزوه جامع (${depth})`,
        chapterPreface: parsed.chapterPreface || "",
        prerequisitesReview: Array.isArray(parsed.prerequisitesReview)
          ? parsed.prerequisitesReview
          : [],
        learningObjectives: Array.isArray(parsed.learningObjectives)
          ? parsed.learningObjectives
          : [],
        sectionPlans: normalizedPlans,
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 4b. Deep Section Writer with Formal Proof, Technical Vector SVG Diagram, and Graded Examples
  app.post("/api/ai/notes-section", async (req, res) => {
    try {
      const {
        courseName,
        topic,
        textbook,
        depth = "جامع و تشریحی",
        academicLevel = "کارشناسی",
        extraInstructions,
        noteTitle,
        sectionPlan,
        allSectionHeadings = [],
        previousSectionsSummary = "",
        images,
        imageBase64,
        imageMimeType,
      } = req.body as {
        courseName?: string;
        topic?: string;
        textbook?: string;
        depth?: string;
        academicLevel?: string;
        extraInstructions?: string;
        noteTitle?: string;
        sectionPlan?: {
          sectionNumber: number;
          heading: string;
          focusSummary: string;
          subtopics: string[];
          proofFocus: string;
          diagramTopic: string;
          examplesTargetCount: number;
        };
        allSectionHeadings?: string[];
        previousSectionsSummary?: string;
        images?: ImageInputPayload[];
        imageBase64?: string;
        imageMimeType?: string;
      };

      if (!sectionPlan || !sectionPlan.heading) {
        res.status(400).json({ error: "مشخصات بخش جزوه ارسال نشده است." });
        return;
      }

      const exampleCount = Math.max(3, Math.min(4, Number(sectionPlan.examplesTargetCount) || 3));
      const ai = getAiClient();
      const prompt = `تو در حال نگارش **بخش ${sectionPlan.sectionNumber}** از یک جزوه مرجع و کتاب‌درسی جامع با عنوان «${noteTitle || topic}» هستی:
- درس: ${courseName || "درس تخصصی دانشگاهی"} | منبع: ${textbook || "کتب مرجع استاندارد"} | مقطع: ${academicLevel} | سطح: ${depth}
- سرفصل کل بخش‌های جزوه (برای پرهیز از تکرار): ${allSectionHeadings.join(" | ")}
${previousSectionsSummary ? `- خلاصه بخش‌های قبلی:\n${previousSectionsSummary}` : ""}
${extraInstructions ? `- تاکیدات دانشجو:\n${extraInstructions}` : ""}

ماموریت دقیق همین بخش (بخش ${sectionPlan.sectionNumber}: ${sectionPlan.heading}):
- هدف آموزشی بخش: ${sectionPlan.focusSummary}
- ریزسرفصل‌هایی که همه باید مفصل و کتابی تدریس شوند: ${(sectionPlan.subtopics || []).join("، ")}
- موضوع اثبات کامل و گام‌به‌گام: ${sectionPlan.proofFocus}
- موضوع شکل/نمودار فنی بخش: ${sectionPlan.diagramTopic}

الزامات سخت‌گیرانه علمی و نگارشی (این بخش باید در نسخه چاپی A4 حدود ۳.۵ تا ۴.۵ صفحه پرمحتوا و حرفه‌ای شود):
۱. **bodyMarkdown** (حداقل ۵۰۰ تا ۷۵۰ کلمه فارسیِ عمیق، دانشگاهی و ساختاریافته):
   - با زیرتیترهای دقیق \`###\` هر یک از ریزسرفصل‌ها را به‌طور کامل شرح بده (تفسیر مفهومی، شهود فیزیکی/ریاضی، شرایط مرزی و حالت‌های خاص، مقایسه مفاهیم و پیوند با فصل‌های دیگر).
   - فرمول‌های درون خط بین \`$ ... $\` و معادلات مستقل بین \`$$ ... $$\` باشند (هرگز کلمه فارسی داخل \`$\` یا \`\\text{...}\` نگذار!).
۲. **formalProof (اثبات یا استنتاج کامل و بی‌نقص)**:
   - \`proofTitle\`: عنوان رسمی قضیه/فرمول مورد اثبات
   - \`assumptions\`: فرضیات، دامنه تعریف و شرایط برقراری
   - \`steps\`: **۴ تا ۶ گام اثبات شفاف**؛ هر گام دارای \`stepTitle\`، \`explanation\` (توضیح دقیق چرایی این گام) و \`mathExpression\` (رابطه ریاضی بین \`$$...$$\`)
   - \`conclusion\`: نتیجه‌گیری نهایی اثبات و شرط استفاده در مسائل.
۳. **diagram (شکل هندسی، نمودار تابع یا طرح‌واره فنی با SVG برداری بسیار تمیز)**:
   - \`title\`: عنوان فارسی دقیق شکل (مثلاً «شکل ${sectionPlan.sectionNumber}-۱: نمودار جسم آزاد روی سطح شیب‌دار»)
   - \`caption\`: توضیح کامل و حرفه‌ای فارسی درباره شکل و معرفی تک‌تک نمادهای به‌کاررفته روی آن.
   - \`svgMarkup\`: یک کد کامل \`<svg viewBox="0 0 680 320" xmlns="http://www.w3.org/2000/svg">...</svg>\` بسیار خوش‌ساخت، علمی و تمیز:
     • پس‌زمینه سفید خالص: \`<rect x="0" y="0" width="680" height="320" rx="10" fill="#ffffff" />\`
     • استفاده از شبکه/خطوط کمکی ظریف (\`#e2e8f0\`)، محورها و اشکال اصلی با سرپیکان (\`<defs><marker id="arr-..." ...>\`) و رنگ‌های مهندسی: سرمه‌ای \`#0F4C81\`، آبی \`#0284C7\`، سبز \`#059669\`، قرمز \`#DC2626\`، کهربایی \`#D97706\` و خاکستری تیره \`#334155\`.
     • **قانون بسیار مهم خوانایی SVG**: برچسب‌های متنی داخل \`<text>\` را با نمادهای کوتاه علمی/ریاضی یا انگلیسی بنویس (مثل \`x\`, \`y\`, \`t\`, \`v₀\`, \`a\`, \`θ\`, \`mg\`, \`F_N\`, \`f_s\`, \`R\`, \`L\`, \`C\`, \`A\`, \`B\`, \`0\`, \`π\`) با فونت \`font-family="sans-serif"\` و \`font-size="13"\` و \`font-weight="600"\` و فاصله کافی از خطوط تا **هیچ برچسبی روی خط یا برچسب دیگر نیفتد**! (توضیح فارسیِ هر نماد را در \`caption\` بیاور).
     • هرگز \`<script>\` یا \`<style>\` یا \`<foreignObject>\` داخل SVG نگذار.
۴. **keyFormulas**: آرایه‌ای شامل **۲ تا ۴ فرمول یا قضیه کلیدی** همین بخش؛ هر مورد شامل \`name\`، \`formulaLatex\` (با \`$$...$$\`) و \`variablesAndConditions\` (تعریف دقیق تک‌تک متغیرها، یکاهای SI و محدودیت‌های فرمول).
۵. **workedExamples**: دقیقاً **${exampleCount} مثال و نمونه سوال حل‌شده کامل و درجه‌بندی‌شده** (به‌ترتیب سطح: ۱. «پایه و مفهومی»، ۲. «استاندارد امتحانی»، ۳. «چالشی و ترکیبی»${exampleCount >= 4 ? "، ۴. «تطبیقی / تست کنکوری»" : ""}):
   - هر مثال شامل: \`title\`، \`difficulty\`، \`problem\` (صورت سوال کامل و دقیق)، \`givenAndStrategy\` (داده‌های مسئله و نقشه راه حل)، \`solution\` (حل مرحله‌به‌مرحله کاملاً تشریحی بدون جا انداختن حتی یک مرحله محاسبه یا جبر)، \`alternativeMethod\` (روش حل دوم یا میانبر تستی در صورت وجود) و \`verificationOrTakeaway\` (بررسی ابعادی یا جمع‌بندی سریع).
۶. **commonMistake** (اشتباه رایج و دام امتحانی مشخص این بخش) و **examTip** (توصیه راهبردی استاد برای جلسه امتحان).`;

      const response = await generateWithFallback(
        ai,
        buildParts(prompt, images, imageBase64, imageMimeType),
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              heading: { type: Type.STRING },
              bodyMarkdown: { type: Type.STRING },
              formalProof: {
                type: Type.OBJECT,
                properties: {
                  proofTitle: { type: Type.STRING },
                  assumptions: { type: Type.STRING },
                  steps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        stepTitle: { type: Type.STRING },
                        explanation: { type: Type.STRING },
                        mathExpression: { type: Type.STRING },
                      },
                      required: ["stepTitle", "explanation"],
                    },
                  },
                  conclusion: { type: Type.STRING },
                },
                required: ["proofTitle", "assumptions", "steps", "conclusion"],
              },
              diagram: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  caption: { type: Type.STRING },
                  svgMarkup: { type: Type.STRING },
                },
                required: ["title", "caption", "svgMarkup"],
              },
              keyFormulas: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    formulaLatex: { type: Type.STRING },
                    variablesAndConditions: { type: Type.STRING },
                  },
                  required: ["name", "formulaLatex", "variablesAndConditions"],
                },
              },
              workedExamples: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    difficulty: { type: Type.STRING },
                    problem: { type: Type.STRING },
                    givenAndStrategy: { type: Type.STRING },
                    solution: { type: Type.STRING },
                    alternativeMethod: { type: Type.STRING },
                    verificationOrTakeaway: { type: Type.STRING },
                  },
                  required: ["title", "difficulty", "problem", "solution"],
                },
              },
              commonMistake: { type: Type.STRING },
              examTip: { type: Type.STRING },
            },
            required: [
              "heading",
              "bodyMarkdown",
              "formalProof",
              "diagram",
              "keyFormulas",
              "workedExamples",
              "commonMistake",
              "examTip",
            ],
          },
        },
        DEFAULT_TEXT_MODEL,
        110000
      );

      const parsed = safeParseJson(response.text) as {
        heading?: string;
        bodyMarkdown?: string;
        formalProof?: {
          proofTitle?: string;
          assumptions?: string;
          steps?: Array<{
            stepTitle?: string;
            explanation?: string;
            mathExpression?: string;
          }>;
          conclusion?: string;
        };
        diagram?: {
          title?: string;
          caption?: string;
          svgMarkup?: string;
        };
        keyFormulas?: Array<{
          name?: string;
          formulaLatex?: string;
          variablesAndConditions?: string;
        }>;
        workedExamples?: Array<{
          title?: string;
          difficulty?: string;
          problem?: string;
          givenAndStrategy?: string;
          solution?: string;
          alternativeMethod?: string;
          verificationOrTakeaway?: string;
        }>;
        commonMistake?: string;
        examTip?: string;
      };

      const cleanedSvg = sanitizeSvgMarkup(parsed.diagram?.svgMarkup);

      res.json({
        heading: parsed.heading || sectionPlan.heading,
        bodyMarkdown: parsed.bodyMarkdown || "",
        formalProof: parsed.formalProof?.steps?.length
          ? {
              proofTitle: parsed.formalProof.proofTitle || sectionPlan.proofFocus,
              assumptions: parsed.formalProof.assumptions || "",
              steps: parsed.formalProof.steps,
              conclusion: parsed.formalProof.conclusion || "",
            }
          : undefined,
        diagram:
          cleanedSvg && parsed.diagram
            ? {
                title: parsed.diagram.title || `شکل ${sectionPlan.sectionNumber}-۱`,
                caption: parsed.diagram.caption || "",
                svgMarkup: cleanedSvg,
              }
            : undefined,
        keyFormulas: Array.isArray(parsed.keyFormulas) ? parsed.keyFormulas : [],
        workedExamples: Array.isArray(parsed.workedExamples)
          ? parsed.workedExamples
          : [],
        commonMistake: parsed.commonMistake || "",
        examTip: parsed.examTip || "",
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 4c. Textbook Appendix: Formula Sheet, Mastery Checklist, and 10 Graded Exercises with Answer Key
  app.post("/api/ai/notes-appendix", async (req, res) => {
    try {
      const {
        courseName,
        topic,
        textbook,
        academicLevel = "کارشناسی",
        sectionHeadings = [],
        extraInstructions,
      } = req.body as {
        courseName?: string;
        topic?: string;
        textbook?: string;
        academicLevel?: string;
        sectionHeadings?: string[];
        extraInstructions?: string;
      };

      const ai = getAiClient();
      const prompt = `بخش پایانی و مرجع سریع یک جزوه مرجع دانشگاهی برای مبحث زیر را تدوین کن:
- درس: ${courseName || "درس تخصصی"} | مبحث: ${topic || "کل فصل"} | کتاب مبنا: ${textbook || "کتب مرجع دانشگاهی"} | مقطع: ${academicLevel}
- بخش‌های تدریس‌شده: ${sectionHeadings.join(" | ")}
${extraInstructions ? `- نکات تکمیلی:\n${extraInstructions}` : ""}

محتوای مورد نیاز:
1. \`formulaSheet\`: جدول/فهرست طلایی **۶ تا ۱۰ فرمول، قضیه یا قانون کلیدی کل فصل** برای مرور شب امتحان (با \`name\`, \`formulaLatex\` با \`$$...$$\`, و \`variablesAndConditions\` شامل یکاها و شرط کاربرد).
2. \`summaryChecklist\`: ۸ تا ۱۰ بند چک‌لیست تسلط قبل از امتحان (دانشجو دقیقاً چه مهارت‌هایی باید بلد باشد).
3. \`recommendedExercises\`: دقیقاً **۱۰ تمرین و نمونه سوال پیشنهادی درجه‌بندی‌شده** (از ساده تا امتحانی/چالشی سطح بالا)، طوری که هر تمرین دارای:
   - \`problem\`: صورت کامل مسئله با داده‌های دقیق
   - \`difficulty\`: «پایه» یا «متوسط / امتحانی» یا «چالشی»
   - \`hint\`: راهنمای کوتاه شروع حل
   - \`finalAnswer\`: پاسخ نهایی و کلید کوتاه حل برای خودآزمایی دانشجو.`;

      const response = await generateWithFallback(
        ai,
        prompt,
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              formulaSheet: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    formulaLatex: { type: Type.STRING },
                    variablesAndConditions: { type: Type.STRING },
                  },
                  required: ["name", "formulaLatex", "variablesAndConditions"],
                },
              },
              summaryChecklist: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recommendedExercises: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    problem: { type: Type.STRING },
                    difficulty: { type: Type.STRING },
                    hint: { type: Type.STRING },
                    finalAnswer: { type: Type.STRING },
                  },
                  required: ["problem", "difficulty", "hint", "finalAnswer"],
                },
              },
            },
            required: [
              "formulaSheet",
              "summaryChecklist",
              "recommendedExercises",
            ],
          },
        },
        DEFAULT_TEXT_MODEL,
        85000
      );

      res.json(safeParseJson(response.text));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 4. Lecture Note Builder (Legacy single-shot fallback /api/ai/notes)
  app.post("/api/ai/notes", async (req, res) => {
    try {
      const {
        courseName,
        topic,
        textbook,
        depth = "جامع و تشریحی",
        academicLevel = "کارشناسی",
        extraInstructions,
        images,
        imageBase64,
        imageMimeType,
      } = req.body as {
        courseName?: string;
        topic?: string;
        textbook?: string;
        depth?: string;
        academicLevel?: string;
        extraInstructions?: string;
        images?: ImageInputPayload[];
        imageBase64?: string;
        imageMimeType?: string;
      };

      const hasImages =
        (Array.isArray(images) && images.length > 0) || Boolean(imageBase64);
      if (!topic && !hasImages) {
        res.status(400).json({
          error: "لطفاً عنوان مبحث یا تصاویر تخته/کتاب را وارد کنید.",
        });
        return;
      }

      const ai = getAiClient();
      const prompt = `یک جزوه دانشگاهی جامع، بسیار دقیق، تمیز و در سطح کتاب مرجع تدوین کن که کاملاً جای خالی کلاس درس و استاد را پر کند:
- نام درس: ${courseName || "درس تخصصی"}
- مبحث / جلسه: ${topic || "مطابق تصاویر ضمیمه‌شده"}
- کتاب مبنا و فصل مرجع: ${textbook || "منابع دانشگاهی معتبر"}
- مقطع تحصیلی: ${academicLevel}
- سطح جزئیات جزوه: ${depth}
${extraInstructions ? `- نکات، متن جزوه و دستورالعمل اضافی دانشجو:\n${extraInstructions}` : ""}

الزامات علمی و آموزشی جزوه:
- جزوه را در ۶ بخش منظم، عمیق و کامل تدوین کن تا هیچ زیرمبحث یا تیپ سوال مهمی از قلم نیفتد.
- در هر بخش:
  1. توضیح مفهومی و شهودی دقیق به همراه اثبات گام‌به‌گام فرمول‌ها و معرفی روش‌های حل مختلف (با Markdown و LaTeX بین $...$ و $$...$$).
  2. قاعده، اصل یا فرمول کلیدی بخش در keyFormulaLatex.
  3. **۳ مثال حل‌شده کامل و متنوع (workedExamples)** از پایه تا امتحانی همراه با روش حل دوم در \`alternativeMethod\`.
  4. یک اشتباه رایج و دام امتحانی بخش (commonMistake) و یک پیشنهاد استاد (examTip).
- در پایان یک چک‌لیست کامل جمع‌بندی و ۸ تمرین پیشنهادی درجه‌بندی‌شده اضافه کن.`;

      const response = await generateWithFallback(
        ai,
        buildParts(prompt, images, imageBase64, imageMimeType),
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              courseName: { type: Type.STRING },
              textbookRef: { type: Type.STRING },
              sessionLabel: { type: Type.STRING },
              learningObjectives: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              sections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    heading: { type: Type.STRING },
                    bodyMarkdown: { type: Type.STRING },
                    keyFormulaLatex: { type: Type.STRING },
                    workedExamples: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          problem: { type: Type.STRING },
                          solution: { type: Type.STRING },
                          alternativeMethod: { type: Type.STRING },
                        },
                        required: ["problem", "solution"],
                      },
                    },
                    commonMistake: { type: Type.STRING },
                    examTip: { type: Type.STRING },
                  },
                  required: ["heading", "bodyMarkdown", "workedExamples"],
                },
              },
              summaryChecklist: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recommendedExercises: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              "title",
              "courseName",
              "textbookRef",
              "sessionLabel",
              "learningObjectives",
              "sections",
              "summaryChecklist",
              "recommendedExercises",
            ],
          },
        }
      );

      res.json(safeParseJson(response.text));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 5. Problem Solver (حل گام‌به‌گام مسائل)
  app.post("/api/ai/solve", async (req, res) => {
    try {
      const {
        problemText,
        courseHint,
        academicLevel = "کارشناسی",
        images,
        imageBase64,
        imageMimeType,
      } = req.body as {
        problemText?: string;
        courseHint?: string;
        academicLevel?: string;
        images?: ImageInputPayload[];
        imageBase64?: string;
        imageMimeType?: string;
      };

      const hasImages =
        (Array.isArray(images) && images.length > 0) || Boolean(imageBase64);
      if (!problemText && !hasImages) {
        res.status(400).json({
          error: "لطفاً صورت مسئله را بنویسید یا عکس آن را بارگذاری کنید.",
        });
        return;
      }

      const ai = getAiClient();
      const prompt = `این مسئله/سوال دانشگاهی را با دقت و به صورت گام‌به‌گام حل کن:
- درس مرتبط: ${courseHint || "تشخیص خودکار از صورت مسئله"}
- مقطع: ${academicLevel}
- صورت مسئله: ${problemText || "مطابق تصاویر ضمیمه‌شده (ابتدا متن مسئله را دقیق از تصویر استخراج کن)"}

در پاسخ:
1. صورت مسئله یا سوال (در هر رشته‌ای: ریاضی، مهندسی، پزشکی یا تمام دروس عمومی و علوم انسانی مثل تحلیل شبهات و براهین اندیشه اسلامی، تحلیل رویدادها و علل انقلاب اسلامی، سوالات زبان عمومی، تحلیل بیت و نثر ادبی، مباحث اخلاق و دانش خانواده، یا پرونده حقوقی و منطقی) را بازنویسی تمیز کن و داده‌ها/اجزای کلیدی سوال را لیست کن.
2. راهبرد حل و اصل یا قاعده علمی/تاریخی/اعتقادی/ادبی/حقوقی حاکم را توضیح بده.
3. حل یا تحلیل را به گام‌های شماره‌دار (steps) بشکن؛ هر گام دارای عنوان و توضیح علت انجام آن گام باشد. اگر گام محاسباتی یا فرمولی است، عبارت ریاضی LaTeX را در \`mathExpression\` بنویس؛ اگر سوال متنی/عمومی/انسانی است \`mathExpression\` را خالی بگذار یا مقایسه/شاهد متنی کلیدی را بدون علامت $ بنویس.
4. اگر روش حل یا تحلیل دوم/متفاوتی وجود دارد (مثل روش نموداری/ابعادی در فیزیک، مقایسه دیدگاه عقلی در برابر نقلی، تحلیل بافت در برابر ساختار گرامری زبان، یا تطبیق زمانی رویدادهای تاریخی)، آن را در \`alternativeMethod\` توضیح بده و در \`professorRecommendation\` پیشنهاد کن سر جلسه امتحان کدام روش سریع‌تر و مطمئن‌تر است.
5. پاسخ نهایی دقیق، اشتباهات رایج و دام‌های سوال (commonPitfall) و روش راستی‌آزمایی جواب را بنویس.`;

      const response = await generateWithFallback(
        ai,
        buildParts(prompt, images, imageBase64, imageMimeType),
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              restatedProblem: { type: Type.STRING },
              givenData: { type: Type.ARRAY, items: { type: Type.STRING } },
              strategyOverview: { type: Type.STRING },
              steps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stepNumber: { type: Type.INTEGER },
                    title: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    mathExpression: { type: Type.STRING },
                  },
                  required: ["stepNumber", "title", "explanation"],
                },
              },
              finalAnswer: { type: Type.STRING },
              alternativeMethod: {
                type: Type.OBJECT,
                properties: {
                  methodTitle: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                },
                required: ["methodTitle", "explanation"],
              },
              professorRecommendation: { type: Type.STRING },
              commonPitfall: { type: Type.STRING },
              verificationNote: { type: Type.STRING },
            },
            required: [
              "title",
              "restatedProblem",
              "givenData",
              "strategyOverview",
              "steps",
              "finalAnswer",
              "commonPitfall",
              "verificationNote",
            ],
          },
        }
      );

      res.json(safeParseJson(response.text));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 5b. Follow-up question on solved problem
  app.post("/api/ai/solve-followup", async (req, res) => {
    try {
      const { problemContext, followUpQuestion } = req.body as {
        problemContext?: string;
        followUpQuestion?: string;
      };
      if (!followUpQuestion) {
        res.status(400).json({ error: "سوال تکمیلی وارد نشده است." });
        return;
      }

      const ai = getAiClient();
      const response = await generateWithFallback(
        ai,
        `در ادامه حل این مسئله:
${problemContext}

سوال تکمیلی دانشجو:
${followUpQuestion}

با دقت، حوصله و به زبان فارسی دانشگاهی (همراه با فرمول‌های LaTeX در صورت نیاز) فقط همین ابهام دانشجو را رفع کن.`,
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        }
      );

      res.json({ answer: (response.text ?? "").trim() });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 6a-1. Masterclass 60-90 Min Syllabus Outline Generator
  app.post("/api/ai/podcast-outline", async (req, res) => {
    try {
      const {
        topic,
        textbook,
        format = "dialogue",
        sourceMode = "textbook",
        studentSourceText = "",
        academicLevel = "کارشناسی",
        targetDurationMin = 90,
        internationalSourceStyle = "global_mix",
        images,
        imageBase64,
        imageMimeType,
      } = req.body as {
        topic?: string;
        textbook?: string;
        format?: "dialogue" | "lecture";
        sourceMode?: "textbook" | "student_sources";
        studentSourceText?: string;
        academicLevel?: string;
        targetDurationMin?: number;
        internationalSourceStyle?: string;
        images?: ImageInputPayload[];
        imageBase64?: string;
        imageMimeType?: string;
      };

      const hasImages =
        (Array.isArray(images) && images.length > 0) || Boolean(imageBase64);
      if (!topic && !studentSourceText && !hasImages) {
        res.status(400).json({
          error:
            "لطفاً مبحث تدریس، متن جزوه خودتان یا عکس‌های جزوه/کتاب را وارد کنید.",
        });
        return;
      }

      const safeDuration = Number(targetDurationMin) <= 65 ? 60 : 90;
      const partsCount = safeDuration <= 65 ? 5 : 6;
      const avgPartMin = Math.round(safeDuration / partsCount);

      const ai = getAiClient();
      const internationalGuide = buildInternationalSourceGuide(
        internationalSourceStyle
      );
      const studentSourceInstruction =
        sourceMode === "student_sources" || hasImages || studentSourceText
          ? `\nتاکید ویژه بر منابع دانشجو: تمام تصاویر جزوه/اسلاید/کتاب و متن ارسالی زیر را بررسی کن و سرفصل بخش‌ها را دقیقاً متناسب با همین منابع به همراه تکمیل جاهای گنگ طراحی کن.
${studentSourceText ? `\nمتن جزوه دانشجو:\n"""\n${studentSourceText.slice(0, 12000)}\n"""\n` : ""}`
          : "";

      const prompt = `طرح درس و نقشه راه یک دوره کامل پادکست-محور دانشگاهی (${safeDuration} دقیقه واقعی تدریس جامع در ${partsCount} بخش پیوسته) را برای موضوع زیر طراحی کن:
- مبحث / فصل کامل: ${topic || "بر اساس جزوه‌ها و منابع ارسالی دانشجو"}
- کتاب مبنا / مرجع: ${textbook || "منابع دانشگاهی مرتبط و جزوه دانشجو"}
- مقطع تحصیلی: ${academicLevel}
- سبک اجرا: ${format === "dialogue" ? "گفت‌وگوی استاد و دانشجو" : "تدریس تک‌نفره استاد"}
${studentSourceInstruction}
${internationalGuide}

الزامات طراحی این دوره ${safeDuration} دقیقه‌ای (دقیقاً ${partsCount} بخش):
هر بخش قرار است حدود ${avgPartMin} تا ${avgPartMin + 2} دقیقه تدریس عمیق، بدون عجله و تخته-محور باشد. بنابراین کل فصل را با منطق کلاس استاد واقعی به ${partsCount} بخشِ غیرتکراری و پیوسته تقسیم کن:
- بخش ۱: شهود عمیق مفهومی، مبانی، تعاریف پایه و پیش‌نیازها همراه با ۲ مثال پایه‌ای شفاف
- بخش ۲: اثبات کامل فرمول‌ها یا استدلال‌های محوری فصل روی تخته سیاه همراه با ۲ تا ۳ مثال تحلیلی
- بخش ۳: حل مثال‌های متنوع و تیپ‌های استاندارد امتحانی (۳ تا ۴ مثال کامل گام‌به‌گام متناسب با سختی درس)
- بخش ۴: روش‌های حل متفاوت، میانبرهای مفهومی و حل مسائل چالشی و ترکیبی سطح بالا (۳ تا ۴ مثال با مقایسه دو روش حل)
- بخش ۵: نکات تستی طلایی، سرعت‌بخش‌های امتحانی/کنکوری، تکنیک‌های حذف گزینه، دام‌های طراحان و اشتباهات رایج با مثال‌های دام‌دار
${partsCount === 6 ? "- بخش ۶: مسائل جامع، مرور سریع نقشه انتخاب فرمول/استدلال، پرسش‌وپاسخ جمع‌بندی و آمادگی نهایی امتحان (همراه با ۲ تا ۳ مثال ترکیبی نهایی)" : ""}

نکته حیاتی: عنوان هر بخش (\`title\`) حتماً باید **موضوع‌محور و مختص همین فصل/درس** باشد (نه تیتر کلی مثل «مبانی پایه»؛ مثلاً بنویس «بخش ۱: شهود سرعت و شتاب، تحلیل نمودار مکان-زمان و معادلات پایه حرکت»). این ساختار را دقیقاً متناسب با ماهیت واقعی درس (${topic || "منابع ارسالی"}) — چه مهندسی/ریاضی/فیزیک و چه دروس عمومی و علوم انسانی — شخصی‌سازی کن تا هیچ زیرمبحث مهمی جا نماند و در کل دوره بین ۱۶ تا ۲۴ مثال حل‌شده، روش‌های متنوع حل و انبوه نکات تستی پوشش داده شود.`;

      const response = await generateWithFallback(
        ai,
        buildParts(prompt, images, imageBase64, imageMimeType),
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              podcastTitle: { type: Type.STRING },
              textbookRef: { type: Type.STRING },
              overview: { type: Type.STRING },
              parts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    partNumber: { type: Type.INTEGER },
                    title: { type: Type.STRING },
                    focusGoal: { type: Type.STRING },
                    targetMinutes: { type: Type.NUMBER },
                    examplesTargetCount: { type: Type.INTEGER },
                    subtopics: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    testTipFocus: { type: Type.STRING },
                  },
                  required: [
                    "partNumber",
                    "title",
                    "focusGoal",
                    "targetMinutes",
                    "examplesTargetCount",
                    "subtopics",
                    "testTipFocus",
                  ],
                },
              },
            },
            required: ["podcastTitle", "textbookRef", "overview", "parts"],
          },
        }
      );

      const parsed = safeParseJson(response.text) as {
        podcastTitle?: string;
        textbookRef?: string;
        overview?: string;
        parts?: Array<{
          partNumber?: number;
          title?: string;
          focusGoal?: string;
          targetMinutes?: number;
          examplesTargetCount?: number;
          subtopics?: string[];
          testTipFocus?: string;
        }>;
      };

      const rawParts = Array.isArray(parsed.parts) ? parsed.parts : [];
      const normalizedParts = rawParts.slice(0, 7).map((p, idx) => ({
        partNumber: idx + 1,
        title: p.title || `بخش ${idx + 1}`,
        focusGoal: p.focusGoal || "تدریس مفهومی و حل مثال",
        targetMinutes: Math.max(11, Math.min(18, Number(p.targetMinutes) || avgPartMin)),
        examplesTargetCount: Math.max(2, Math.min(5, Number(p.examplesTargetCount) || 3)),
        subtopics: Array.isArray(p.subtopics) ? p.subtopics : [],
        testTipFocus: p.testTipFocus || "نکات تستی و دام‌های طراحان سوال",
      }));

      res.json({
        podcastTitle: parsed.podcastTitle || topic || "دوره کامل تدریس استاد",
        textbookRef: parsed.textbookRef || textbook || "منابع دانشگاهی مرتبط",
        overview: parsed.overview || "",
        targetDurationMin: safeDuration,
        parts: normalizedParts,
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 6a-2. Deep Multi-Part Script Generator (~12-16 minutes per part -> 60-90 min total)
  app.post("/api/ai/podcast-part", async (req, res) => {
    try {
      const {
        topic,
        textbook,
        format = "dialogue",
        sourceMode = "textbook",
        studentSourceText = "",
        academicLevel = "کارشناسی",
        internationalSourceStyle = "global_mix",
        podcastTitle = "",
        partPlan,
        allPartsSummary = [],
        previousCoveredSummary = "",
        images,
        imageBase64,
        imageMimeType,
      } = req.body as {
        topic?: string;
        textbook?: string;
        format?: "dialogue" | "lecture";
        sourceMode?: "textbook" | "student_sources";
        studentSourceText?: string;
        academicLevel?: string;
        internationalSourceStyle?: string;
        podcastTitle?: string;
        partPlan?: {
          partNumber: number;
          title: string;
          focusGoal: string;
          targetMinutes: number;
          examplesTargetCount: number;
          subtopics: string[];
          testTipFocus: string;
        };
        allPartsSummary?: Array<{ partNumber: number; title: string }>;
        previousCoveredSummary?: string;
        images?: ImageInputPayload[];
        imageBase64?: string;
        imageMimeType?: string;
      };

      if (!partPlan || !partPlan.title) {
        res.status(400).json({ error: "طرح بخش تدریس ارسال نشده است." });
        return;
      }

      const ai = getAiClient();
      const hasImages =
        (Array.isArray(images) && images.length > 0) || Boolean(imageBase64);

      const speakerGuide =
        format === "dialogue"
          ? `فرمت اجرا: گفت‌وگوی زنده، عمیق و صمیمی استاد و دانشجو با کلیدهای دقیق:
  - speaker = "Professor" و displayName = "استاد" (فقط واژه «استاد»؛ هرگز اسم شخص نگذار).
  - speaker = "Student" و displayName = "دانشجو" (فقط واژه «دانشجو»؛ هرگز اسم شخص نگذار).
  تعداد نوبت‌ها (segments): دقیقاً **۱۰ تا ۱۴ نوبت** مفصل و پرمحتوا. هر نوبت «استاد» باید تدریس عمیق، شمرده و تشریحی (**حدود ۸۰ تا ۱۲۵ کلمه فارسی** با بیان دقیق محاسبات و استدلال‌ها) باشد و نوبت‌های «دانشجو» پرسش‌های هوشمندانه، رفع ابهام، پرسیدن درباره اشتباهات رایج یا مقایسه روش حل دوم باشند تا مجموع کلمات گفتار این بخش به حدود **۹۰۰ تا ۱۳۰۰ کلمه فارسی (معادل ۸ تا ۱۱ دقیقه صوت واقعی)** برسد.`
          : `فرمت اجرا: تدریس تک‌نفره استاد با کلید دقیق speaker = "Professor" و displayName = "استاد" (فقط واژه «استاد»).
  تعداد بخش‌های گفتار (segments): دقیقاً **۱۰ تا ۱۳ بخش گفتاری مفصل و پیوسته** (هر بخش **حدود ۸۵ تا ۱۲۵ کلمه فارسی** بدون حذف مراحل استدلال یا محاسبه) تا مجموع کلمات گفتار این بخش به حدود **۹۰۰ تا ۱۳۰۰ کلمه فارسی (معادل ۸ تا ۱۱ دقیقه صوت واقعی)** برسد.`;

      const internationalGuide = buildInternationalSourceGuide(
        internationalSourceStyle
      );

      const studentSourceInstruction =
        sourceMode === "student_sources" || hasImages || studentSourceText
          ? `\nتاکید بر منابع دانشجو: بخش‌هایی از جزوه/عکس‌های ارسالی مربوط به «${partPlan.title}» را دقیقاً مبنا قرار بده و جاهای ناقص را تکمیل کن.
${studentSourceText ? `\nمتن منبع دانشجو:\n"""\n${studentSourceText.slice(0, 10000)}\n"""\n` : ""}`
          : "";

      const syllabusContext =
        allPartsSummary.length > 0
          ? allPartsSummary.map((p) => `بخش ${p.partNumber}: ${p.title}`).join(" | ")
          : "";

      const prompt = `تو اکنون در حال تدریس **بخش ${partPlan.partNumber}** از دوره جامع و یکپارچه «${podcastTitle || topic}» (مبحث: ${topic || "جزوه دانشجو"} | منبع: ${textbook || "منبع دانشگاهی"} | مقطع: ${academicLevel}) هستی.

نقشه کل دوره برای هماهنگی و عدم تکرار:
${syllabusContext}

${previousCoveredSummary ? `مباحث تدریس‌شده در بخش‌های قبل (تکرار نکن، به آن‌ها ارجاع بده و ادامه بده):\n${previousCoveredSummary}\n` : "این بخش آغاز کلاس است؛ با یک مقدمه حرفه‌ای و انگیزه‌بخش شروع کن و بلافاصله وارد عمق تدریس شو."}

ماموریت دقیق همین بخش (بخش ${partPlan.partNumber}: ${partPlan.title}):
- هدف آموزشی بخش: ${partPlan.focusGoal}
- ریزسرفصل‌هایی که حتماً باید کامل تدریس شوند: ${(partPlan.subtopics || []).join("، ")}
- تعداد مثال و نمونه سوال حل‌شده در همین بخش: حداقل **${partPlan.examplesTargetCount || 3} مثال/نمونه سوال کامل روی تخته** (هر مثال با تحلیل صورت سوال، نوشتن داده‌ها، حل مرحله‌به‌مرحله، و بررسی پاسخ!)
- تمرکز نکات تستی و میانبرهای همین بخش: ${partPlan.testTipFocus}
${studentSourceInstruction}
${internationalGuide}
${speakerGuide}

الزامات کیفیتی غیرقابل چشم‌پوشی در این بخش:
۱. **زمان واقعی تدریس (۹ تا ۱۲ دقیقه صوت همین بخش)**: هرگز پاسخ کوتاه و تیتروار نده! استاد باید مثل بهترین مدرس کلاس درس، مفهوم را باز کند، مثال عددی/عینی بزند، روی تخته بنویسد، مکث ذهنی بدهد و چرایی هر مرحله را بگوید.
۲. **مثال‌های متعدد + روش‌های حل متفاوت**: در حل مثال‌ها، علاوه بر روش اصلی کتاب/کلاس، در مثال‌های کلیدی نشان بده چطور با **روش دوم** (مثلاً روش نموداری، تحلیل ابعادی، تخمین سریع، یا روش تحلیلی/مقایسه‌ای در دروس عمومی) هم به جواب می‌رسیم و در امتحان کدام روش سریع‌تر و کم‌خطاتر است.
۳. **نکات تستی، سرعت‌بخش‌ها و دام‌های طراحان سوال**: حتماً نکات تستی طلایی (\`testTips\`)، تکنیک‌های حذف گزینه و دام‌های رایج طراحان (\`commonMistakesAndTraps\`) را هم وسط تدریس استاد/دانشجو باز کن و هم در آرایه‌های خروجی بنویس.
۴. **هماهنگی کامل گفتار با تخته سیاه زنده (\`boardStep\`)**:
   - در گفتار صوتی (\`text\`)، فرمول‌ها را به فارسی روان بخوان تا تلفظ موتور TTS طبیعی و دلنشین باشد (بدون علامت \`$\` یا علائم Markdown در متن گفتار!).
   - برای هر نوبت در \`boardStep\`:
     • \`stepTitle\`: یکی از پیشوندهای دقیق «مفهوم و قاعده · ...»، «اثبات و استدلال · ...»، «مثال حل‌شده · ...»، «روش دوم و میانبر · ...»، «نکته تستی طلایی · ...» یا «دام امتحانی · ...»
     • \`equations\`: در دروس فنی/ریاضی/مهندسی معادلات LaTeX بین \`$$...$$\` (فقط نماد لاتین/یونانی، هرگز واژه فارسی داخل \`$...$\` یا \`\\text{...}\` نگذار!)؛ در دروس عمومی/انسانی نکات، خطوط زمانی و مقایسه‌ها را با Markdown فارسی تمیز بنویس.
     • \`derivationNote\`: صورت کامل مثال یا تحلیل تکمیلی زیر تخته.
۵. در آرایه‌های مکمل این بخش بیاور:
   - \`boardEquations\`: ۴ تا ۷ فرمول یا نکته کلیدی محوری این بخش
   - \`keyTakeaways\`: ۴ تا ۶ جمع‌بندی آموزشی و پیشنهاد استاد برای این بخش
   - \`testTips\`: ۳ تا ۵ نکته تستی ناب، سرعت‌بخش امتحانی و تکنیک حذف گزینه مخصوص این بخش
   - \`alternativeMethodsGuide\`: ۲ تا ۳ روش حل/تحلیل متفاوت مرتبط با این بخش همراه با \`whenToUse\`
   - \`commonMistakesAndTraps\`: ۲ تا ۴ دام امتحانی و اشتباه رایج همراه با \`correction\`
   - \`chapterQuiz\`: ۲ تا ۳ تست استاندارد و نکته‌دار برای ارزیابی همین بخش
   - \`practiceProblems\`: ۲ تا ۳ تمرین تکمیلی درجه‌بندی‌شده با راهنما و پاسخ نهایی`;

      await withJsonKeepAlive(res, async () => {
        const response = await generateWithFallback(
        ai,
        buildParts(prompt, images, imageBase64, imageMimeType),
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              chapterNumber: { type: Type.INTEGER },
              title: { type: Type.STRING },
              partGoal: { type: Type.STRING },
              durationEstimateMin: { type: Type.NUMBER },
              keyTakeaways: { type: Type.ARRAY, items: { type: Type.STRING } },
              boardEquations: { type: Type.ARRAY, items: { type: Type.STRING } },
              testTips: { type: Type.ARRAY, items: { type: Type.STRING } },
              segments: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    speaker: { type: Type.STRING },
                    displayName: { type: Type.STRING },
                    text: { type: Type.STRING },
                    emotionStyle: { type: Type.STRING },
                    boardStep: {
                      type: Type.OBJECT,
                      properties: {
                        stepTitle: { type: Type.STRING },
                        equations: { type: Type.ARRAY, items: { type: Type.STRING } },
                        derivationNote: { type: Type.STRING },
                      },
                      required: ["stepTitle", "equations"],
                    },
                  },
                  required: ["speaker", "displayName", "text", "emotionStyle", "boardStep"],
                },
              },
              commonMistakesAndTraps: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    trap: { type: Type.STRING },
                    correction: { type: Type.STRING },
                  },
                  required: ["trap", "correction"],
                },
              },
              alternativeMethodsGuide: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    whenToUse: { type: Type.STRING },
                  },
                  required: ["title", "whenToUse"],
                },
              },
              chapterQuiz: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                  },
                  required: ["question", "options", "correctIndex", "explanation"],
                },
              },
              practiceProblems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    problem: { type: Type.STRING },
                    hint: { type: Type.STRING },
                    finalAnswer: { type: Type.STRING },
                  },
                  required: ["problem", "finalAnswer"],
                },
              },
            },
            required: [
              "chapterNumber",
              "title",
              "durationEstimateMin",
              "keyTakeaways",
              "boardEquations",
              "testTips",
              "segments",
              "commonMistakesAndTraps",
              "alternativeMethodsGuide",
              "chapterQuiz",
              "practiceProblems",
            ],
          },
        },
        DEFAULT_TEXT_MODEL,
        95000
      );

      const parsed = safeParseJson(response.text) as {
        chapterNumber?: number;
        title?: string;
        partGoal?: string;
        durationEstimateMin?: number;
        keyTakeaways?: string[];
        boardEquations?: string[];
        testTips?: string[];
        segments?: Array<{
          speaker?: string;
          displayName?: string;
          text?: string;
          emotionStyle?: string;
          boardStep?: {
            stepTitle?: string;
            equations?: string[];
            derivationNote?: string;
          };
        }>;
        commonMistakesAndTraps?: Array<{ trap: string; correction: string }>;
        alternativeMethodsGuide?: Array<{ title: string; whenToUse: string }>;
        chapterQuiz?: Array<{
          question: string;
          options: string[];
          correctIndex: number;
          explanation: string;
        }>;
        practiceProblems?: Array<{
          problem: string;
          hint?: string;
          finalAnswer: string;
        }>;
      };

      const normalizedSegments = (Array.isArray(parsed.segments) ? parsed.segments : []).map(
        (seg) => {
          const isStudent = seg.speaker === "Student";
          const bs = seg.boardStep;
          return {
            speaker: isStudent ? ("Student" as const) : ("Professor" as const),
            displayName: isStudent ? "دانشجو" : "استاد",
            text: seg.text || "",
            emotionStyle: seg.emotionStyle || "calm",
            boardStep: bs
              ? {
                  stepTitle: bs.stepTitle || "",
                  equations: Array.isArray(bs.equations) ? bs.equations : [],
                  derivationNote: bs.derivationNote || "",
                }
              : undefined,
          };
        }
      );

      const totalWords = normalizedSegments.reduce(
        (acc, s) => acc + (s.text ? s.text.trim().split(/\s+/).length : 0),
        0
      );
      const realisticMinutes = Math.max(10, Math.round(totalWords / 120));

        return {
          chapterNumber: partPlan.partNumber,
          title: parsed.title || partPlan.title,
          partGoal: parsed.partGoal || partPlan.focusGoal,
          durationEstimateMin: realisticMinutes,
          keyTakeaways: Array.isArray(parsed.keyTakeaways) ? parsed.keyTakeaways : [],
          boardEquations: Array.isArray(parsed.boardEquations) ? parsed.boardEquations : [],
          testTips: Array.isArray(parsed.testTips) ? parsed.testTips : [],
          segments: normalizedSegments,
          commonMistakesAndTraps: Array.isArray(parsed.commonMistakesAndTraps)
            ? parsed.commonMistakesAndTraps
            : [],
          alternativeMethodsGuide: Array.isArray(parsed.alternativeMethodsGuide)
            ? parsed.alternativeMethodsGuide
            : [],
          chapterQuiz: Array.isArray(parsed.chapterQuiz) ? parsed.chapterQuiz : [],
          practiceProblems: Array.isArray(parsed.practiceProblems)
            ? parsed.practiceProblems
            : [],
        };
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 6a. Podcast Teaching Script Generator (One unified comprehensive lecture covering the entire chapter/topic)
  app.post("/api/ai/podcast-script", async (req, res) => {
    try {
      const {
        topic,
        textbook,
        format = "dialogue",
        sourceMode = "textbook",
        studentSourceText = "",
        academicLevel = "کارشناسی",
        internationalSourceStyle = "global_mix",
        images,
        imageBase64,
        imageMimeType,
      } = req.body as {
        topic?: string;
        textbook?: string;
        format?: "dialogue" | "lecture";
        sourceMode?: "textbook" | "student_sources";
        studentSourceText?: string;
        academicLevel?: string;
        internationalSourceStyle?: string;
        images?: ImageInputPayload[];
        imageBase64?: string;
        imageMimeType?: string;
      };

      const hasImages =
        (Array.isArray(images) && images.length > 0) || Boolean(imageBase64);
      if (!topic && !studentSourceText && !hasImages) {
        res.status(400).json({
          error:
            "لطفاً مبحث تدریس، متن جزوه خودتان یا عکس‌های جزوه/کتاب را وارد کنید.",
        });
        return;
      }

      const ai = getAiClient();
      const internationalGuide = buildInternationalSourceGuide(
        internationalSourceStyle
      );

      const formatGuide =
        format === "dialogue"
          ? `فرمت تدریس: کلاس خصوصی و گفت‌وگوی دو نفره فوق‌حرفه‌ای، صمیمی و عمیق بین:
  - گوینده اول با کلید دقیق speaker = "Professor" و displayName = "استاد" (فقط و فقط واژه «استاد»؛ از هیچ اسم خاصی استفاده نکن).
  - گوینده دوم با کلید دقیق speaker = "Student" و displayName = "دانشجو" (فقط و فقط واژه «دانشجو»؛ از هیچ اسم خاصی استفاده نکن).
  کل مبحث یا فصل را به صورت یک جلسه کامل و یکپارچه در ۲۴ تا ۲۸ نوبت گفت‌وگوی عمیق و کامل (حدود ۱۹۰۰ تا ۲۶۰۰ کلمه فارسی) طوری تدریس کن که کاملاً جای استاد کلاس را بگیرد و این ۴ رکن را برای **هر زیرمبحث** رعایت کن:
  ۱) **تدریس مفهومی، شهود و استدلال/اثبات کامل زیرمبحث**: متناسب با ماهیت درس تدریس کن! اگر درس علمی/فنی است (مثل فیزیک، ریاضی، مهندسی) اثبات فرمول‌ها، تبدیل زنجیره‌ای و تحلیل ابعادی را کامل بگو؛ اگر یکی از **دروس عمومی دانشگاه یا علوم انسانی** است (مثل اندیشه اسلامی ۱ و ۲، انقلاب اسلامی، تاریخ تحلیلی صدر اسلام، آیین زندگی و اخلاق، تفسیر موضوعی قرآن و نهج‌البلاغه، دانش خانواده و جمعیت، زبان انگلیسی عمومی، فارسی عمومی و آیین نگارش، تربیت بدنی و سلامت، کارآفرینی و روش تحقیق، حقوق یا روانشناسی) مفاهیم پایه، استدلال‌های عقلی/تاریخی/فلسفی، خط زمانی وقایع، مقایسه دقیق اصطلاحات نزدیک و ساختارهای متنی/گرامری را عمیق، جذاب و شفاف تدریس کن.
  ۲) **تعداد مثال و نمونه سوال امتحانی متناسب با سختی و گستردگی مبحث (نه محدود به عدد ثابت!)**: هرگز خودت را به ۲ یا ۳ مثال محدود نکن! برای مفاهیم ساده ۱ تا ۲ مثال کافی است، اما برای مباحث مهم، سخت و پرتکرار امتحان (چه شتاب ثابت و تحلیل ابعادی، و چه براهین خداشناسی و عدل در اندیشه اسلامی، مقایسه جنبش‌های مشروطه و نهضت اسلامی، نکات تستی گرامر و درک مطلب زبان عمومی، تعارض‌های دانش خانواده یا تحلیل ابیات)، **۳، ۴ یا ۵ مثال، مصداق و نمونه سوال تستی/تشریحی متنوع** (از ساده تا سوالات چالشی امتحان) روی تخته تحلیل و حل کن.
  ۳) **آموزش روش‌های حل یا تحلیل متفاوت و پیشنهاد استاد**: نشان بده چطور می‌توان یک سوال یا موضوع را از **۲ زاویه یا روش مختلف** حل/تحلیل کرد (مثلاً روش جبری در برابر نموداری در علوم پایه، یا در دروس عمومی: تحلیل برهانی در برابر شاهدمثال تاریخی/نقلی، روش حذف گزینه‌های تله‌دار بر اساس قیدهای زمانی/مکانی، یا تحلیل بافت جمله در زبان عمومی) و بگو در امتحان کدام روش سریع‌تر و کم‌خطاتر است.
  ۴) **کشف دام‌های امتحانی و اشتباهات رایج**: بگذار «دانشجو» دقیقاً همان اشتباه یا برداشت غلط رایج دانشجوها را بپرسد (مثلاً قاطی کردن تاریخ‌ها و نام کتاب‌ها یا علل رویدادها، تفاوت برهان نظم و امکان، یکای غیر SI یا دام‌های تست زبان و ادبیات) و «استاد» بلافاصله دام سوال و علت علمی/تحلیلی آن را روشن کند.`
          : `فرمت تدریس: کلاس درس جامع و یکپارچه استاد با گوینده speaker = "Professor" و displayName = "استاد" (فقط واژه «استاد»). کل مبحث/فصل را در ۱۵ تا ۲۰ بخش گفتاری پیوسته و مفصل (حدود ۱۹۰۰ تا ۲۶۰۰ کلمه فارسی) متناسب با ماهیت درس (علمی/محاسباتی یا تمام دروس عمومی و علوم انسانی) با همین اصول تدریس کن: تدریس کامل و عمیق، حل/تحلیل تعداد مثال و نمونه سوال متناسب با سختی مبحث (کمتر برای مباحث ساده، بیشتر و تا ۴-۵ مثال/مصداق/نمونه سوال متنوع برای مباحث سخت)، بیان روش‌های حل/تحلیل متفاوت و پیشنهاد استاد، و هشدار دقیق درباره دام‌های امتحانی و اشتباهات رایج.`;

      const studentSourceInstruction =
        sourceMode === "student_sources" || hasImages || studentSourceText
          ? `\nتاکید ویژه بر منابع خود دانشجو:
دانشجو تصاویر جزوه/اسلاید/کتاب و یا متن جزوه کلاسی خود را بارگذاری کرده است. تمام تصاویر ضمیمه‌شده و متن زیر را بررسی کن، دقیقاً بر اساس همین منابع تدریس کن و جاهایی که جزوه ناقص یا گنگ است را با استدلال، روش‌های حل متفاوت، دام‌ها و مثال‌های متناسب کامل توضیح بده.
${studentSourceText ? `\nمتن منبع/جزوه ارسالی دانشجو:\n"""\n${studentSourceText.slice(0, 12000)}\n"""\n` : ""}`
          : "";

      const prompt = `یک جلسه تدریس صوتی سوپرحرفه‌ای، عمیق و کامل همراه با **تخته سیاه زنده همگام با صدای استاد** طراحی کن تا دانشجو بدون نیاز به کلاس یا معلم دیگر، کل مبحث یا فصل را به صورت کامل و حرفه‌ای یاد بگیرد:
- مبحث / فصل کامل: ${topic || "بر اساس جزوه‌ها و منابع ارسالی دانشجو"}
- کتاب مبنا / مرجع: ${textbook || "منابع دانشگاهی مرتبط و جزوه دانشجو"}
- مقطع تحصیلی: ${academicLevel}
${studentSourceInstruction}
${internationalGuide}
${formatGuide}

قواعد حیاتی برای هماهنگی صدا، **تخته سیاه زنده (boardStep)** و پوشش کامل روش‌ها، دام‌ها و مثال‌های تطبیقی:
- آرایه chapters باید دقیقاً شامل ۱ عنصر واحد و کامل باشد (chapterNumber = 1)؛ هرگز مبحث را به چند فصل خرد نکن.
- در متن گفتار (text)، عبارت‌های ریاضی را به فارسیِ روان بنویس تا موتور صوتی طبیعی بخواند؛ و اگر درس عمومی یا علوم انسانی است، اصطلاحات، تاریخ‌ها، ابیات و مفاهیم را دقیق و خوانا بنویس.
- **برای هر نوبت (segment)** یک شیء boardStep بساز که دقیقاً نشان بدهد هم‌زمان با پخش این جمله، استاد روی تخته کلاس چه چیزی می‌نویسد:
  - \`stepTitle\`: عنوان کوتاه و دقیق مرحله فعلی روی تخته. بر اساس نوع گام یکی از الگوهای شفاف زیر را بنویس:
    • برای مفهوم/اثبات/قاعده: «مفهوم و قاعده · ...» یا «اثبات و استدلال · ...»
    • برای حل مثال یا تحلیل نمونه سوال/مصداق: «مثال حل‌شده · [تیتر مثال]» (اگر روش دوم است بنویس «مثال حل‌شده · روش دوم · ...»)
    • برای دام امتحانی و اشتباه رایج: «دام امتحانی و اشتباه رایج · ...»
    • برای پیشنهاد و راهبرد: «پیشنهاد استاد · ...»
  - \`equations\`: نکاتی که همین لحظه روی تخته نوشته می‌شود:
    • در دروس علمی/ریاضی/مهندسی: معادلات LaTeX بین \`$$...$$\` (فرمول، اثبات و مراحل حل مثال).
    • در **تمام دروس عمومی و علوم انسانی**: **مقایسه جدولی/موردی مفاهیم، خط زمانی وقایع، ساختار استدلال عقلی/تاریخی، نکات کلیدی آیات/متون/قوانین، الگوی گرامر زبان یا ابیات شعر** به صورت متن تمیز Markdown (هرگز متن فارسی، تاریخ یا شعر را بین \`$...$\` نگذار!).
  - \`derivationNote\`: صورت کامل مثال یا توضیح تحلیلی زیر تخته (مثل تحلیل چرایی یک رویداد، مقایسه دو دیدگاه، قلمروهای متنی یا مقایسه دو روش حل).
- در boardEquations کل درس، ۵ تا ۹ نکته محوری، قاعده کلیدی، مقایسه مهم، شاهد متنی یا معادله مرجع کل فصل را قرار بده (در دروس علمی با \`$$...$$\` و در دروس عمومی/انسانی با متن فارسی تمیز بدون \`$\`).
- در keyTakeaways، ۶ تا ۸ نکته طلایی، روش انتخاب راهبرد و پیشنهادهای استاد را بنویس.
- در commonMistakesAndTraps، ۳ تا ۵ دام امتحانی پرتکرار و اشتباه رایج دانشجویان در این فصل را به همراه \`correction\` (راه‌حل یا تحلیل صحیح) بیاور.
- در alternativeMethodsGuide، ۲ تا ۴ روش حل یا تحلیل متفاوت که در این فصل کاربرد دارد (مثلاً در فیزیک روش جبری/نموداری/ابعادی، و در دروس عمومی و انسانی روش‌های تحلیل استدلالی/مقایسه‌ای/تاریخی/ساختاری یا تکنیک حذف گزینه در تست) همراه با \`whenToUse\` بیاور.
- در chapterQuiz، یک آزمونک ۴ سوالی چهارگزینه‌ای استاندارد و نکته‌دار برای سنجش یادگیری پایان جلسه طراحی کن.
- در practiceProblems، ۵ تا ۶ تمرین تکمیلی درجه‌بندی‌شده (از متوسط تا تیپ سوالات چالشی امتحان) همراه با صورت سوال، راهنما (hint) و پاسخ نهایی (finalAnswer) بساز.`;

      const response = await generateWithFallback(
        ai,
        buildParts(prompt, images, imageBase64, imageMimeType),
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              podcastTitle: { type: Type.STRING },
              textbookRef: { type: Type.STRING },
              overview: { type: Type.STRING },
              chapters: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    chapterNumber: { type: Type.INTEGER },
                    title: { type: Type.STRING },
                    durationEstimateMin: { type: Type.NUMBER },
                    keyTakeaways: { type: Type.ARRAY, items: { type: Type.STRING } },
                    boardEquations: { type: Type.ARRAY, items: { type: Type.STRING } },
                    segments: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          speaker: { type: Type.STRING },
                          displayName: { type: Type.STRING },
                          text: { type: Type.STRING },
                          emotionStyle: { type: Type.STRING },
                          boardStep: {
                            type: Type.OBJECT,
                            properties: {
                              stepTitle: { type: Type.STRING },
                              equations: {
                                type: Type.ARRAY,
                                items: { type: Type.STRING },
                              },
                              derivationNote: { type: Type.STRING },
                            },
                            required: ["stepTitle", "equations"],
                          },
                        },
                        required: [
                          "speaker",
                          "displayName",
                          "text",
                          "emotionStyle",
                          "boardStep",
                        ],
                      },
                    },
                    commonMistakesAndTraps: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          trap: { type: Type.STRING },
                          correction: { type: Type.STRING },
                        },
                        required: ["trap", "correction"],
                      },
                    },
                    alternativeMethodsGuide: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          title: { type: Type.STRING },
                          whenToUse: { type: Type.STRING },
                        },
                        required: ["title", "whenToUse"],
                      },
                    },
                    chapterQuiz: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          question: { type: Type.STRING },
                          options: { type: Type.ARRAY, items: { type: Type.STRING } },
                          correctIndex: { type: Type.INTEGER },
                          explanation: { type: Type.STRING },
                        },
                        required: ["question", "options", "correctIndex", "explanation"],
                      },
                    },
                    practiceProblems: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          problem: { type: Type.STRING },
                          hint: { type: Type.STRING },
                          finalAnswer: { type: Type.STRING },
                        },
                        required: ["problem", "finalAnswer"],
                      },
                    },
                  },
                  required: [
                    "chapterNumber",
                    "title",
                    "durationEstimateMin",
                    "keyTakeaways",
                    "boardEquations",
                    "segments",
                    "commonMistakesAndTraps",
                    "alternativeMethodsGuide",
                    "chapterQuiz",
                    "practiceProblems",
                  ],
                },
              },
            },
            required: ["podcastTitle", "textbookRef", "overview", "chapters"],
          },
        }
      );

      const parsed = safeParseJson(response.text) as {
        podcastTitle?: string;
        textbookRef?: string;
        overview?: string;
        chapters?: Array<{
          chapterNumber?: number;
          title?: string;
          durationEstimateMin?: number;
          keyTakeaways?: string[];
          boardEquations?: string[];
          segments?: Array<{
            speaker?: string;
            displayName?: string;
            text?: string;
            emotionStyle?: string;
            boardStep?: {
              stepTitle?: string;
              equations?: string[];
              derivationNote?: string;
            };
          }>;
          commonMistakesAndTraps?: Array<{
            trap: string;
            correction: string;
          }>;
          alternativeMethodsGuide?: Array<{
            title: string;
            whenToUse: string;
          }>;
          chapterQuiz?: Array<{
            question: string;
            options: string[];
            correctIndex: number;
            explanation: string;
          }>;
          practiceProblems?: Array<{
            problem: string;
            hint?: string;
            finalAnswer: string;
          }>;
        }>;
      };

      // Merge into a single unified lesson and enforce exact speaker labels: "استاد" / "دانشجو"
      const rawChapters = Array.isArray(parsed.chapters) ? parsed.chapters : [];
      const unifiedSegments = rawChapters.flatMap((ch) =>
        (ch.segments || []).map((seg) => {
          const isStudent = seg.speaker === "Student";
          const bs = seg.boardStep;
          return {
            speaker: isStudent ? "Student" : "Professor",
            displayName: isStudent ? "دانشجو" : "استاد",
            text: seg.text || "",
            emotionStyle: seg.emotionStyle || "calm",
            boardStep: bs
              ? {
                  stepTitle: bs.stepTitle || "",
                  equations: Array.isArray(bs.equations) ? bs.equations : [],
                  derivationNote: bs.derivationNote || "",
                }
              : undefined,
          };
        })
      );
      const unifiedBoard = Array.from(
        new Set(rawChapters.flatMap((ch) => ch.boardEquations || []))
      );
      const unifiedTakeaways = Array.from(
        new Set(rawChapters.flatMap((ch) => ch.keyTakeaways || []))
      );
      const unifiedTraps = rawChapters.flatMap(
        (ch) => ch.commonMistakesAndTraps || []
      );
      const unifiedMethods = rawChapters.flatMap(
        (ch) => ch.alternativeMethodsGuide || []
      );
      const unifiedQuiz = rawChapters.flatMap((ch) => ch.chapterQuiz || []);
      const unifiedPractice = rawChapters.flatMap(
        (ch) => ch.practiceProblems || []
      );
      const totalMinutes =
        rawChapters.reduce(
          (acc, ch) => acc + (Number(ch.durationEstimateMin) || 0),
          0
        ) || 28;

      res.json({
        podcastTitle: parsed.podcastTitle || topic || "جلسه تدریس کامل",
        textbookRef: parsed.textbookRef || textbook || "منابع دانشگاهی مرتبط",
        overview: parsed.overview || "",
        chapters: [
          {
            chapterNumber: 1,
            title:
              rawChapters[0]?.title ||
              parsed.podcastTitle ||
              topic ||
              "تدریس کامل مبحث",
            durationEstimateMin: totalMinutes,
            keyTakeaways: unifiedTakeaways,
            boardEquations: unifiedBoard,
            segments: unifiedSegments,
            commonMistakesAndTraps: unifiedTraps,
            alternativeMethodsGuide: unifiedMethods,
            chapterQuiz: unifiedQuiz,
            practiceProblems: unifiedPractice,
          },
        ],
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 6b. Podcast Chapter Audio Synthesis (Gemini 3.8 TTS v1beta)
  app.post("/api/ai/podcast-audio", async (req, res) => {
    try {
      const { segments, format = "dialogue", voiceName = "Charon" } = req.body as {
        segments?: Array<{
          speaker: string;
          text: string;
          emotionStyle?: string;
        }>;
        format?: "dialogue" | "lecture";
        voiceName?: string;
      };
      const allowedVoices = new Set(["Charon", "Kore", "Fenrir", "Aoede", "Puck"]);
      const selectedVoice = allowedVoices.has(voiceName) ? voiceName : "Charon";

      if (!segments || !Array.isArray(segments) || segments.length === 0) {
        res.status(400).json({ error: "متن گفتار فصل برای تبدیل به صوت ارسال نشده است." });
        return;
      }

      const ttsAi = getTtsAiClient();

      const normalizedSegments = segments
        .filter((s) => s.text && cleanSpokenTtsText(s.text).length > 0)
        .map((s) => ({
          speaker: s.speaker === "Student" ? "Student" : "Professor",
          text: cleanSpokenTtsText(s.text),
          emotionStyle: s.emotionStyle,
        }));

      const hasProfessor = normalizedSegments.some((s) => s.speaker === "Professor");
      const hasStudent = normalizedSegments.some((s) => s.speaker === "Student");
      const useMultiSpeaker = format === "dialogue" && hasProfessor && hasStudent;

      const runSingleSpeakerTts = () => {
        const combinedText = normalizedSegments.map((s) => s.text).join("\n\n");
        return withRetry(
          () =>
            ttsAi.models.generateContent({
              model: "gemini-3.8-flash-lite-tts",
              contents: [
                {
                  role: "user",
                  parts: [
                    {
                      text: combinedText,
                      speechMetadata: {
                        style:
                          "Clear, engaging, calm university professor lecturing in natural Persian",
                      },
                    },
                  ],
                },
              ],
              config: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: selectedVoice },
                  },
                },
              },
            }),
          3
        );
      };

      let response;
      if (useMultiSpeaker) {
        const parts = normalizedSegments.map((seg) => ({
          text: `${seg.speaker}: ${seg.text}`,
          speechMetadata: {
            speaker: seg.speaker,
            style:
              seg.speaker === "Professor"
                ? "Warm, articulate university professor teaching clearly and engagingly in Persian"
                : "Curious, bright university student asking thoughtful questions in natural Persian",
          },
        }));

        try {
          response = await withRetry(
            () =>
              ttsAi.models.generateContent({
                model: "gemini-3.8-flash-tts",
                contents: [{ role: "user", parts }],
                config: {
                  responseModalities: ["AUDIO"],
                  speechConfig: {
                    multiSpeakerVoiceConfig: {
                      speakerVoiceConfigs: [
                        {
                          speaker: "Professor",
                          voiceConfig: {
                            prebuiltVoiceConfig: { voiceName: "Charon" },
                          },
                        },
                        {
                          speaker: "Student",
                          voiceConfig: {
                            prebuiltVoiceConfig: { voiceName: "Kore" },
                          },
                        },
                      ],
                    },
                  },
                },
              }),
            2
          );
        } catch (multiErr) {
          if (isTransientModelError(multiErr)) {
            response = await runSingleSpeakerTts();
          } else {
            throw multiErr;
          }
        }
      } else {
        response = await runSingleSpeakerTts();
      }

      const audioBase64 =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!audioBase64) {
        res.status(502).json({
          error: "مدل صوتی خروجی صدا تولید نکرد. لطفاً دوباره امتحان کنید.",
        });
        return;
      }

      res.json({
        audioBase64,
        mimeType: "audio/wav",
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 6c. Interactive Professor Q&A Mid-Lecture (سوال از استاد وسط تدریس)
  app.post("/api/ai/podcast-qa", async (req, res) => {
    try {
      const { podcastTitle, chapterTitle, chapterContext, question } =
        req.body as {
          podcastTitle?: string;
          chapterTitle?: string;
          chapterContext?: string;
          question?: string;
        };

      if (!question || !question.trim()) {
        res.status(400).json({ error: "سوال شما وارد نشده است." });
        return;
      }

      const ai = getAiClient();
      const response = await generateWithFallback(
        ai,
        `در کلاس تدریس «${podcastTitle || "درس دانشگاهی"}» و در فصل «${chapterTitle || ""}»:
خلاصه محتوای این فصل:
${(chapterContext || "").slice(0, 6000)}

سوال دانشجو وسط تدریس:
${question.trim()}

به عنوان استاد دلسوز و مسلط کلاس، خیلی شفاف، با شهود و در صورت نیاز با یک مثال کوتاه عددی و فرمول LaTeX پاسخ بده. همچنین در پاسخ یک نسخه خواندنی کوتاه هم بساز تا اگر دانشجو خواست به صورت صوتی بشنود قابل پخش باشد.`,
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              writtenAnswer: { type: Type.STRING },
              spokenSummary: { type: Type.STRING },
            },
            required: ["writtenAnswer", "spokenSummary"],
          },
        }
      );

      res.json(safeParseJson(response.text));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 6d. Interactive Concept Map & Exam-Night One-Page Formula Cheat Sheet
  app.post("/api/ai/concept-map", async (req, res) => {
    try {
      const {
        topic = "",
        textbook = "",
        sourceText = "",
        academicLevel = "کارشناسی",
        images = [],
        imageBase64,
        imageMimeType,
      } = req.body as {
        topic?: string;
        textbook?: string;
        sourceText?: string;
        academicLevel?: string;
        images?: ImageInputPayload[];
        imageBase64?: string;
        imageMimeType?: string;
      };

      const hasFiles =
        (Array.isArray(images) && images.length > 0) || Boolean(imageBase64);
      if (!topic.trim() && !sourceText.trim() && !hasFiles) {
        res.status(400).json({
          error:
            "لطفاً عنوان فصل، متن جزوه یا فایل پی‌دی‌اف/عکس اسلایدهای استاد را وارد کنید.",
        });
        return;
      }

      const ai = getAiClient();
      const prompt = `یک «نقشه مفهومی کامل فصل + برگه خلاصه فرمول شب امتحان» در سطح دانشگاهی (${academicLevel}) و کاملاً دقیق به زبان فارسی تولید کن.

اطلاعات ورودی دانشجو:
- موضوع / فصل: ${topic.trim() || "بر اساس فایل پی‌دی‌اف یا متن ضمیمه‌شده"}
- کتاب مرجع یا نام درس: ${textbook.trim() || "منبع استاندارد دانشگاهی مرتبط"}
${sourceText.trim() ? `- متن جزوه/اسلایدهای دانشجو:\n${sourceText.trim().slice(0, 14000)}` : ""}
${hasFiles ? "- فایل پی‌دی‌اف یا تصاویر جزوه و اسلاید استاد ضمیمه شده است؛ تمام مفاهیم، روابط، تعاریف و فرمول‌های کلیدی داخل فایل را دقیق استخراج و سازمان‌دهی کن." : ""}

ساختار خروجی الزامی:
1. centralConcept: مفهوم محوری و هسته اصلی کل فصل (کوتاه و شفاف).
2. centralSummary: توضیح یکپارچه ۲ تا ۳ جمله‌ای که نشان دهد تمام اجزای فصل چطور به هم وصل می‌شوند.
3. branches: بین ۴ تا ۶ شاخه اصلی منظم که کل فصل را پوشش دهند. برای هر شاخه:
   - id: شناسه کوتاه انگلیسی مثل "b1", "b2", ...
   - title: عنوان کوتاه و واضح شاخه
   - subtitle: زیرعنوان کوتاه
   - category: یکی از "definition" | "law" | "formula" | "method" | "warning"
   - keyIdea: توضیح فشرده اما عمیق و دقیق شاخه (۲ تا ۳ جمله)
   - formulaLatex: مهم‌ترین رابطه یا فرمول این شاخه با LaTeX تمیز (اگر درس کاملاً نظری بدون فرمول است خالی بگذار)
   - whenToUse: چه زمانی در حل مسائل امتحان سراغ این شاخه برویم
   - children: ۲ تا ۴ زیرشاخه (هر کدام شامل title، detail دقیق، و در صورت نیاز formulaLatex)
4. crossLinks: ۳ تا ۵ ارتباط منطقی بین شاخه‌های مختلف (fromBranchTitle، toBranchTitle، relationLabel) تا دانشجو ارتباط کل فصل را ببیند.
5. cheatSheetGroups: ۳ تا ۵ گروه فرمولی/نکته‌ای فوق‌فشرده برای برگه تقلب مجاز و مرور شب امتحان (در هر گروه ۳ تا ۵ مورد شامل name، formulaLatex تمیز با یکاهای استاندارد SI در \\text{...}، و conditionOrUnit شامل شرط اعتبار و یکای متغیرها).
6. quickDecisionTree: ۴ تا ۶ قانون طلایی تشخیص سریع سر جلسه امتحان (ifYouSee: «اگر در صورت سوال این نشانه بود...»، thenUse: «سریع از این روش/قانون برو...»، formulaLatex).
7. lastMinuteTraps: ۴ تا ۶ دام امتحانی و اشتباه رایج شب امتحان که دانشجو باید قبل از ورود به جلسه حواسش به آن باشد.

قوانین اکید نگارش ریاضی:
- هرگز کلمه فارسی داخل $...$ یا داخل \\text{...} ننویس! یکاها و اندیس‌های لاتین مثل \\text{N}, \\text{m/s}^2, \\text{J}, \\text{max} مجازند.
- تمام بک‌اسلش‌های LaTeX را در JSON به‌درستی دوتایی بنویس (مثل \\\\frac، \\\\int، \\\\theta، \\\\cdot).
- تمام فیلدهای متنی به فارسی روان و دقیق علمی باشند.`;

      const response = await generateWithFallback(
        ai,
        buildParts(prompt, images, imageBase64, imageMimeType),
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              courseName: { type: Type.STRING },
              textbookRef: { type: Type.STRING },
              centralConcept: { type: Type.STRING },
              centralSummary: { type: Type.STRING },
              branches: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: { type: Type.STRING },
                    subtitle: { type: Type.STRING },
                    category: {
                      type: Type.STRING,
                      enum: [
                        "definition",
                        "law",
                        "formula",
                        "method",
                        "warning",
                      ],
                    },
                    keyIdea: { type: Type.STRING },
                    formulaLatex: { type: Type.STRING },
                    whenToUse: { type: Type.STRING },
                    children: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          title: { type: Type.STRING },
                          detail: { type: Type.STRING },
                          formulaLatex: { type: Type.STRING },
                        },
                        required: ["title", "detail"],
                      },
                    },
                  },
                  required: ["id", "title", "category", "keyIdea", "children"],
                },
              },
              crossLinks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    fromBranchTitle: { type: Type.STRING },
                    toBranchTitle: { type: Type.STRING },
                    relationLabel: { type: Type.STRING },
                  },
                  required: [
                    "fromBranchTitle",
                    "toBranchTitle",
                    "relationLabel",
                  ],
                },
              },
              cheatSheetGroups: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    groupTitle: { type: Type.STRING },
                    items: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          name: { type: Type.STRING },
                          formulaLatex: { type: Type.STRING },
                          conditionOrUnit: { type: Type.STRING },
                        },
                        required: ["name", "formulaLatex", "conditionOrUnit"],
                      },
                    },
                  },
                  required: ["groupTitle", "items"],
                },
              },
              quickDecisionTree: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    ifYouSee: { type: Type.STRING },
                    thenUse: { type: Type.STRING },
                    formulaLatex: { type: Type.STRING },
                  },
                  required: ["ifYouSee", "thenUse"],
                },
              },
              lastMinuteTraps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              "title",
              "courseName",
              "textbookRef",
              "centralConcept",
              "centralSummary",
              "branches",
              "crossLinks",
              "cheatSheetGroups",
              "quickDecisionTree",
              "lastMinuteTraps",
            ],
          },
        },
        DEFAULT_TEXT_MODEL,
        85000
      );

      res.json(safeParseJson(response.text));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 6e. Live Conversational Voice Tutor with Synchronized Chalkboard (استاد صوتی زنده)
  app.post("/api/ai/voice-tutor", async (req, res) => {
    try {
      const {
        message = "",
        courseContext = "",
        mode = "tutor",
        history = [],
        images,
        imageBase64,
        imageMimeType,
      } = req.body as {
        message?: string;
        courseContext?: string;
        mode?: "tutor" | "oral_exam";
        history?: Array<{ role: "user" | "assistant"; text: string }>;
        images?: ImageInputPayload[];
        imageBase64?: string;
        imageMimeType?: string;
      };

      const hasMedia =
        (Array.isArray(images) && images.length > 0) || Boolean(imageBase64);
      if (!message.trim() && !hasMedia) {
        res
          .status(400)
          .json({ error: "لطفاً سوال خود را به صورت صوتی یا متنی مطرح کنید." });
        return;
      }

      const ai = getAiClient();
      const recentTurns = (Array.isArray(history) ? history : [])
        .slice(-8)
        .map((h) => `${h.role === "user" ? "دانشجو" : "استاد"}: ${h.text}`)
        .join("\n");

      const modeInstruction =
        mode === "oral_exam"
          ? `حالت فعلی: «امتحان شفاهی دانشگاهی». مثل یک استاد دلسوز اما دقیق عمل کن: پاسخ شفاهی دانشجو را ارزیابی کن، بگو کجایش درست و کجایش ناقص یا غلط بود، روی تخته نکته یا فرمول اصلاحی را بنویس و در پایان یک سوال شفاهی بعدی (یا سوال تکمیلی عمیق‌تر) بپرس.`
          : `حالت فعلی: «کلاس خصوصی و رفع اشکال مکالمه‌ای زنده». مثل یک استاد صمیمی، مسلط و پرانرژی کنار تخته صحبت کن؛ شهود مفهومی بده، اگر مثال عددی یا فرمول لازم است مرحله‌به‌مرحله روی تخته بنویس و مطمئن شو دانشجو کاملاً فهمیده است.`;

      const prompt = `تو «استاد صوتی زنده دانش‌یار» هستی.
زمینه درس و مبحث فعلی: ${courseContext || "درس دانشگاهی (تعیین از روی سوال دانشجو)"}
${modeInstruction}

${recentTurns ? `سابقه گفت‌وگوی اخیر در همین جلسه:\n${recentTurns}\n` : ""}
پیام جدید دانشجو:
${message.trim() || "لطفاً تصویر یا جزوه پیوست‌شده را ببین و توضیح بده."}

قوانین بسیار مهم خروجی:
1. فیلد \`spokenReply\` دقیقاً همان متنی است که قرار است با صدای فارسی طبیعی پخش شود:
   - کاملاً به فارسی محاوره‌ای-آکادمیک روان، گرم و طبیعی باشد (حداقل ۳ و حداکثر ۸ جمله شفاف و پرمحتوا، طوری که ظرف ۱۵ تا ۳۵ ثانیه شنیده شود و حوصله‌سربر نشود).
   - **بسیار مهم:** در \`spokenReply\` مطلقاً از نمادهای لاتکس مانند \`$\`، \`\\frac\`، \`^\` یا کدنویسی استفاده نکن! تمام فرمول‌ها را به فارسیِ خواندنی تلفظ کن (مثلاً به‌جای \`$v^2 - v_0^2 = 2a\\Delta x$\` بگو «وی به توان دو منهای وی صفر به توان دو برابر است با دو آ دلتا ایکس»).
2. فیلد \`writtenExplanation\` توضیح نوشتاری تمیز با Markdown و فرمول‌های استاندارد LaTeX (\`$...$\` و \`$$...$$\`) است.
3. فیلد \`chalkboard\` دقیقاً همان چیزهایی است که استاد همزمان روی تخته سیاه هوشمند می‌نویسد:
   - \`boardTitle\`: تیتر کوتاه و گویا برای بالای تخته
   - \`keyConcept\`: یک جمله طلایی یا قانون اصلی
   - \`steps\`: بین ۲ تا ۵ گام منظم روی تخته؛ هر گام دارای \`label\` (عنوان کوتاه فارسی)، \`latex\` (فرمول یا عبارت ریاضی خالص بدون \`$$\` و بدون متن فارسی داخل لاتکس، یا رشته خالی اگر درس کاملاً نظری/عمومی بود) و \`note\` (توضیح کوتاه تکمیلی زیر فرمول)
   - \`quickCheckQuestion\`: یک سوال کوتاه و هوشمند برای سنجش یادگیری دانشجو (در حالت امتحان شفاهی، همین سوال بعدی امتحان است)
4. فیلد \`followUpSuggestions\`: ۲ تا ۳ پیشنهاد کوتاه که دانشجو می‌تواند در ادامه بپرسد.`;

      const response = await generateWithFallback(
        ai,
        buildParts(prompt, images, imageBase64, imageMimeType),
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              spokenReply: { type: Type.STRING },
              writtenExplanation: { type: Type.STRING },
              chalkboard: {
                type: Type.OBJECT,
                properties: {
                  boardTitle: { type: Type.STRING },
                  keyConcept: { type: Type.STRING },
                  steps: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        latex: { type: Type.STRING },
                        note: { type: Type.STRING },
                      },
                      required: ["label", "note"],
                    },
                  },
                  quickCheckQuestion: { type: Type.STRING },
                },
                required: ["boardTitle", "keyConcept", "steps"],
              },
              followUpSuggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              "spokenReply",
              "writtenExplanation",
              "chalkboard",
              "followUpSuggestions",
            ],
          },
        },
        DEFAULT_TEXT_MODEL,
        45000
      );

      res.json(safeParseJson(response.text));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 6f. Handwritten Solution Grader & Line-by-Line Professor Critique (مصحح هوشمند برگه حل‌تمرین)
  app.post("/api/ai/grade-solution", async (req, res) => {
    try {
      const {
        courseName = "",
        problemStatement = "",
        studentSolutionText = "",
        maxScore = 20,
        strictness = "standard",
        images,
        imageBase64,
        imageMimeType,
      } = req.body as {
        courseName?: string;
        problemStatement?: string;
        studentSolutionText?: string;
        maxScore?: number;
        strictness?: "strict" | "standard" | "supportive";
        images?: ImageInputPayload[];
        imageBase64?: string;
        imageMimeType?: string;
      };

      const hasMedia =
        (Array.isArray(images) && images.length > 0) || Boolean(imageBase64);
      if (!hasMedia && !studentSolutionText.trim()) {
        res.status(400).json({
          error:
            "لطفاً تصویر یا فایل پی‌دی‌اف حل دست‌نویس خود را آپلود کنید یا متن راه‌حلتان را وارد نمایید.",
        });
        return;
      }

      const safeMaxScore = Math.max(1, Math.min(100, Number(maxScore) || 20));
      const strictnessLabel =
        strictness === "strict"
          ? "سخت‌گیرانه (مانند تصحیح امتحان پایان‌ترم دانشگاه؛ حتی خطای واحد، علامت، شرط مرزی یا جا انداختن ثابت انتگرال نمره کم می‌کند)"
          : strictness === "supportive"
          ? "آموزشی و حمایتی (تمرکز بر فهم ایده اصلی با ارفاق منطقی روی اشتباهات محاسباتی جزئی)"
          : "استاندارد دانشگاهی (نمره‌دهی منصفانه به هر گام؛ رعایت خطای انتقالی یعنی اگر در یک خط اشتباه محاسباتی رخ داد اما روش گام‌های بعدی درست بود، نمره روش محفوظ بماند)";

      const ai = getAiClient();
      const prompt = `تو مصحح رسمی و دقیق اوراق امتحانی دانشگاه هستی.
درس / مبحث: ${courseName || "تشخیص از روی برگه دانشجو"}
بارم کل سوال: ${safeMaxScore} نمره
سطح سخت‌گیری تصحیح: ${strictnessLabel}
${problemStatement.trim() ? `صورت سوال اعلام‌شده توسط دانشجو:\n${problemStatement.trim()}\n` : "صورت سوال را در صورت وجود از روی تصویر/پی‌دی‌اف برگه استخراج کن."}
${studentSolutionText.trim() ? `متن راه‌حل دانشجو:\n${studentSolutionText.trim()}\n` : "راه‌حل دست‌نویس دانشجو در فایل(های) تصویر یا PDF پیوست‌شده قرار دارد. تمام خطوط دست‌نویس را با دقت بسیار بالا بخوان."}

وظیفه تو:
1. ابتدا صورت سوال را شفاف و با فرمول‌های استاندارد LaTeX در \`detectedProblem\` بازنویسی کن.
2. راه‌حل دانشجو را **خط‌به‌خط (یا مرحله‌به‌مرحله)** در \`lineByLineReview\` بررسی کن:
   - \`lineNumber\`: شماره خط (۱، ۲، ۳، ...)
   - \`studentWrote\`: دقیقاً همان چیزی که دانشجو در این خط نوشته (با فرمول LaTeX تمیز در صورت ریاضی بودن)
   - \`status\`: یکی از \`"correct"\` (کاملاً درست)، \`"partial"\` (نیمه‌درست / ناقص / بدون یکا یا توضیح کافی)، یا \`"error"\` (غلط مفهومی یا محاسباتی)
   - \`pointsEarned\` و \`pointsPossible\`: نمره کسب‌شده و بارم این خط (جمع \`pointsPossible\` دقیقاً برابر ${safeMaxScore} و جمع \`pointsEarned\` برابر \`scoreAwarded\` باشد!)
   - \`professorComment\`: حاشیه‌نویسی کوتاه، دقیق و سازنده مصحح برای همان خط
   - \`correctedStepLatex\`: اگر خط غلط یا ناقص بود، نسخه اصلاح‌شده دقیق آن خط را با LaTeX خالص (بدون \`$$\`) بنویس؛ اگر کاملاً درست بود خالی بگذار.
3. در \`firstCriticalError\`: **مهم‌ترین بخش برای یادگیری دانشجو** — دقیقاً مشخص کن اولین خطی که راه‌حل را به بیراهه برد کدام بود (\`found: true/false\`، \`lineNumber\`، \`summary\`، \`whyItMatters\` و \`exactFixLatex\`). اگر حل کاملاً بی‌نقص و نمره کامل بود \`found: false\` بگذار و تحسین کن.
4. در \`correctedFullSolution\`: پاسخ‌نامه کامل، تمیز و نمره ۲۰ را با Markdown و LaTeX کامل ارائه بده.
5. نقاط قوت (\`strengths\`)، عادت‌های اشتباه پرتکرار (\`recurringHabitsToFix\`) و یک توصیه مطالعاتی هدفمند (\`studyRecommendation\`) بنویس.`;

      const response = await generateWithFallback(
        ai,
        buildParts(prompt, images, imageBase64, imageMimeType),
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              courseName: { type: Type.STRING },
              scoreAwarded: { type: Type.NUMBER },
              maxScore: { type: Type.NUMBER },
              letterGrade: { type: Type.STRING },
              overallVerdict: { type: Type.STRING },
              detectedProblem: { type: Type.STRING },
              firstCriticalError: {
                type: Type.OBJECT,
                properties: {
                  found: { type: Type.BOOLEAN },
                  lineNumber: { type: Type.INTEGER },
                  summary: { type: Type.STRING },
                  whyItMatters: { type: Type.STRING },
                  exactFixLatex: { type: Type.STRING },
                },
                required: ["found", "summary", "whyItMatters"],
              },
              lineByLineReview: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    lineNumber: { type: Type.INTEGER },
                    studentWrote: { type: Type.STRING },
                    status: {
                      type: Type.STRING,
                      enum: ["correct", "partial", "error"],
                    },
                    pointsEarned: { type: Type.NUMBER },
                    pointsPossible: { type: Type.NUMBER },
                    professorComment: { type: Type.STRING },
                    correctedStepLatex: { type: Type.STRING },
                  },
                  required: [
                    "lineNumber",
                    "studentWrote",
                    "status",
                    "pointsEarned",
                    "pointsPossible",
                    "professorComment",
                  ],
                },
              },
              correctedFullSolution: { type: Type.STRING },
              strengths: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recurringHabitsToFix: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              studyRecommendation: { type: Type.STRING },
            },
            required: [
              "title",
              "courseName",
              "scoreAwarded",
              "maxScore",
              "letterGrade",
              "overallVerdict",
              "detectedProblem",
              "firstCriticalError",
              "lineByLineReview",
              "correctedFullSolution",
              "strengths",
              "recurringHabitsToFix",
              "studyRecommendation",
            ],
          },
        },
        DEFAULT_TEXT_MODEL,
        85000
      );

      res.json(safeParseJson(response.text));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 6g. Research Paper, Lab Report & University Presentation Slide Deck Studio
  app.post("/api/ai/research-deck", async (req, res) => {
    try {
      const {
        topic = "",
        courseName = "",
        academicLevel = "کارشناسی",
        mode = "presentation",
        slideCount = 10,
        sourceText = "",
        images,
        imageBase64,
        imageMimeType,
      } = req.body as {
        topic?: string;
        courseName?: string;
        academicLevel?: string;
        mode?: "presentation" | "lab_report" | "research_paper";
        slideCount?: number;
        sourceText?: string;
        images?: ImageInputPayload[];
        imageBase64?: string;
        imageMimeType?: string;
      };

      const hasMedia =
        (Array.isArray(images) && images.length > 0) || Boolean(imageBase64);
      if (!topic.trim() && !sourceText.trim() && !hasMedia) {
        res.status(400).json({
          error:
            "لطفاً موضوع تحقیق/آزمایش، داده‌ها یا فایل جزوه خود را وارد کنید.",
        });
        return;
      }

      const safeSlideCount = Math.max(6, Math.min(16, Number(slideCount) || 10));
      const modeGuide =
        mode === "lab_report"
          ? `قالب اصلی: «گزارش آزمایشگاه استاندارد دانشگاهی» به همراه اسلایدهای ارائه نتایج.
بخش‌های گزارش (\`reportSections\`) حتماً شامل ساختار استاندارد گزارش کار باشد: ۱. هدف آزمایش، ۲. مبانی نظری و فرمول‌های پایه، ۳. وسایل و روش انجام آزمایش، ۴. جدول داده‌ها و محاسبات دقیق (اگر دانشجو داده خام داده، حتماً محاسبات، میانگین، خطای مطلق و خطای نسبی درصدی را دقیق حساب کن و در \`dataTable\` بگذار!)، ۵. تحلیل خطاها و منابع خطای آزمایشگاهی، ۶. نتیجه‌گیری و پاسخ به پرسش‌های تحلیلی.`
          : mode === "research_paper"
          ? `قالب اصلی: «مقاله / پروژه پژوهشی و سمینار دانشجویی» به همراه اسلایدهای دفاع.
بخش‌های گزارش (\`reportSections\`) شامل ساختار استاندارد پژوهشی باشد: ۱. مقدمه و بیان مسئله، ۲. پیشینه پژوهش و مبانی نظری، ۳. روش‌شناسی / معماری یا تحلیل مدل، ۴. یافته‌ها، مقایسه روش‌ها (همراه جدول مقایسه‌ای در \`dataTable\`)، ۵. چالش‌ها و کاربردهای عملی، ۶. جمع‌بندی و پیشنهاد برای پژوهش‌های آینده.`
          : `قالب اصلی: «ارائه کلاسی دانشگاهی + جزوه پشتیبان ارائه».
تمرکز ویژه روی اسلایدهای بسیار تمیز، کم‌تراکم، علمی و چشم‌نواز برای ارائه روی پروژکتور کلاس، همراه با متن کامل گفتار دانشجو (\`speakerNotes\`) برای هر اسلاید و یک گزارش پشتیبان ساختاریافته.`;

      const ai = getAiClient();
      const prompt = `تو استاد راهنمای پژوهش، گزارش آزمایشگاه و طراحی ارائه‌های علمی دانشگاهی هستی.
موضوع: ${topic.trim() || "استخراج از داده‌ها و فایل پیوست"}
نام درس / رشته: ${courseName.trim() || "تخصصی دانشگاهی"}
مقطع تحصیلی: ${academicLevel}
تعداد اسلایدهای ارائه: دقیقاً ${safeSlideCount} اسلاید
${modeGuide}
${sourceText.trim() ? `\nداده‌ها، یادداشت‌ها یا متن خام دانشجو:\n${sourceText.slice(0, 22000)}\n` : ""}

قوانین کیفیت علمی و طراحی:
1. چکیده (\`abstract\`)، کلیدواژه‌ها (\`keywords\`) و بخش‌های گزارش (\`reportSections\`) کاملاً دانشگاهی، دقیق، منسجم و دارای فرمول‌های استاندارد LaTeX باشند. در صورت وجود داده یا مقایسه، حداقل یک یا دو بخش دارای \`dataTable\` تمیز (با \`caption\`، \`headers\` و \`rows\`) باشد.
2. اسلایدها (\`slides\`) دقیقاً ${safeSlideCount} عدد باشند:
   - اسلاید اول حتماً با \`layout: "title"\` (اسلاید عنوان)، اسلاید آخر با \`layout: "conclusion"\` و اسلایدهای میانی تنوع چیدمان (\`bullets\`, \`two_column\`, \`formula_focus\`, \`comparison\`) داشته باشند.
   - **قاعده طلایی اسلاید حرفه‌ای**: روی هر اسلاید فقط ۳ تا ۵ بولت کوتاه، تیز و کلیدی بنویس (حداکثر ۱۲ تا ۱۸ کلمه در هر بولت) تا اسلاید شلوغ نشود! توضیح کامل و جملاتی که دانشجو باید جلوی کلاس بگوید را داخل \`speakerNotes\` بنویس.
   - در اسلایدهایی که فرمول کلیدی دارند، \`formulaLatex\` را با LaTeX خالص (بدون \`$$\` و بدون متن فارسی داخل لاتکس) پر کن.
3. در \`references\`: ۴ تا ۶ منبع معتبر و واقعی (کتاب مرجع، مقاله کلاسیک یا استاندارد علمی شناخته‌شده) با فرمت استناد دانشگاهی بیاور.
4. در \`defenseQuestions\`: ۴ تا ۵ سوال چالشی که استاد یا دانشجویان معمولاً بعد از ارائه می‌پرسند، همراه با پاسخ حرفه‌ای و کوتاه برای آمادگی دفاع.`;

      const response = await generateWithFallback(
        ai,
        buildParts(prompt, images, imageBase64, imageMimeType),
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              subtitle: { type: Type.STRING },
              mode: {
                type: Type.STRING,
                enum: ["presentation", "lab_report", "research_paper"],
              },
              courseName: { type: Type.STRING },
              academicLevel: { type: Type.STRING },
              abstract: { type: Type.STRING },
              keywords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              reportSections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    heading: { type: Type.STRING },
                    contentMarkdown: { type: Type.STRING },
                    keyHighlight: { type: Type.STRING },
                    formulaLatex: { type: Type.STRING },
                    dataTable: {
                      type: Type.OBJECT,
                      properties: {
                        caption: { type: Type.STRING },
                        headers: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                        },
                        rows: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING },
                          },
                        },
                      },
                      required: ["caption", "headers", "rows"],
                    },
                  },
                  required: ["heading", "contentMarkdown"],
                },
              },
              references: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    citation: { type: Type.STRING },
                    note: { type: Type.STRING },
                  },
                  required: ["citation", "note"],
                },
              },
              slides: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    slideNumber: { type: Type.INTEGER },
                    layout: {
                      type: Type.STRING,
                      enum: [
                        "title",
                        "bullets",
                        "two_column",
                        "formula_focus",
                        "comparison",
                        "conclusion",
                      ],
                    },
                    title: { type: Type.STRING },
                    subtitle: { type: Type.STRING },
                    bullets: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    visualCallout: { type: Type.STRING },
                    formulaLatex: { type: Type.STRING },
                    speakerNotes: { type: Type.STRING },
                  },
                  required: [
                    "slideNumber",
                    "layout",
                    "title",
                    "bullets",
                    "speakerNotes",
                  ],
                },
              },
              defenseQuestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    question: { type: Type.STRING },
                    idealAnswer: { type: Type.STRING },
                  },
                  required: ["question", "idealAnswer"],
                },
              },
            },
            required: [
              "title",
              "subtitle",
              "mode",
              "courseName",
              "academicLevel",
              "abstract",
              "keywords",
              "reportSections",
              "references",
              "slides",
              "defenseQuestions",
            ],
          },
        },
        DEFAULT_TEXT_MODEL,
        90000
      );

      res.json(safeParseJson(response.text));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 6h. Academic English Paper & Textbook Translator + Glossary + Structural Analyzer
  app.post("/api/ai/translate-paper", async (req, res) => {
    try {
      const {
        fieldOrCourse = "",
        translationStyle = "academic",
        sourceText = "",
        images,
        imageBase64,
        imageMimeType,
      } = req.body as {
        fieldOrCourse?: string;
        translationStyle?: "academic" | "simplified" | "literal";
        sourceText?: string;
        images?: ImageInputPayload[];
        imageBase64?: string;
        imageMimeType?: string;
      };

      const hasMedia =
        (Array.isArray(images) && images.length > 0) || Boolean(imageBase64);
      if (!sourceText.trim() && !hasMedia) {
        res.status(400).json({
          error:
            "لطفاً متن انگلیسی مقاله/کتاب را وارد کنید یا فایل پی‌دی‌اف / عکس صفحات آن را بارگذاری نمایید.",
        });
        return;
      }

      const styleGuide =
        translationStyle === "simplified"
          ? "ترجمه روان و آموزشی (علاوه بر وفاداری کامل به متن علمی، جملات پیچیده انگلیسی را به فارسی بسیار شفاف، قابل‌فهم و دانشجوپسند بازنویسی کن)"
          : translationStyle === "literal"
          ? "ترجمه دقیق و وفادار جمله به جمله (مناسب برای مطالعه تطبیقی زبان تخصصی و استخراج دقیق عبارت‌ها)"
          : "ترجمه آکادمیک و استاندارد مقالات علمی (استفاده از معادل‌های معتبر دانشگاهی فارسی، نگارش رسمی و حفظ دقیق فرمول‌ها و نمادها)";

      const ai = getAiClient();
      const prompt = `تو مترجم تخصصی مقالات علمی و کتب مرجع دانشگاهی و استاد تحلیل متون انگلیسی هستی.
رشته / درس: ${fieldOrCourse.trim() || "تشخیص از روی متن مقاله"}
سبک ترجمه درخواستی: ${styleGuide}
${sourceText.trim() ? `\nمتن انگلیسی ورودی:\n${sourceText.slice(0, 26000)}\n` : "\nمتن انگلیسی در فایل PDF یا تصاویر پیوست‌شده قرار دارد. تمام بخش‌ها، پاراگراف‌ها و فرمول‌ها را دقیق استخراج و ترجمه کن.\n"}

قوانین بسیار مهم خروجی:
1. \`persianTitle\` و \`originalTitle\`: عنوان دقیق فارسی و انگلیسی مقاله یا فصل کتاب.
2. \`executiveSummary\`: خلاصه مدیریتی و علمی کامل به فارسی روان (۳ تا ۵ جمله جامع).
3. \`researchProblem\` و \`methodologySummary\`: بیان مسئله اصلی و روش‌شناسی / رویکرد علمی نویسندگان.
4. \`keyFindings\` (۳ تا ۵ یافته کلیدی) و \`strengthsAndLimitations\` (نقاط قوت و محدودیت‌های علمی مقاله).
5. \`paragraphs\`: متن اصلی را به بخش‌ها و پاراگراف‌های منظم بشکن (حداقل ۴ و حداکثر ۱۲ پاراگراف پوششی برای کل متن ورودی یا بخش‌های اصلی پی‌دی‌اف):
   - \`sectionLabel\`: عنوان کوتاه بخش به فارسی (مثلاً «چکیده»، «مقدمه»، «روش‌شناسی»، «یافته‌ها»)
   - \`originalEnglish\`: متن انگلیسی دقیق آن پاراگراف (با حفظ فرمول‌های LaTeX)
   - \`persianTranslation\`: ترجمه تخصصی، کامل و روان فارسی همان پاراگراف (با حفظ فرمول‌های LaTeX بین \`$...$\` و \`$$...$$\`)
   - \`keyTakeaway\`: یک جمله کوتاه «برداشت کلیدی از این پاراگراف»
6. \`glossary\`: ۸ تا ۱۴ اصطلاح تخصصی مهم و کلیدی از دل همین متن با \`englishTerm\`، \`persianEquivalent\` و \`explanationInContext\` (توضیح کاربرد همان اصطلاح دقیقاً در این مقاله).`;

      const response = await generateWithFallback(
        ai,
        buildParts(prompt, images, imageBase64, imageMimeType),
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              persianTitle: { type: Type.STRING },
              originalTitle: { type: Type.STRING },
              fieldOrCourse: { type: Type.STRING },
              executiveSummary: { type: Type.STRING },
              researchProblem: { type: Type.STRING },
              methodologySummary: { type: Type.STRING },
              keyFindings: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              strengthsAndLimitations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              paragraphs: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    sectionLabel: { type: Type.STRING },
                    originalEnglish: { type: Type.STRING },
                    persianTranslation: { type: Type.STRING },
                    keyTakeaway: { type: Type.STRING },
                  },
                  required: [
                    "sectionLabel",
                    "originalEnglish",
                    "persianTranslation",
                  ],
                },
              },
              glossary: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    englishTerm: { type: Type.STRING },
                    persianEquivalent: { type: Type.STRING },
                    explanationInContext: { type: Type.STRING },
                  },
                  required: [
                    "englishTerm",
                    "persianEquivalent",
                    "explanationInContext",
                  ],
                },
              },
            },
            required: [
              "persianTitle",
              "originalTitle",
              "fieldOrCourse",
              "executiveSummary",
              "researchProblem",
              "methodologySummary",
              "keyFindings",
              "strengthsAndLimitations",
              "paragraphs",
              "glossary",
            ],
          },
        },
        DEFAULT_TEXT_MODEL,
        90000
      );

      res.json(safeParseJson(response.text));
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 6i. Grounded Q&A on Translated Paper
  app.post("/api/ai/paper-qa", async (req, res) => {
    try {
      const { paperTitle = "", paperContext = "", question = "" } =
        req.body as {
          paperTitle?: string;
          paperContext?: string;
          question?: string;
        };

      if (!question.trim()) {
        res.status(400).json({ error: "لطفاً پرسش خود را درباره مقاله وارد کنید." });
        return;
      }

      const ai = getAiClient();
      const response = await generateWithFallback(
        ai,
        `مقاله یا فصل کتاب مورد بررسی: «${paperTitle}»
محتوای مقاله و ترجمه آن:
${paperContext.slice(0, 14000)}

پرسش دانشجو درباره همین مقاله:
${question.trim()}

به‌صورت دقیق، مستند به همین مقاله و به فارسی روان دانشگاهی پاسخ بده. اگر در متن مقاله به موضوعی اشاره مستقیم نشده، شفاف بگو و توضیح علمی تکمیلی بده.`,
        {
          systemInstruction: ACADEMIC_GUARDRAIL,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
        DEFAULT_TEXT_MODEL,
        45000
      );

      res.json({ answer: response.text || "" });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 6i-media. Real Academic & Scientific Image Resolver (Wikipedia / Wikimedia Commons — free, CORS-safe data URIs)
  interface AcademicImageCandidate {
    imageUrl: string;
    remoteUrl: string;
    title: string;
    sourceCredit: string;
  }

  const academicImageDataCache = new Map<string, string>();
  const WIKI_UA = {
    "User-Agent": "AcademicResearchStudio/2.0 (https://localhost; educational-research)",
  };

  function normalizeWikiUrl(raw?: string): string {
    if (!raw) return "";
    if (raw.startsWith("//")) return `https:${raw}`;
    return raw;
  }

  function scoreAcademicMediaItem(
    query: string,
    fileTitle: string,
    captionText: string,
    idx: number
  ): number {
    const titleLower = fileTitle.toLowerCase();
    const captionLower = captionText.toLowerCase();
    if (
      /logo|icon|symbol|commons-logo|wiki|flag_of|coat_of_arms|signature|stamp|portal|disambig|question_book|ambox|edit-clear|stub|map_of|blank_map/.test(
        titleLower
      )
    ) {
      return -100;
    }
    const qTokens = query
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06ff\s]+/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 3);

    let score = Math.max(0, 12 - idx);
    for (const tok of qTokens) {
      if (titleLower.includes(tok)) score += 18;
      if (captionLower.includes(tok)) score += 10;
    }
    if (/\.(jpe?g|png|webp)$/i.test(titleLower)) score += 10;
    if (/\.svg$/i.test(titleLower)) score -= 18;
    if (/diagram|schematic|structure|apparatus|instrument|device|model|cross.?section/.test(titleLower)) {
      score += 8;
    }
    if (/scientists?_are_working|portrait|person|headshot|building|campus/.test(titleLower)) {
      score -= 14;
    }
    return score;
  }

  async function downloadImageAsDataUrl(remoteUrl: string): Promise<string | null> {
    if (!remoteUrl) return null;
    const cached = academicImageDataCache.get(remoteUrl);
    if (cached) return cached;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      const res = await fetch(remoteUrl, {
        headers: WIKI_UA,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) return null;
      const ct = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (!ct.startsWith("image/") || ct === "image/svg+xml") return null;
      const arr = Buffer.from(await res.arrayBuffer());
      if (arr.length < 3000 || arr.length > 750_000) return null;
      const dataUrl = `data:${ct};base64,${arr.toString("base64")}`;
      if (academicImageDataCache.size >= 140) {
        const firstKey = academicImageDataCache.keys().next().value;
        if (firstKey) academicImageDataCache.delete(firstKey);
      }
      academicImageDataCache.set(remoteUrl, dataUrl);
      return dataUrl;
    } catch {
      return null;
    }
  }

  async function findAcademicImageCandidates(
    rawQuery: string,
    limit = 4,
    excludeRemoteUrls = new Set<string>()
  ): Promise<AcademicImageCandidate[]> {
    const query = rawQuery.trim();
    if (!query) return [];

    const scoredPool: Array<{
      remoteUrl: string;
      title: string;
      sourceCredit: string;
      score: number;
    }> = [];
    const seenUrls = new Set<string>();

    const tryWikiLang = async (lang: "en" | "fa", searchTerm: string) => {
      try {
        const osUrl = `https://${lang}.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(
          searchTerm
        )}&limit=3&format=json`;
        const osRes = await fetch(osUrl, { headers: WIKI_UA });
        if (!osRes.ok) return;
        const osJson = (await osRes.json()) as unknown[];
        const titles = Array.isArray(osJson?.[1])
          ? (osJson[1] as string[]).slice(0, 2)
          : [];

        for (const pageTitle of titles) {
          try {
            const mediaRes = await fetch(
              `https://${lang}.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(
                pageTitle
              )}`,
              { headers: WIKI_UA }
            );
            if (!mediaRes.ok) continue;
            const mediaJson = (await mediaRes.json()) as {
              items?: Array<{
                type?: string;
                title?: string;
                caption?: { text?: string };
                srcset?: Array<{ src?: string; scale?: string }>;
              }>;
            };
            const items = Array.isArray(mediaJson.items) ? mediaJson.items : [];
            items.forEach((it, idx) => {
              if (it.type !== "image" || !Array.isArray(it.srcset) || it.srcset.length === 0) {
                return;
              }
              const fTitle = String(it.title || "");
              const cap = String(it.caption?.text || "");
              const sc = scoreAcademicMediaItem(searchTerm, fTitle, cap, idx);
              if (sc < 0) return;
              // Pick medium crisp resolution (usually 1x or 1.5x -> ~640-960px wide)
              const chosen = it.srcset[Math.min(1, it.srcset.length - 1)] || it.srcset[0];
              const remoteUrl = normalizeWikiUrl(chosen?.src);
              if (!remoteUrl || seenUrls.has(remoteUrl) || excludeRemoteUrls.has(remoteUrl)) {
                return;
              }
              seenUrls.add(remoteUrl);
              scoredPool.push({
                remoteUrl,
                title: fTitle.replace(/^File:/i, "").replace(/_/g, " "),
                sourceCredit: `Wikimedia Commons · ${pageTitle}`,
                score: sc,
              });
            });
          } catch {
            // continue to next title
          }
        }
      } catch {
        // ignore network hiccup on secondary search
      }
    };

    const hasPersian = /[\u0600-\u06FF]/.test(query);
    if (hasPersian) {
      await tryWikiLang("fa", query);
      if (scoredPool.length < limit) {
        await tryWikiLang("en", query);
      }
    } else {
      await tryWikiLang("en", query);
    }

    // Fallback to Wikipedia generator=search pageimages if media-list was sparse
    if (scoredPool.length < limit) {
      try {
        const lang = hasPersian ? "fa" : "en";
        const url = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
          query
        )}&gsrlimit=5&prop=pageimages&piprop=thumbnail&pithumbsize=760&format=json`;
        const r = await fetch(url, { headers: WIKI_UA });
        if (r.ok) {
          const d = (await r.json()) as {
            query?: {
              pages?: Record<
                string,
                { title?: string; index?: number; thumbnail?: { source?: string } }
              >;
            };
          };
          const pages = Object.values(d?.query?.pages || {}).sort(
            (a, b) => (a.index || 0) - (b.index || 0)
          );
          for (const p of pages) {
            const remoteUrl = normalizeWikiUrl(p.thumbnail?.source);
            if (!remoteUrl || seenUrls.has(remoteUrl) || excludeRemoteUrls.has(remoteUrl)) {
              continue;
            }
            seenUrls.add(remoteUrl);
            scoredPool.push({
              remoteUrl,
              title: p.title || query,
              sourceCredit: `Wikipedia · ${p.title || query}`,
              score: 5,
            });
          }
        }
      } catch {
        // ignore fallback errors
      }
    }

    scoredPool.sort((a, b) => b.score - a.score);
    const resolved: AcademicImageCandidate[] = [];
    for (const cand of scoredPool.slice(0, Math.max(limit * 2, 6))) {
      if (resolved.length >= limit) break;
      const dataUrl = await downloadImageAsDataUrl(cand.remoteUrl);
      if (dataUrl) {
        resolved.push({
          imageUrl: dataUrl,
          remoteUrl: cand.remoteUrl,
          title: cand.title,
          sourceCredit: cand.sourceCredit,
        });
      }
    }
    return resolved;
  }

  app.post("/api/media/academic-images", async (req, res) => {
    try {
      const { query = "", limit = 4 } = req.body as {
        query?: string;
        limit?: number;
      };
      if (!query.trim()) {
        res.status(400).json({ error: "عبارت جست‌وجوی تصویر را وارد کنید." });
        return;
      }
      const candidates = await findAcademicImageCandidates(
        query.trim(),
        Math.min(6, Math.max(1, Number(limit) || 4))
      );
      res.json({ images: candidates });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 6j. Professional Research Paper — Stage 1: Academic Blueprint, Bilingual Abstracts & References
  app.post("/api/ai/research-paper-outline", async (req, res) => {
    try {
      const {
        topic = "",
        paperType = "term_paper",
        citationStyle = "APA 7",
        depth = "comprehensive",
        academicLevel = "کارشناسی",
        courseName = "",
        extraNotes = "",
        includeImages = true,
        images,
        imageBase64,
        imageMimeType,
      } = req.body as {
        topic?: string;
        paperType?: "term_paper" | "academic_article" | "proposal" | "case_study";
        citationStyle?: string;
        depth?: "standard" | "comprehensive" | "exhaustive";
        academicLevel?: string;
        courseName?: string;
        extraNotes?: string;
        includeImages?: boolean;
        images?: ImageInputPayload[];
        imageBase64?: string;
        imageMimeType?: string;
      };

      const hasImages =
        (Array.isArray(images) && images.length > 0) || Boolean(imageBase64);
      if (!topic.trim() && !extraNotes.trim() && !hasImages) {
        res.status(400).json({
          error: "لطفاً موضوع تحقیق یا فایل/متن منبع پژوهش را وارد کنید.",
        });
        return;
      }

      const ai = getAiClient();
      const targetChapters =
        depth === "standard" ? 4 : depth === "exhaustive" ? 7 : 5;

      const paperTypeInstruction =
        paperType === "academic_article"
          ? "قالب: **مقاله علمی-پژوهشی و مروری (Journal Article)** — ساختار دقیق شامل مقدمه و بیان مسئله، پیشینه پژوهش و مبانی نظری، روش‌شناسی، یافته‌ها و تحلیل تطبیقی، و بحث و نتیجه‌گیری."
          : paperType === "proposal"
          ? "قالب: **پروپوزال پژوهشی دانشگاهی (Research Proposal)** — ساختار دقیق شامل بیان مسئله و اهمیت پژوهش، اهداف و سوالات/فرضیه‌ها، پیشینه و چارچوب نظری، روش‌شناسی و ابزار گردآوری داده‌ها، و برنامه زمان‌بندی اجرایی (گانت) و نتایج مورد انتظار."
          : paperType === "case_study"
          ? "قالب: **گزارش تحلیلی و مطالعه موردی (Analytical Case Study)** — ساختار دقیق شامل معرفی موضوع و زمینه، تحلیل وضعیت موجود و داده‌ها، شناسایی چالش‌ها و ریشه‌یابی، مقایسه سناریوها و راهکارهای اجرایی."
          : "قالب: **تحقیق جامع دانشگاهی / کلاسی (Comprehensive Term Paper)** — ساختار فصلی کامل، تخصصی و استاندارد دانشگاهی از کلیات و بیان مسئله تا مبانی نظری، بررسی دقیق انواع/سازوکارها، تحلیل تطبیقی و جمع‌بندی نهایی.";

      const prompt = `به‌عنوان یک استاد راهنما و پژوهشگر برجسته دانشگاهی، ساختار کامل، عمیق، جذاب و آماده انتشار یک پژوهش رسمی دانشگاهی را با مشخصات زیر طراحی کن:
- موضوع پژوهش و درخواست دقیق دانشجو: ${topic.trim() || "بر اساس فایل/جزوه ضمیمه‌شده"}
- نام درس / حوزه علمی: ${courseName.trim() || "مرتبط با موضوع پژوهش"}
- مقطع تحصیلی: ${academicLevel}
- ${paperTypeInstruction}
- شیوه استناددهی (رفرنس‌نویسی): ${citationStyle}
- تعداد فصول دقیق برنامه (\`chaptersPlan\`): **دقیقاً ${targetChapters} فصل منسجم، غیرتکراری، تخصصی و با پیشرفت منطقی**
- درج تصاویر علمی واقعی در تحقیق: ${includeImages ? "بله — برای هر فصل، ۱ تا ۳ تصویر علمی دقیق و متمایز در \`suggestedFigures\` (با عبارت دقیق انگلیسی ویکی‌پدیا/علمی) مشخص کن" : "خیر"}
${extraNotes.trim() ? `- یادداشت‌ها، منابع یا الزامات خاص دانشجو/استاد (اجرای دقیق تک‌تک این خواسته‌ها الزامی است!):\n"""\n${extraNotes.trim().slice(0, 14000)}\n"""` : ""}

الزامات اکید آکادمیک و کیفی:
۱. **اجرای کامل خواسته‌های دانشجو**: اگر دانشجو به مصادیق، انواع یا تصاویر خاصی اشاره کرده (مثلاً «انواع میکروسکوپ همراه با عکس هر میکروسکوپ» یا موارد تخصصی خاص)، فصول و \`suggestedFigures\` باید تمام آن انواع را پوشش دهند تا هیچ موردی جا نیفتد!
۲. **عنوان رسمی فارسی و انگلیسی** (\`persianTitle\`, \`englishTitle\`): دقیق، علمی و دانشگاهی (هرگز نام هیچ سامانه یا ابزار هوش مصنوعی را نیاور).
۳. **چکیده فارسی ساختاریافته** (\`persianAbstract\`، حدود ۱۸۰ تا ۲۴۰ کلمه) و **چکیده انگلیسی علمی دقیق** (\`englishAbstract\`، حدود ۱۴۰ تا ۱۹۰ کلمه) شامل هدف پژوهش، روش، محورهای تحلیل و دستاورد اصلی.
۴. **کلیدواژه‌های تخصصی** (\`persianKeywords\` و \`englishKeywords\`: هر کدام ۵ تا ۷ کلیدواژه علمی استاندارد).
۵. **سوالات پژوهش** (\`researchQuestions\`: ۳ تا ۴ سوال دقیق) و **فرضیه‌ها یا گزاره‌های تحلیلی** (\`hypotheses\`: ۲ تا ۴ مورد) و **خلاصه روش‌شناسی** (\`methodologySummary\`).
۶. **نقشه فصول (\`chaptersPlan\`)**: دقیقاً ${targetChapters} فصل با شماره‌گذاری \`1..${targetChapters}\`، هر فصل دارای ۳ تا ۴ زیرعنوان دقیق (\`subheadings\`), هدف علمی فصل (\`goal\`), مشخص کردن \`includeTable\` (حداقل در ۲ فصل \`true\`)، \`includeFormulaOrModel\`، و آرایه \`suggestedFigures\` (در صورت فعال بودن تصاویر: ۱ تا ۲ عنوان دقیق انگلیسی برای یافتن عکس علمی واقعی در ویکی‌پدیا؛ مثلاً \`["Optical microscope", "Fluorescence microscope"]\` یا \`["Scanning electron microscope", "Transmission electron microscope"]\`).
۷. **فهرست منابع معتبر (\`references\`)**: ۸ تا ۱۲ منبع علمی شناخته‌شده، کتاب مرجع استاندارد دانشگاهی یا مقاله کلاسیک واقعی همین حوزه با قالب دقیق **${citationStyle}** (هر منبع دارای \`citationKey\` مثل \`[1]\` برای IEEE/Vancouver یا \`(نام خانوادگی، سال)\` برای APA/فارسی). از ساختن لینک یا DOI جعلی خودداری کن.
۸. تمام متن‌های فارسی باید با نثر رسمی، بی‌طرف، علمی، غنی و ویراسته دانشگاهی نوشته شوند.`;

      await withJsonKeepAlive(res, async () => {
        const response = await generateWithFallback(
          ai,
          buildParts(prompt, images, imageBase64, imageMimeType),
          {
            systemInstruction: RESEARCH_WRITER_SYSTEM_INSTRUCTION,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                persianTitle: { type: Type.STRING },
                englishTitle: { type: Type.STRING },
                persianAbstract: { type: Type.STRING },
                englishAbstract: { type: Type.STRING },
                persianKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                englishKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                researchQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                hypotheses: { type: Type.ARRAY, items: { type: Type.STRING } },
                methodologySummary: { type: Type.STRING },
                chaptersPlan: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      chapterNumber: { type: Type.INTEGER },
                      title: { type: Type.STRING },
                      goal: { type: Type.STRING },
                      subheadings: { type: Type.ARRAY, items: { type: Type.STRING } },
                      includeTable: { type: Type.BOOLEAN },
                      includeFormulaOrModel: { type: Type.BOOLEAN },
                      suggestedFigures: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                    required: [
                      "chapterNumber",
                      "title",
                      "goal",
                      "subheadings",
                      "includeTable",
                      "includeFormulaOrModel",
                      ...(includeImages ? ["suggestedFigures"] : []),
                    ],
                  },
                },
                overallConclusion: { type: Type.STRING },
                futureRecommendations: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                references: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.INTEGER },
                      citationKey: { type: Type.STRING },
                      formattedCitation: { type: Type.STRING },
                      type: { type: Type.STRING },
                      relevanceNote: { type: Type.STRING },
                    },
                    required: [
                      "id",
                      "citationKey",
                      "formattedCitation",
                      "type",
                    ],
                  },
                },
              },
              required: [
                "persianTitle",
                "englishTitle",
                "persianAbstract",
                "englishAbstract",
                "persianKeywords",
                "englishKeywords",
                "researchQuestions",
                "hypotheses",
                "methodologySummary",
                "chaptersPlan",
                "overallConclusion",
                "futureRecommendations",
                "references",
              ],
            },
          },
          DEFAULT_TEXT_MODEL,
          60000
        );

        const parsed = safeParseJson(response.text) as Record<string, unknown>;
        const rawPlan = Array.isArray(parsed.chaptersPlan) ? parsed.chaptersPlan : [];
        if (rawPlan.length === 0) {
          throw new Error("503 EMPTY_OUTLINE_PLAN");
        }
        const chaptersPlan = rawPlan.slice(0, 7).map((item, idx) => {
          const p = (item || {}) as Record<string, unknown>;
          return {
            chapterNumber: idx + 1,
            title: String(p.title || `فصل ${idx + 1}`),
            goal: String(p.goal || ""),
            subheadings: Array.isArray(p.subheadings)
              ? p.subheadings.map((s) => String(s))
              : [],
            includeTable: Boolean(p.includeTable),
            includeFormulaOrModel: Boolean(p.includeFormulaOrModel),
            suggestedFigures: Array.isArray(p.suggestedFigures)
              ? p.suggestedFigures.map((s) => String(s)).filter(Boolean).slice(0, 3)
              : [],
          };
        });

        const rawRefs = Array.isArray(parsed.references) ? parsed.references : [];
        const references = rawRefs.slice(0, 15).map((item, idx) => {
          const r = (item || {}) as Record<string, unknown>;
          const rawType = String(r.type || "book");
          const safeType =
            rawType === "journal" || rawType === "conference" || rawType === "report"
              ? rawType
              : "book";
          return {
            id: idx + 1,
            citationKey: String(r.citationKey || `[${idx + 1}]`),
            formattedCitation: String(r.formattedCitation || ""),
            type: safeType,
            relevanceNote: r.relevanceNote ? String(r.relevanceNote) : undefined,
          };
        });

        return {
          persianTitle: String(parsed.persianTitle || topic.trim() || "تحقیق علمی دانشگاهی"),
          englishTitle: String(parsed.englishTitle || ""),
          persianAbstract: String(parsed.persianAbstract || ""),
          englishAbstract: String(parsed.englishAbstract || ""),
          persianKeywords: Array.isArray(parsed.persianKeywords)
            ? parsed.persianKeywords.map(String)
            : [],
          englishKeywords: Array.isArray(parsed.englishKeywords)
            ? parsed.englishKeywords.map(String)
            : [],
          researchQuestions: Array.isArray(parsed.researchQuestions)
            ? parsed.researchQuestions.map(String)
            : [],
          hypotheses: Array.isArray(parsed.hypotheses)
            ? parsed.hypotheses.map(String)
            : [],
          methodologySummary: String(parsed.methodologySummary || ""),
          chaptersPlan,
          overallConclusion: String(parsed.overallConclusion || ""),
          futureRecommendations: Array.isArray(parsed.futureRecommendations)
            ? parsed.futureRecommendations.map(String)
            : [],
          references,
        };
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // Shared helper: normalize parsed research chapter & resolve embedded Wikimedia/Wikipedia photos
  async function normalizeAndResolveResearchChapter(
    parsed: {
      chapterNumber?: number;
      title?: string;
      bodyMarkdown?: string;
      keyFormulaLatex?: string;
      figures?: Array<{
        caption?: string;
        imageQuery?: string;
        explanation?: string;
      }>;
      chartData?: {
        title?: string;
        unit?: string;
        items?: Array<{ label?: string; value?: number; displayValue?: string }>;
      };
      tables?: Array<{ caption?: string; headers?: string[]; rows?: string[][] }>;
      analyticalInsight?: string;
      chapterConclusion?: string;
    },
    chapterPlan: {
      chapterNumber: number;
      title: string;
      suggestedFigures?: string[];
    },
    includeImages: boolean,
    excludeSet: Set<string>
  ) {
    const body = String(parsed.bodyMarkdown || "").trim();
    if (body.length < 60) {
      throw new Error("503 EMPTY_CHAPTER_BODY");
    }
    const wordCount = body ? body.split(/\s+/).length : 0;

    const resolvedFigures: Array<{
      id: string;
      caption: string;
      imageQuery: string;
      imageUrl?: string;
      remoteUrl?: string;
      sourceCredit?: string;
      explanation?: string;
    }> = [];

    if (includeImages) {
      const modelFigs = Array.isArray(parsed.figures)
        ? parsed.figures.filter((f) => f && (f.imageQuery || f.caption))
        : [];
      const fallbackSuggested = (chapterPlan.suggestedFigures || [])
        .filter(Boolean)
        .map((q) => ({
          caption: `تصویر علمی مرتبط با ${chapterPlan.title} (${q})`,
          imageQuery: q,
          explanation: `نمایی واقعی و مستند مرتبط با مبحث ${chapterPlan.title}.`,
        }));

      const requestedFigs: Array<{
        caption?: string;
        imageQuery?: string;
        explanation?: string;
      }> = [...modelFigs];
      for (const fb of fallbackSuggested) {
        if (requestedFigs.length >= 3) break;
        const dup = requestedFigs.some(
          (f) =>
            String(f.imageQuery || "")
              .toLowerCase()
              .trim() === fb.imageQuery.toLowerCase().trim()
        );
        if (!dup && requestedFigs.length < Math.max(1, fallbackSuggested.length)) {
          requestedFigs.push(fb);
        }
      }

      const batch = requestedFigs.slice(0, 3);
      const fetchedBatches = await Promise.all(
        batch.map(async (fig) => {
          const query = String(fig.imageQuery || fig.caption || "").trim();
          if (!query) return { fig, query, cands: [] as AcademicImageCandidate[] };
          try {
            const cands = await withTimeout(
              findAcademicImageCandidates(query, 2, excludeSet),
              7500,
              `img:${query}`
            );
            return { fig, query, cands };
          } catch {
            return { fig, query, cands: [] as AcademicImageCandidate[] };
          }
        })
      );

      for (let fIdx = 0; fIdx < fetchedBatches.length; fIdx++) {
        const { fig, query, cands } = fetchedBatches[fIdx];
        const best = cands.find((c) => !excludeSet.has(c.remoteUrl)) || cands[0];
        if (best) {
          excludeSet.add(best.remoteUrl);
          const cleanedCaption = String(fig.caption || best.title)
            .replace(/^شکل\s*[\d۰-۹]+[-ـ.][\d۰-۹]+\s*[:：\-]?\s*/, "")
            .trim();
          resolvedFigures.push({
            id: `fig_${chapterPlan.chapterNumber}_${fIdx + 1}_${Date.now()}`,
            caption: cleanedCaption || best.title,
            imageQuery: query,
            imageUrl: best.imageUrl,
            remoteUrl: best.remoteUrl,
            sourceCredit: best.sourceCredit,
            explanation: fig.explanation
              ? String(fig.explanation).trim()
              : undefined,
          });
        }
      }
    }

    const cleanChart =
      parsed.chartData &&
      parsed.chartData.title &&
      Array.isArray(parsed.chartData.items) &&
      parsed.chartData.items.length >= 2
        ? {
            title: String(parsed.chartData.title).trim(),
            unit: parsed.chartData.unit
              ? String(parsed.chartData.unit).trim()
              : undefined,
            items: parsed.chartData.items
              .slice(0, 7)
              .map((it) => ({
                label: String(it.label || "").trim(),
                value: Number(it.value) || 0,
                displayValue: it.displayValue
                  ? String(it.displayValue).trim()
                  : undefined,
              }))
              .filter((it) => it.label.length > 0),
          }
        : undefined;

    return {
      chapterNumber: chapterPlan.chapterNumber,
      title: parsed.title || chapterPlan.title,
      bodyMarkdown: body,
      keyFormulaLatex: parsed.keyFormulaLatex?.trim() || undefined,
      figures: resolvedFigures,
      chartData:
        cleanChart && cleanChart.items.length >= 2 ? cleanChart : undefined,
      tables: Array.isArray(parsed.tables)
        ? parsed.tables
            .filter((t) => Array.isArray(t.headers) && t.headers.length > 0)
            .map((t) => ({
              caption: String(t.caption || "جدول تحلیلی"),
              headers: (t.headers || []).map(String),
              rows: Array.isArray(t.rows)
                ? t.rows.map((r) => (Array.isArray(r) ? r.map(String) : []))
                : [],
            }))
        : [],
      analyticalInsight: parsed.analyticalInsight?.trim() || "",
      chapterConclusion: parsed.chapterConclusion?.trim() || "",
      wordCount,
    };
  }

  // 6k. Professional Research Paper — Stage 2 (Batched): Write 2–3 Coherent Chapters in One API Call
  // Reduces total API calls by ~55%, improves cross-chapter flow, and drastically lowers transient failure risk.
  app.post("/api/ai/research-paper-chapters-batch", async (req, res) => {
    try {
      const {
        persianTitle = "",
        paperType = "term_paper",
        citationStyle = "APA 7",
        academicLevel = "کارشناسی",
        courseName = "",
        chapterPlans = [],
        allChaptersSummary = [],
        previousSummary = "",
        referencesList = [],
        extraNotes = "",
        includeImages = true,
        usedImageUrls = [],
        images,
        imageBase64,
        imageMimeType,
      } = req.body as {
        persianTitle?: string;
        paperType?: string;
        citationStyle?: string;
        academicLevel?: string;
        courseName?: string;
        chapterPlans?: Array<{
          chapterNumber: number;
          title: string;
          goal: string;
          subheadings: string[];
          includeTable: boolean;
          includeFormulaOrModel: boolean;
          suggestedFigures?: string[];
        }>;
        allChaptersSummary?: Array<{ chapterNumber: number; title: string }>;
        previousSummary?: string;
        referencesList?: Array<{ citationKey: string; formattedCitation: string }>;
        extraNotes?: string;
        includeImages?: boolean;
        usedImageUrls?: string[];
        images?: ImageInputPayload[];
        imageBase64?: string;
        imageMimeType?: string;
      };

      const validPlans = Array.isArray(chapterPlans)
        ? chapterPlans.filter((p) => p && p.title).slice(0, 3)
        : [];
      if (validPlans.length === 0) {
        res.status(400).json({ error: "فهرست فصول مورد نظر ارسال نشده است." });
        return;
      }

      const ai = getAiClient();
      const refsBlock = referencesList
        .slice(0, 12)
        .map((r) => `${r.citationKey}: ${r.formattedCitation}`)
        .join("\n");
      const tocBlock = allChaptersSummary
        .map((c) => `فصل ${c.chapterNumber}: ${c.title}`)
        .join(" | ");

      const plansBlock = validPlans
        .map(
          (p) =>
            `### فصل ${p.chapterNumber}: ${p.title}
- هدف علمی: ${p.goal}
- زیربخش‌ها (با تیترهای \`## ${p.chapterNumber}-۱ ...\`, \`## ${p.chapterNumber}-۲ ...\`): ${(p.subheadings || []).join(" | ")}
- جدول علمی: ${p.includeTable ? "الزامی (یک جدول دقیق و مقایسه‌ای در tables)" : "در صورت نیاز"}
- فرمول/مدل ریاضی: ${p.includeFormulaOrModel ? "در صورت مرتبط بودن در keyFormulaLatex و متن" : "فقط در صورت لزوم"}
- تصاویر علمی پیشنهادی: ${
              includeImages
                ? (p.suggestedFigures || []).length > 0
                  ? (p.suggestedFigures || []).join(" | ")
                  : "۱ تا ۲ عبارت دقیق انگلیسی مقاله ویکی‌پدیا در figures"
                : "نیازی نیست"
            }`
        )
        .join("\n\n");

      const prompt = `اکنون متن کامل، عمیق، جذاب و آماده انتشار دانشگاهی **${validPlans.length} فصل زیر** از پژوهش «${persianTitle}» (قالب: ${paperType} | درس: ${courseName || "تخصصی"} | مقطع: ${academicLevel} | سبک استناد: ${citationStyle}) را به‌صورت یکپارچه و بدون تکرار بنویس.

ساختار کل پژوهش:
${tocBlock}
${previousSummary ? `\nخلاصه مطالب فصول پیشین (تکرار نکن و ادامه منطقی بده):\n${previousSummary}\n` : ""}

فصولی که باید در همین خروجی بنویسی (آرایه \`chapters\` دقیقاً شامل همین ${validPlans.length} فصل به ترتیب):
${plansBlock}
${refsBlock ? `\nفهرست منابع پژوهش (درون هر فصل با همین کلیدها استناد بده):\n${refsBlock}\n` : ""}
${extraNotes.trim() ? `\nمتن و خواسته‌های ویژه دانشجو (تک‌تک موارد را اعمال کن):\n"""\n${extraNotes.trim().slice(0, 7000)}\n"""\n` : ""}

الزامات اکید برای **هر فصل**:
۱. **عمق واقعی و نثر دانشگاهی**: برای هر فصل حدود **۵۰۰ تا ۷۵۰ کلمه فارسی** نثر رسمی، دقیق، فنی و روان بنویس (با سازوکارهای علمی دقیق، ارقام واقعی، مقایسه مستدل و اصطلاحات **بولد** با معادل انگلیسی کوتاه).
۲. **ارجاع درون‌متنی**: در هر فصل ۳ تا ۵ بار به کلیدهای منابع بالا و به شکل‌ها/جدول‌های همان فصل ارجاع بده.
۳. **تصاویر علمی واقعی (\`figures\`)**: ${
        includeImages
          ? "برای هر فصل ۱ تا ۲ شکل علمی متمایز با caption فارسی دقیق، imageQuery کوتاه انگلیسی (عنوان مقاله ویکی‌پدیا مثل \"Optical microscope\" یا \"Scanning electron microscope\") و explanation علمی بنویس."
          : "آرایه figures را خالی بگذار."
      }
۴. **نمودار مقایسه‌ای (\`chartData\`)**: در صورت وجود داده‌های عددی قابل مقایسه در هر فصل، یک chartData با ۳ تا ۵ ردیف عددی قرار بده.
۵. **نکته تحلیلی (\`analyticalInsight\`)** و **جمع‌بندی فصل (\`chapterConclusion\`)** دقیق بنویس و هرگز نام هیچ پلتفرم یا سامانه هوش مصنوعی را نیاور.`;

      await withJsonKeepAlive(res, async () => {
        const response = await generateWithFallback(
          ai,
          buildParts(prompt, images, imageBase64, imageMimeType),
          {
            systemInstruction: RESEARCH_WRITER_SYSTEM_INSTRUCTION,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                chapters: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      chapterNumber: { type: Type.INTEGER },
                      title: { type: Type.STRING },
                      bodyMarkdown: { type: Type.STRING },
                      keyFormulaLatex: { type: Type.STRING },
                      figures: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            caption: { type: Type.STRING },
                            imageQuery: { type: Type.STRING },
                            explanation: { type: Type.STRING },
                          },
                          required: ["caption", "imageQuery"],
                        },
                      },
                      chartData: {
                        type: Type.OBJECT,
                        properties: {
                          title: { type: Type.STRING },
                          unit: { type: Type.STRING },
                          items: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                label: { type: Type.STRING },
                                value: { type: Type.NUMBER },
                                displayValue: { type: Type.STRING },
                              },
                              required: ["label", "value"],
                            },
                          },
                        },
                      },
                      tables: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            caption: { type: Type.STRING },
                            headers: { type: Type.ARRAY, items: { type: Type.STRING } },
                            rows: {
                              type: Type.ARRAY,
                              items: { type: Type.ARRAY, items: { type: Type.STRING } },
                            },
                          },
                          required: ["caption", "headers", "rows"],
                        },
                      },
                      analyticalInsight: { type: Type.STRING },
                      chapterConclusion: { type: Type.STRING },
                    },
                    required: [
                      "chapterNumber",
                      "title",
                      "bodyMarkdown",
                      ...(includeImages ? ["figures"] : []),
                      "analyticalInsight",
                      "chapterConclusion",
                    ],
                  },
                },
              },
              required: ["chapters"],
            },
          },
          DEFAULT_TEXT_MODEL,
          75000
        );

        const parsedRoot = safeParseJson(response.text) as {
          chapters?: Array<Record<string, unknown>>;
        };
        const rawChapters = Array.isArray(parsedRoot.chapters)
          ? parsedRoot.chapters
          : [];
        if (rawChapters.length === 0) {
          throw new Error("503 EMPTY_BATCH_CHAPTERS");
        }

        const excludeSet = new Set<string>(
          Array.isArray(usedImageUrls) ? usedImageUrls.map(String) : []
        );
        const resolvedChapters = [];
        for (let i = 0; i < validPlans.length; i++) {
          const plan = validPlans[i];
          const match =
            rawChapters.find(
              (c) => Number(c?.chapterNumber) === plan.chapterNumber
            ) || rawChapters[i];
          if (!match) continue;
          try {
            const normalized = await normalizeAndResolveResearchChapter(
              match as Parameters<typeof normalizeAndResolveResearchChapter>[0],
              plan,
              includeImages,
              excludeSet
            );
            resolvedChapters.push(normalized);
          } catch {
            // Skip malformed single item; client recovery will fetch only the missing chapter
          }
        }

        if (resolvedChapters.length === 0) {
          throw new Error("503 EMPTY_BATCH_CHAPTERS");
        }

        return { chapters: resolvedChapters };
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 6l. Professional Research Paper — Stage 2 (Single Chapter): Regeneration, Expansion & Precision Fallback
  app.post("/api/ai/research-paper-chapter", async (req, res) => {
    try {
      const {
        persianTitle = "",
        paperType = "term_paper",
        citationStyle = "APA 7",
        academicLevel = "کارشناسی",
        courseName = "",
        chapterPlan,
        allChaptersSummary = [],
        previousSummary = "",
        referencesList = [],
        extraNotes = "",
        customInstruction = "",
        includeImages = true,
        usedImageUrls = [],
        images,
        imageBase64,
        imageMimeType,
      } = req.body as {
        persianTitle?: string;
        paperType?: string;
        citationStyle?: string;
        academicLevel?: string;
        courseName?: string;
        chapterPlan?: {
          chapterNumber: number;
          title: string;
          goal: string;
          subheadings: string[];
          includeTable: boolean;
          includeFormulaOrModel: boolean;
          suggestedFigures?: string[];
        };
        allChaptersSummary?: Array<{ chapterNumber: number; title: string }>;
        previousSummary?: string;
        referencesList?: Array<{ citationKey: string; formattedCitation: string }>;
        extraNotes?: string;
        customInstruction?: string;
        includeImages?: boolean;
        usedImageUrls?: string[];
        images?: ImageInputPayload[];
        imageBase64?: string;
        imageMimeType?: string;
      };

      if (!chapterPlan || !chapterPlan.title) {
        res.status(400).json({ error: "اطلاعات فصل مورد نظر ارسال نشده است." });
        return;
      }

      const ai = getAiClient();
      const refsBlock = referencesList
        .slice(0, 12)
        .map((r) => `${r.citationKey}: ${r.formattedCitation}`)
        .join("\n");
      const tocBlock = allChaptersSummary
        .map((c) => `فصل ${c.chapterNumber}: ${c.title}`)
        .join(" | ");
      const suggestedFigsBlock = (chapterPlan.suggestedFigures || []).join(" | ");

      const prompt = `اکنون متن کامل، عمیق، جذاب و در سطح انتشار دانشگاهی **فصل ${chapterPlan.chapterNumber}: ${chapterPlan.title}** از پژوهش «${persianTitle}» (قالب: ${paperType} | درس: ${courseName || "تخصصی"} | مقطع: ${academicLevel} | سبک استناد: ${citationStyle}) را بنویس.

ساختار کل پژوهش (برای پیوستگی و پرهیز از تکرار):
${tocBlock}
${previousSummary ? `\nخلاصه مطالب پوشش‌داده‌شده در فصول قبل (تکرار نکن و ادامه منطقی بده):\n${previousSummary}\n` : ""}

مشخصات دقیق همین فصل:
- عنوان فصل: ${chapterPlan.title}
- هدف علمی فصل: ${chapterPlan.goal}
- زیربخش‌هایی که باید با تیترهای شماره‌گذاری‌شده (\`## ${chapterPlan.chapterNumber}-۱ ...\`, \`## ${chapterPlan.chapterNumber}-۲ ...\`) به‌طور کامل و عمیق پوشش داده شوند:
${(chapterPlan.subheadings || []).map((s, i) => `  ${chapterPlan.chapterNumber}-${i + 1}. ${s}`).join("\n")}
- نیاز به جدول تحلیلی/مقایسه‌ای در این فصل: ${chapterPlan.includeTable ? "بله — حتماً یک جدول علمی دقیق، عددی و مقایسه‌ای پرمحتوا در آرایه tables قرار بده" : "در صورت افزایش وضوح علمی، جدول مقایسه اضافه کن"}
- نیاز به فرمول/مدل ریاضی در این فصل: ${chapterPlan.includeFormulaOrModel ? "بله — معادله یا مدل کلیدی این فصل را با LaTeX استاندارد در keyFormulaLatex و درون متن بیاور" : "فقط در صورت علمی و مرتبط بودن"}
- **تصاویر و شکل‌های علمی این فصل (\`figures\`)**: ${
        includeImages
          ? `بله — حتماً ۱ تا ۳ شکل علمی واقعی و مرتبط در آرایه \`figures\` تعریف کن! برای هر شکل، \`caption\` (عنوان فارسی علمی دقیق)، \`imageQuery\` (عبارت کوتاه و دقیق انگلیسیِ عنوان مقاله ویکی‌پدیا مثل "Optical microscope" یا "Scanning electron microscope" یا "Transmission electron microscope" یا "Atomic force microscope" تا عکس واقعی آن پیدا شود)، و \`explanation\` (توضیح ۱-۲ جمله‌ای علمی درباره آنچه در تصویر دیده می‌شود) بنویس.${
              suggestedFigsBlock ? ` تصاویر پیشنهادی این فصل: ${suggestedFigsBlock}` : ""
            }`
          : "نیازی به تصویر نیست (آرایه figures را خالی بگذار)."
      }
- **نمودار مقایسه‌ای کمی (\`chartData\`)**: اگر در این فصل داده‌های عددی قابل مقایسه وجود دارد (مثل قدرت تفکیک، بزرگ‌نمایی، راندمان، دقت، هزینه یا نرخ رشد در موارد مختلف)، یک \`chartData\` تمیز با ۳ تا ۶ ردیف عددی قرار بده تا نمودار میله‌ای رسمی چاپ شود.
${refsBlock ? `\nفهرست منابع این پژوهش (درون متن فصل حتماً به‌شکل طبیعی با همین کلیدهای استناد ارجاع بده):\n${refsBlock}\n` : ""}
${extraNotes.trim() ? `\nمتن، نکات و الزامات خاص دانشجو (تمامی خواسته‌ها را دقیقاً در متن و تصاویر اعمال کن):\n"""\n${extraNotes.trim().slice(0, 8000)}\n"""\n` : ""}
${customInstruction.trim() ? `\nدستور ویژه دانشجو برای بازنویسی/تکمیل این فصل:\n${customInstruction.trim()}\n` : ""}

الزامات اکید نگارش حرفه‌ای و جذاب (\`bodyMarkdown\`):
۱. **عمق واقعی و پرهیز از کلی‌گویی**: حدود **۵۵۰ تا ۸۵۰ کلمه فارسی** نثر رسمی، دقیق، فنی، متراکم و روان. به‌جای جملات کلیشه‌ای و تکرار، به سازوکارهای دقیق علمی، ارقام واقعی (مثلاً قدرت تفکیک نانومتری، ولتاژ، طول موج، مزایا، محدودیت‌ها و کاربردهای عینی) و مقایسه مستدل بپرداز.
۲. **خوانایی و ساختار حرفه‌ای**: هر زیربخش ۲ پاراگراف منسجم داشته باشد، اصطلاحات کلیدی را با **بولد** و معادل انگلیسی کوتاه برجسته کن و در صورت معرفی چند جزء یا مرحله از فهرست بولت‌دار دقیق استفاده کن.
۳. **ارجاع‌دهی درون‌متنی واقعی**: حداقل ۳ تا ۵ بار در جای مناسب از کلیدهای استناد منابع بالا (مثلاً \`[1]\` یا \`(نام، سال)\`) و همچنین به شکل‌ها و جدول‌های همین فصل (مثلاً «همان‌گونه که در شکل ${chapterPlan.chapterNumber}-۱ مشاهده می‌شود...») ارجاع بده.
۴. **نگارش بی‌نقص ریاضی**: در صورت وجود کسر حتماً \`\\frac{a}{b}\` و برای بردارها فقط \`\\vec{v}\` یا \`\\overrightarrow{AB}\` بنویس و هرگز واژه فارسی داخل \`$...$\` یا \`\\text{...}\` نگذار.
۵. **نکته تحلیلی کلیدی (\`analyticalInsight\`)** و **جمع‌بندی فصل (\`chapterConclusion\`)** دقیق و غیرتکراری بنویس. هرگز نام هیچ پلتفرم یا سامانه هوش مصنوعی را در متن نیاور.`;

      await withJsonKeepAlive(res, async () => {
        const response = await generateWithFallback(
          ai,
          buildParts(prompt, images, imageBase64, imageMimeType),
          {
            systemInstruction: RESEARCH_WRITER_SYSTEM_INSTRUCTION,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                chapterNumber: { type: Type.INTEGER },
                title: { type: Type.STRING },
                bodyMarkdown: { type: Type.STRING },
                keyFormulaLatex: { type: Type.STRING },
                figures: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      caption: { type: Type.STRING },
                      imageQuery: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                    },
                    required: ["caption", "imageQuery"],
                  },
                },
                chartData: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    unit: { type: Type.STRING },
                    items: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          label: { type: Type.STRING },
                          value: { type: Type.NUMBER },
                          displayValue: { type: Type.STRING },
                        },
                        required: ["label", "value"],
                      },
                    },
                  },
                },
                tables: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      caption: { type: Type.STRING },
                      headers: { type: Type.ARRAY, items: { type: Type.STRING } },
                      rows: {
                        type: Type.ARRAY,
                        items: { type: Type.ARRAY, items: { type: Type.STRING } },
                      },
                    },
                    required: ["caption", "headers", "rows"],
                  },
                },
                analyticalInsight: { type: Type.STRING },
                chapterConclusion: { type: Type.STRING },
              },
              required: [
                "chapterNumber",
                "title",
                "bodyMarkdown",
                ...(includeImages ? ["figures"] : []),
                "analyticalInsight",
                "chapterConclusion",
              ],
            },
          },
          DEFAULT_TEXT_MODEL,
          60000
        );

        const parsed = safeParseJson(response.text) as Parameters<
          typeof normalizeAndResolveResearchChapter
        >[0];
        const excludeSet = new Set<string>(
          Array.isArray(usedImageUrls) ? usedImageUrls.map(String) : []
        );
        return await normalizeAndResolveResearchChapter(
          parsed,
          chapterPlan,
          includeImages,
          excludeSet
        );
      });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 7. App build/version check for automatic PWA updates
  const serverBootBuildId = String(Date.now());
  app.get("/api/app-version", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    try {
      const fs = await import("fs");
      const swPath = path.resolve(__dirname, "dist", "sw.js");
      if (process.env.NODE_ENV === "production" && fs.existsSync(swPath)) {
        const stat = fs.statSync(swPath);
        res.json({ buildId: `${Math.round(stat.mtimeMs)}-${stat.size}` });
        return;
      }
    } catch {
      // ignore stat errors
    }
    res.json({ buildId: serverBootBuildId });
  });

  // Always prevent stale browser/CDN caching on Service Worker, manifest, and HTML entry
  app.use((req, res, next) => {
    const reqPath = req.path;
    if (
      reqPath === "/sw.js" ||
      reqPath === "/dev-sw.js" ||
      reqPath === "/registerSW.js" ||
      reqPath === "/manifest.webmanifest" ||
      reqPath === "/index.html" ||
      reqPath === "/"
    ) {
      res.setHeader(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, proxy-revalidate"
      );
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
    }
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true });
  });

  // Telegram Bot & University Group Chat Webhook + Setup
  registerTelegramBotRoutes(app, {
    getAiClient,
    generateWithFallback,
    defaultModel: DEFAULT_TEXT_MODEL,
  });

  return app;
}

async function startServer() {
  const app = createApiApp();
  const httpServer = http.createServer(app);

  // Self-healing kill-switch for any phone that previously installed /dev-sw.js
  const SW_KILL_SWITCH = `
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (event) {
  event.waitUntil(
    (typeof caches !== "undefined"
      ? caches.keys().then(function (keys) {
          return Promise.all(keys.map(function (k) { return caches.delete(k); }));
        })
      : Promise.resolve()
    )
      .then(function () { return self.registration.unregister(); })
      .then(function () { return self.clients.matchAll({ type: "window" }); })
      .then(function (clients) {
        clients.forEach(function (client) {
          if (client && typeof client.navigate === "function") {
            client.navigate(client.url);
          }
        });
      })
  );
});
`;
  app.get("/dev-sw.js", (_req, res) => {
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.send(SW_KILL_SWITCH);
  });

  // Vite Dev Middleware or Static Production Serving
  const distPath = path.resolve(__dirname, "dist");
  const hasBuiltDist = fs.existsSync(path.join(distPath, "index.html"));
  if (process.env.NODE_ENV !== "production" || !hasBuiltDist) {
    app.get("/sw.js", (_req, res) => {
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.send(SW_KILL_SWITCH);
    });

    const disableHmr = process.env.DISABLE_HMR === "true";

    if (disableHmr) {
      // When HMR is disabled, Vite 8 still injects /@vite/client which attempts to open a
      // WebSocket against a disabled WS server. Serve a clean, spec-compatible ESM shim
      // that supports CSS injection (updateStyle/removeStyle) without opening a WebSocket.
      const NO_HMR_CLIENT_SHIM = `
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
  }
  sheetsMap.delete(id);
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== "." && url[0] !== "/")) return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay extends HTMLElement {}
`;
      app.get("/@vite/client", (_req, res) => {
        res.setHeader("Content-Type", "application/javascript; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.send(NO_HMR_CLIENT_SHIM);
      });
    }

    // Start initializing Vite asynchronously while binding port 3000 immediately
    // so cold-start health checks and initial browser visits never hit 502 / connection refused.
    let viteMiddlewareHandler: express.RequestHandler | null = null;
    const viteReadyPromise = (async () => {
      const { createServer: createViteServer } = await import("vite");
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: disableHmr ? false : undefined,
          watch: disableHmr ? null : undefined,
        },
        appType: "spa",
      });
      viteMiddlewareHandler = vite.middlewares;
      return vite.middlewares;
    })();

    app.use((req, res, next) => {
      if (viteMiddlewareHandler) {
        viteMiddlewareHandler(req, res, next);
        return;
      }
      viteReadyPromise
        .then((mw) => mw(req, res, next))
        .catch((err) => next(err));
    });

    httpServer.listen(PORT, "0.0.0.0", () => {
      console.log(`DaneshYar server listening on http://0.0.0.0:${PORT}`);
    });
    await viteReadyPromise;
  } else {
    // Serve gzip-compressed JS/CSS/SVG/JSON static bundles (~75% smaller on mobile/VPN)
    const gzipCache = new Map<string, { buf: Buffer; mime: string }>();
    const COMPRESSIBLE_MIME: Record<string, string> = {
      ".js": "application/javascript; charset=utf-8",
      ".mjs": "application/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".svg": "image/svg+xml",
      ".json": "application/json; charset=utf-8",
      ".webmanifest": "application/manifest+json; charset=utf-8",
    };

    app.use((req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") {
        next();
        return;
      }
      const acceptEnc = String(req.headers["accept-encoding"] || "");
      if (!acceptEnc.includes("gzip")) {
        next();
        return;
      }
      const ext = path.extname(req.path).toLowerCase();
      const mime = COMPRESSIBLE_MIME[ext];
      if (!mime) {
        next();
        return;
      }
      const rel = req.path.replace(/^\/+/, "");
      const candidate = path.resolve(distPath, rel);
      if (!candidate.startsWith(distPath + path.sep) || !fs.existsSync(candidate)) {
        next();
        return;
      }
      try {
        let entry = gzipCache.get(candidate);
        if (!entry) {
          const raw = fs.readFileSync(candidate);
          if (raw.length < 1024) {
            next();
            return;
          }
          entry = {
            buf: zlib.gzipSync(raw, { level: zlib.constants.Z_DEFAULT_COMPRESSION }),
            mime,
          };
          if (gzipCache.size < 120) {
            gzipCache.set(candidate, entry);
          }
        }
        const base = path.basename(candidate);
        if (
          base === "sw.js" ||
          base === "registerSW.js" ||
          base === "manifest.webmanifest"
        ) {
          res.setHeader(
            "Cache-Control",
            "no-store, no-cache, must-revalidate, proxy-revalidate"
          );
          res.setHeader("Pragma", "no-cache");
          res.setHeader("Expires", "0");
        } else if (candidate.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        }
        res.setHeader("Content-Type", entry.mime);
        res.setHeader("Content-Encoding", "gzip");
        res.setHeader("Vary", "Accept-Encoding");
        res.setHeader("Content-Length", String(entry.buf.length));
        if (req.method === "HEAD") {
          res.status(200).end();
        } else {
          res.status(200).send(entry.buf);
        }
      } catch {
        next();
      }
    });

    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === "sw.js" ||
            base === "registerSW.js" ||
            base === "manifest.webmanifest" ||
            base === "index.html"
          ) {
            res.setHeader(
              "Cache-Control",
              "no-store, no-cache, must-revalidate, proxy-revalidate"
            );
            res.setHeader("Pragma", "no-cache");
            res.setHeader("Expires", "0");
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader(
              "Cache-Control",
              "public, max-age=31536000, immutable"
            );
          }
        },
      })
    );
    app.get("*", (req, res) => {
      // Never serve index.html with 200 text/html for missing static assets or API paths
      if (
        req.path.startsWith("/assets/") ||
        req.path.startsWith("/api/") ||
        /\.(?:js|mjs|css|map|png|jpg|jpeg|svg|ico|woff2?|json|webmanifest)$/i.test(
          req.path
        )
      ) {
        res.status(404).end();
        return;
      }
      res.setHeader(
        "Cache-Control",
        "no-store, no-cache, must-revalidate, proxy-revalidate"
      );
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      res.sendFile(path.join(distPath, "index.html"));
    });

    httpServer.listen(PORT, "0.0.0.0", () => {
      console.log(`DaneshYar server listening on http://0.0.0.0:${PORT}`);
    });
  }
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });
}

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  X,
  BookOpen,
  Library,
  Compass,
  ArrowUpLeft,
} from "lucide-react";
import {
  ModuleId,
  ModuleLaunchPreset,
  ReferenceBook,
  SavedStudyItem,
} from "../types/study";
import { REFERENCE_BOOKS } from "../data/referenceBooks";

export interface GlobalNavItem {
  id: ModuleId;
  label: string;
  description: string;
}

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  navItems: GlobalNavItem[];
  libraryItems: SavedStudyItem[];
  customBooks: ReferenceBook[];
  onNavigateModule: (id: ModuleId) => void;
  onOpenLibraryItem: (item: SavedStudyItem) => void;
  onLaunchBookTopic: (target: ModuleId, preset: ModuleLaunchPreset) => void;
}

const KIND_LABELS: Record<SavedStudyItem["payload"]["kind"], string> = {
  podcast: "تدریس صوتی",
  notes: "جزوه درسی",
  exam: "آزمون",
  summary: "خلاصه درس",
  concept_map: "نقشه مفهومی",
  solver: "حل مسئله",
  grader: "کارنامه تصحیح",
  research: "پژوهش و اسلاید",
  translation: "ترجمه مقاله",
};

export function GlobalSearchModal({
  open,
  onClose,
  navItems,
  libraryItems,
  customBooks,
  onNavigateModule,
  onOpenLibraryItem,
  onLaunchBookTopic,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    const t = window.setTimeout(() => inputRef.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const allBooks = useMemo(
    () => [...customBooks, ...REFERENCE_BOOKS],
    [customBooks]
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();

    const matchedModules = navItems
      .filter(
        (m) =>
          !q ||
          m.label.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q)
      )
      .slice(0, q ? 6 : 6);

    const matchedLibrary = libraryItems
      .filter(
        (item) =>
          !q ||
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          (KIND_LABELS[item.payload.kind] || "").includes(q)
      )
      .slice(0, 6);

    const matchedChapters: Array<{
      book: ReferenceBook;
      chapterTitle?: string;
      matchedTopics?: string;
    }> = [];

    if (q.length >= 2) {
      for (const book of allBooks) {
        if (matchedChapters.length >= 8) break;
        const bookMatches =
          book.title.toLowerCase().includes(q) ||
          book.author.toLowerCase().includes(q) ||
          book.category.toLowerCase().includes(q);

        let addedChapter = false;
        for (const ch of book.chapters || []) {
          if (matchedChapters.length >= 8) break;
          const chHit =
            ch.title.toLowerCase().includes(q) ||
            ch.topics.some((t) => t.toLowerCase().includes(q));
          if (chHit) {
            matchedChapters.push({
              book,
              chapterTitle: `فصل ${ch.number}: ${ch.title}`,
              matchedTopics: ch.topics.slice(0, 3).join("، "),
            });
            addedChapter = true;
          }
        }
        if (bookMatches && !addedChapter && matchedChapters.length < 8) {
          matchedChapters.push({
            book,
            matchedTopics: `${book.author} · ${book.category}`,
          });
        }
      }
    } else {
      for (const book of allBooks.slice(0, 4)) {
        matchedChapters.push({
          book,
          matchedTopics: `${book.author} · ${book.category}`,
        });
      }
    }

    return { matchedModules, matchedLibrary, matchedChapters };
  }, [query, navItems, libraryItems, allBooks]);

  if (!open) return null;

  const hasAnyResult =
    results.matchedModules.length > 0 ||
    results.matchedLibrary.length > 0 ||
    results.matchedChapters.length > 0;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-start justify-center pt-[8vh] px-4 bg-slate-950/55 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[78vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Header */}
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center gap-3">
          <Search className="w-5 h-5 text-[#0F4C81] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جست‌وجوی سریع در ابزارها، جزوه‌های ذخیره‌شده و کتاب‌های مرجع..."
            className="flex-1 text-sm bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="text-xs text-slate-400 hover:text-slate-700 px-1.5 py-0.5 cursor-pointer"
            >
              پاک کردن
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن جست‌وجو"
            className="p-1.5 text-slate-400 hover:text-slate-800 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results Body */}
        <div className="p-4 overflow-y-auto space-y-5">
          {!hasAnyResult ? (
            <div className="py-12 text-center text-sm text-slate-500">
              نتیجه‌ای برای «{query}» پیدا نشد. عبارت دیگری امتحان کنید.
            </div>
          ) : (
            <>
              {/* 1. Modules */}
              {results.matchedModules.length > 0 && (
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-400 px-1">
                    <Compass className="w-3.5 h-3.5" />
                    <span>ابزارها و بخش‌های دانش‌یار</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {results.matchedModules.map((mod) => (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => {
                          onNavigateModule(mod.id);
                          onClose();
                        }}
                        className="text-right p-3 rounded-xl bg-slate-50 hover:bg-[#0F4C81]/8 border border-slate-200/80 hover:border-[#0F4C81]/40 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {mod.label}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {mod.description}
                          </div>
                        </div>
                        <ArrowUpLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 2. Saved Library Items */}
              {results.matchedLibrary.length > 0 && (
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-400 px-1">
                    <Library className="w-3.5 h-3.5" />
                    <span>آرشیو و سوابق ذخیره‌شده من</span>
                  </div>
                  <div className="space-y-1.5">
                    {results.matchedLibrary.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onOpenLibraryItem(item);
                          onClose();
                        }}
                        className="w-full text-right px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-[#0F4C81]/8 border border-slate-200/80 hover:border-[#0F4C81]/40 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {item.subtitle}
                          </div>
                        </div>
                        <span className="shrink-0 px-2 py-0.5 text-[10px] font-bold text-[#0F4C81] bg-[#0F4C81]/10 rounded-md">
                          {KIND_LABELS[item.payload.kind]}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 3. Reference Books & Chapters */}
              {results.matchedChapters.length > 0 && (
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-400 px-1">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>کتابخانه کتب مرجع و سرفصل فصول</span>
                  </div>
                  <div className="space-y-1.5">
                    {results.matchedChapters.map((hit, idx) => (
                      <div
                        key={`${hit.book.id}-${idx}`}
                        className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {hit.chapterTitle
                              ? `${hit.book.title} — ${hit.chapterTitle}`
                              : hit.book.title}
                          </div>
                          {hit.matchedTopics && (
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              {hit.matchedTopics}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onLaunchBookTopic("podcast", {
                                key: Date.now(),
                                topic: hit.chapterTitle || hit.book.title,
                                textbook: hit.book.title,
                                courseName: hit.book.category,
                                extraNotes: hit.book.sourceNotes,
                                sourceMode: hit.book.isCustom ? "student_sources" : "textbook",
                              });
                              onClose();
                            }}
                            className="px-2.5 py-1 text-[10px] font-bold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] cursor-pointer"
                          >
                            تدریس صوتی
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onLaunchBookTopic("notes", {
                                key: Date.now(),
                                topic: hit.chapterTitle || hit.book.title,
                                textbook: hit.book.title,
                                courseName: hit.book.category,
                                extraNotes: hit.book.sourceNotes,
                                sourceMode: hit.book.isCustom ? "student_sources" : "textbook",
                              });
                              onClose();
                            }}
                            className="px-2.5 py-1 text-[10px] font-bold text-[#0F4C81] bg-white border border-[#0F4C81]/30 rounded-lg hover:bg-[#0F4C81]/5 cursor-pointer"
                          >
                            جزوه
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Hint */}
        <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-[11px] text-slate-400">
          <span>برای دسترسی سریع از هر صفحه، کلیدهای ترکیبی جست‌وجو را بزنید</span>
          <span>بستن با کلید خروج</span>
        </div>
      </div>
    </div>
  );
}

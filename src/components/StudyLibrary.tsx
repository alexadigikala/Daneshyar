import { useState } from "react";
import {
  Search,
  Trash2,
  ArrowUpLeft,
  FolderOpen,
} from "lucide-react";
import { ModuleId, SavedStudyItem } from "../types/study";
import { formatPersianDate } from "../utils/storage";

interface StudyLibraryProps {
  items: SavedStudyItem[];
  onOpenItem: (item: SavedStudyItem) => void;
  onDeleteItem: (id: string) => void;
  onNavigateModule: (mod: ModuleId) => void;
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

export function StudyLibrary({
  items,
  onOpenItem,
  onDeleteItem,
  onNavigateModule,
}: StudyLibraryProps) {
  const [filterKind, setFilterKind] = useState<string>("all");
  const [query, setQuery] = useState("");

  const filtered = items.filter((item) => {
    const matchesKind =
      filterKind === "all" || item.payload.kind === filterKind;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.subtitle.toLowerCase().includes(q);
    return matchesKind && matchesQuery;
  });

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              کتابخانه و سوابق مطالعه من
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              تمام جزوه‌ها، آزمون‌ها، خلاصه‌ها، مسائل حل‌شده و پادکست‌های تدریس ساخته‌شده به صورت خودکار در مرورگر شما ذخیره می‌شوند.
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {items.length} مورد ذخیره‌شده
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {[
              { key: "all", label: "همه" },
              { key: "podcast", label: "تدریس صوتی" },
              { key: "notes", label: "جزوه‌ها" },
              { key: "exam", label: "آزمون‌ها" },
              { key: "summary", label: "خلاصه‌ها" },
              { key: "concept_map", label: "نقشه‌های مفهومی" },
              { key: "solver", label: "حل مسائل" },
              { key: "grader", label: "کارنامه‌های تصحیح" },
              { key: "research", label: "پژوهش و اسلاید" },
              { key: "translation", label: "ترجمه مقالات" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterKind(tab.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filterKind === tab.key
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جست‌وجو در کتابخانه..."
              className="w-full pr-9 pl-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
            />
          </div>
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <FolderOpen className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900">
            {items.length === 0
              ? "کتابخانه مطالعه شما هنوز خالی است"
              : "موردی با این فیلتر یا جست‌وجو پیدا نشد"}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            با ساخت اولین پادکست تدریس، جزوه درسی یا آزمون، فایل آن به صورت خودکار اینجا قرار می‌گیرد تا هر زمان به آن برگردید.
          </p>
          {items.length === 0 && (
            <button
              type="button"
              onClick={() => onNavigateModule("podcast")}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] cursor-pointer"
            >
              <span>شروع با استودیوی تدریس صوتی</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-[#0F4C81]">
                    {KIND_LABELS[item.payload.kind]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate max-w-md">{item.subtitle}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {formatPersianDate(item.createdAt)}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  {item.title}
                </h3>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenItem(item)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F4C81] bg-[#0F4C81]/5 border border-[#0F4C81]/20 rounded-lg hover:bg-[#0F4C81]/10 cursor-pointer"
                >
                  <span>باز کردن</span>
                  <ArrowUpLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteItem(item.id)}
                  aria-label="حذف از کتابخانه"
                  className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

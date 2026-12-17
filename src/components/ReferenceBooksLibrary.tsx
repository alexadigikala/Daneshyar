import { useState } from "react";
import {
  BookOpen,
  Headphones,
  FileText,
  ClipboardCheck,
  Layers,
  Search,
  Plus,
  Trash2,
  X,
  ChevronLeft,
  MessageSquareText,
} from "lucide-react";
import {
  BookChapter,
  ModuleId,
  ModuleLaunchPreset,
  ReferenceBook,
} from "../types/study";
import { REFERENCE_BOOKS } from "../data/referenceBooks";
import { AcademicMarkdown } from "./AcademicMarkdown";

interface ReferenceBooksLibraryProps {
  customBooks: ReferenceBook[];
  onAddCustomBook: (book: ReferenceBook) => void;
  onDeleteCustomBook: (id: string) => void;
  onLaunchModule: (target: ModuleId, preset: ModuleLaunchPreset) => void;
}

function normalizePersianText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u200c\u064b-\u065f\u0670]/g, " ")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ة/g, "ه")
    .replace(/أ|إ|آ/g, "ا")
    .replace(/\s+/g, " ")
    .trim();
}

export function ReferenceBooksLibrary({
  customBooks,
  onAddCustomBook,
  onDeleteCustomBook,
  onLaunchModule,
}: ReferenceBooksLibraryProps) {
  const allBooks = [...customBooks, ...REFERENCE_BOOKS];
  const categories = [
    "همه",
    ...Array.from(new Set(allBooks.map((b) => b.category))),
  ];

  const [selectedCategory, setSelectedCategory] = useState("همه");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeBookId, setActiveBookId] = useState<string>(
    REFERENCE_BOOKS[0].id
  );
  const [showAddForm, setShowAddForm] = useState(false);

  // Add custom book state
  const [newTitle, setNewTitle] = useState("");
  const [newAuthor, setNewAuthor] = useState("");
  const [newCategory, setNewCategory] = useState("جزوه و منبع اختصاصی من");
  const [newLevel, setNewLevel] = useState("کارشناسی");
  const [newDescription, setNewDescription] = useState("");
  const [newChaptersText, setNewChaptersText] = useState("");
  const [newSourceNotes, setNewSourceNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const normalizedQuery = normalizePersianText(searchQuery);
  const queryTokens = normalizedQuery ? normalizedQuery.split(" ").filter(Boolean) : [];

  const matchesBookSearch = (b: ReferenceBook) => {
    if (queryTokens.length === 0) return true;
    const haystack = normalizePersianText(
      [
        b.title,
        b.author,
        b.category,
        b.description,
        ...b.chapters.flatMap((c) => [c.title, ...c.topics]),
      ].join(" ")
    );
    return queryTokens.every((token) => haystack.includes(token));
  };

  const allSearchMatches = allBooks.filter(matchesBookSearch);

  const filteredBooks = allSearchMatches.filter(
    (b) => selectedCategory === "همه" || b.category === selectedCategory
  );

  const activeBook =
    filteredBooks.find((b) => b.id === activeBookId) ||
    filteredBooks[0] ||
    allBooks.find((b) => b.id === activeBookId) ||
    allBooks[0];

  const handleSaveNewBook = () => {
    if (!newTitle.trim()) {
      setFormError("لطفاً عنوان کتاب یا جزوه مرجع را وارد کنید.");
      return;
    }
    const parsedChapters: BookChapter[] = newChaptersText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 40)
      .map((line, idx) => ({
        number: idx + 1,
        title: line,
        topics: [],
      }));

    const created: ReferenceBook = {
      id: `custom_book_${Date.now()}`,
      title: newTitle.trim(),
      author: newAuthor.trim() || "استاد درس / منبع شخصی",
      category: newCategory.trim() || "منبع شخصی",
      level: newLevel,
      description:
        newDescription.trim() ||
        "کتاب یا جزوه اختصاصی اضافه‌شده توسط دانشجو",
      chapters:
        parsedChapters.length > 0
          ? parsedChapters
          : [{ number: 1, title: newTitle.trim(), topics: [] }],
      sourceNotes: newSourceNotes.trim(),
      isCustom: true,
    };

    onAddCustomBook(created);
    setActiveBookId(created.id);
    setShowAddForm(false);
    setNewTitle("");
    setNewAuthor("");
    setNewDescription("");
    setNewChaptersText("");
    setNewSourceNotes("");
    setFormError(null);
  };

  const launchChapterAction = (
    target: ModuleId,
    book: ReferenceBook,
    chapter: BookChapter
  ) => {
    const topicsLine =
      chapter.topics.length > 0 ? ` (${chapter.topics.join("، ")})` : "";
    const extraSource = book.sourceNotes
      ? `\nمحتوای مرجع کتاب/جزوه:\n${book.sourceNotes.slice(0, 8000)}`
      : "";

    onLaunchModule(target, {
      key: Date.now(),
      topic: `فصل ${chapter.number}: ${chapter.title}${topicsLine}`,
      textbook: `${book.title} — ${book.author}`,
      courseName: book.title.split("—")[0].trim(),
      extraNotes: extraSource,
      sourceMode: book.sourceNotes ? "student_sources" : "textbook",
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Filter & Search Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              کتابخانه جامع کتاب‌های مرجع دانشگاهی (
              <span className="tabular-nums">{allBooks.length}</span> منبع در{" "}
              <span className="tabular-nums">{categories.length - 1}</span> گروه آموزشی)
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              کتاب مرجع یا درس دانشگاهی مورد نظرتان را انتخاب یا جست‌وجو کنید (مثل «فیزیک هالیدی»، «حسابان توماس»، «مدار سادیکو» یا «معادلات دیفرانسیل بویس») تا مستقیماً تدریس صوتی، جزوه PDF، آزمون یا خلاصه همان فصل ساخته شود.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showAddForm ? (
              <>
                <X className="w-4 h-4" />
                <span>بستن فرم</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>افزودن کتاب یا جزوه شخصی</span>
              </>
            )}
          </button>
        </div>

        {/* Add Custom Book Form */}
        {showAddForm && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              افزودن کتاب مرجع یا جزوه اساتید به کتابخانه شما
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="عنوان کتاب یا درس (مثلاً: حساب دیفرانسیل توماس یا مدار الکتریکی)"
                className="px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
              <input
                type="text"
                value={newAuthor}
                onChange={(e) => setNewAuthor(e.target.value)}
                placeholder="نویسنده یا استاد (اختیاری)"
                className="px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
              <select
                value={newLevel}
                onChange={(e) => setNewLevel(e.target.value)}
                className="px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              >
                <option value="کارشناسی">کارشناسی</option>
                <option value="کارشناسی ارشد">کارشناسی ارشد</option>
                <option value="دکتری و پژوهش">دکتری و پژوهش</option>
              </select>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  فهرست فصل‌ها (هر فصل در یک خط)
                </label>
                <textarea
                  rows={4}
                  value={newChaptersText}
                  onChange={(e) => setNewChaptersText(e.target.value)}
                  placeholder={"فصل اول: مفاهیم پایه\nفصل دوم: حرکت‌شناسی\nفصل سوم: قوانین نیوتن"}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  متن خلاصه کتاب یا جزوه استاد (اختیاری — برای تدریس دقیق از روی همین متن)
                </label>
                <textarea
                  rows={4}
                  value={newSourceNotes}
                  onChange={(e) => setNewSourceNotes(e.target.value)}
                  placeholder="متن یا نکات جزوه را اینجا جای‌گذاری کنید تا در تدریس صوتی و آزمون‌ساز استفاده شود..."
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
                />
              </div>
            </div>
            {formError && (
              <p className="text-xs text-red-700">{formError}</p>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveNewBook}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] cursor-pointer"
              >
                ذخیره در کتابخانه من
              </button>
            </div>
          </div>
        )}

        {/* Filter Bar & Search */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جست‌وجوی کتاب، نویسنده یا سرفصل (مثلاً: فیزیک هالیدی)..."
                className="w-full pr-9 pl-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F4C81]"
              />
            </div>

            {searchQuery.trim() && (
              <span className="text-xs text-slate-500 tabular-nums">
                {filteredBooks.length} کتاب یافت شد
                {selectedCategory !== "همه" &&
                  allSearchMatches.length > filteredBooks.length && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategory("همه")}
                      className="mr-2 text-[#0F4C81] font-semibold hover:underline cursor-pointer"
                    >
                      (نمایش در همه دسته‌ها: {allSearchMatches.length})
                    </button>
                  )}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {categories.map((cat) => {
              const catCount =
                cat === "همه"
                  ? allBooks.length
                  : allBooks.filter((b) => b.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    selectedCategory === cat
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {cat}{" "}
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    ({catCount})
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Master-Detail Catalog View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Book List (4 cols) */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 lg:max-h-[760px] lg:overflow-y-auto">
          {filteredBooks.length === 0 ? (
            <div className="p-6 text-center space-y-3">
              <p className="text-xs text-slate-600">
                کتابی با عبارت «{searchQuery}» در این دسته یافت نشد.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {selectedCategory !== "همه" && allSearchMatches.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory("همه")}
                    className="px-3 py-1.5 text-xs font-semibold text-[#0F4C81] bg-[#0F4C81]/10 rounded-lg hover:bg-[#0F4C81]/15 cursor-pointer"
                  >
                    جست‌وجو در همه کتاب‌ها ({allSearchMatches.length})
                  </button>
                )}
                {searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchModule("podcast", {
                        key: Date.now(),
                        topic: `تدریس جامع سرفصل‌های کتاب «${searchQuery.trim()}»`,
                        textbook: searchQuery.trim(),
                        courseName: searchQuery.trim(),
                        sourceMode: "textbook",
                      })
                    }
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] cursor-pointer"
                  >
                    تدریس مستقیم با عنوان «{searchQuery.trim()}»
                  </button>
                )}
                {searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewTitle(searchQuery.trim());
                      setShowAddForm(true);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                  >
                    افزودن به کتابخانه
                  </button>
                )}
              </div>
            </div>
          ) : (
            filteredBooks.map((book) => {
              const isSelected = activeBook?.id === book.id;
              return (
                <div
                  key={book.id}
                  onClick={() => setActiveBookId(book.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setActiveBookId(book.id);
                    }
                  }}
                  className={`p-4 transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                    isSelected ? "bg-[#0F4C81]/5" : "hover:bg-slate-50"
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <span className="font-semibold text-[#0F4C81]">
                        {book.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{book.level}</span>
                      {book.isCustom && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 font-semibold">
                            منبع شخصی شما
                          </span>
                        </>
                      )}
                    </div>
                    <h3
                      className={`text-sm font-bold leading-snug ${
                        isSelected ? "text-[#0F4C81]" : "text-slate-900"
                      }`}
                    >
                      {book.title}
                    </h3>
                    <p className="text-xs text-slate-500 truncate">
                      {book.author} ·{" "}
                      <span className="tabular-nums">
                        {book.chapters.length} فصل
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 mt-1">
                    {book.isCustom && (
                      <button
                        type="button"
                        aria-label="حذف کتاب شخصی"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCustomBook(book.id);
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <ChevronLeft
                      className={`w-4 h-4 ${
                        isSelected ? "text-[#0F4C81]" : "text-slate-400"
                      }`}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Active Book Syllabus & 1-Click Actions (8 cols) */}
        {activeBook && (
          <div className="lg:col-span-8 lg:sticky lg:top-20 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
            <header className="pb-5 border-b border-slate-100 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <BookOpen className="w-4 h-4 text-[#0F4C81]" />
                <span>{activeBook.category}</span>
                <span aria-hidden="true">·</span>
                <span>{activeBook.author}</span>
                <span aria-hidden="true">·</span>
                <span>{activeBook.level}</span>
              </div>
              <h3 className="text-xl font-extrabold text-slate-900">
                {activeBook.title}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {activeBook.description}
              </p>
            </header>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900">
                  فهرست فصل‌ها و شروع مستقیم آموزش
                </h4>
                <span className="text-xs text-slate-500 tabular-nums">
                  {activeBook.chapters.length} فصل
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {activeBook.chapters.map((chapter) => (
                  <div key={chapter.number} className="py-5 space-y-3.5">
                    <div className="space-y-2">
                      <h5 className="text-sm font-bold text-slate-900">
                        فصل {chapter.number}. {chapter.title}
                      </h5>
                      {chapter.topics.length > 0 && (
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {chapter.topics.join(" · ")}
                        </p>
                      )}
                      {chapter.keyFormulas && chapter.keyFormulas.length > 0 && (
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          {chapter.keyFormulas.map((f, i) => (
                            <span
                              key={i}
                              className="text-xs bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-1.5 text-slate-800"
                            >
                              <AcademicMarkdown content={f} inline />
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          launchChapterAction("podcast", activeBook, chapter)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] transition-colors cursor-pointer"
                      >
                        <Headphones className="w-3.5 h-3.5" />
                        <span>تدریس صوتی</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          launchChapterAction("tutor", activeBook, chapter)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F4C81] bg-[#0F4C81]/5 border border-[#0F4C81]/20 rounded-lg hover:bg-[#0F4C81]/10 transition-colors cursor-pointer"
                      >
                        <MessageSquareText className="w-3.5 h-3.5 text-[#0F4C81]" />
                        <span>استاد آنلاین</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          launchChapterAction("notes", activeBook, chapter)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#0F4C81]" />
                        <span>جزوه PDF</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          launchChapterAction("exam", activeBook, chapter)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5 text-[#0F4C81]" />
                        <span>آزمون</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          launchChapterAction("summary", activeBook, chapter)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5 text-[#0F4C81]" />
                        <span>خلاصه</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

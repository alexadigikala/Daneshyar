import { Suspense, lazy, useEffect, useState } from "react";
import {
  Headphones,
  FileText,
  ClipboardCheck,
  Layers,
  Calculator,
  Library,
  BookOpen,
  Menu,
  X,
  GraduationCap,
  LogIn,
  LogOut,
  Cloud,
  MessageSquareText,
  Mic,
  FileCheck2,
  Presentation,
  Languages,
  Search,
  Sun,
  Moon,
  FlaskConical,
  GitBranch,
  LineChart,
  ScrollText,
} from "lucide-react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from "firebase/auth";
import { auth, googleProvider } from "./firebase";
import {
  ConceptMapData,
  ExamData,
  GradedPaperData,
  ModuleId,
  ModuleLaunchPreset,
  NotesData,
  PodcastData,
  ReferenceBook,
  ResearchDeckData,
  FullResearchPaperData,
  SavedItemPayload,
  SavedStudyItem,
  SolutionData,
  SummaryData,
  TranslatedPaperData,
} from "./types/study";
import { AcademicTutorChat } from "./components/AcademicTutorChat";

const loadVoiceTutorStudio = () =>
  import("./components/VoiceTutorStudio").then((m) => ({
    default: m.VoiceTutorStudio,
  }));
const loadReferenceBooksLibrary = () =>
  import("./components/ReferenceBooksLibrary").then((m) => ({
    default: m.ReferenceBooksLibrary,
  }));
const loadPodcastStudio = () =>
  import("./components/PodcastStudio").then((m) => ({
    default: m.PodcastStudio,
  }));
const loadNoteBuilder = () =>
  import("./components/NoteBuilder").then((m) => ({
    default: m.NoteBuilder,
  }));
const loadExamBuilder = () =>
  import("./components/ExamBuilder").then((m) => ({
    default: m.ExamBuilder,
  }));
const loadSummarizer = () =>
  import("./components/Summarizer").then((m) => ({
    default: m.Summarizer,
  }));
const loadConceptMapBuilder = () =>
  import("./components/ConceptMapBuilder").then((m) => ({
    default: m.ConceptMapBuilder,
  }));
const loadProblemSolver = () =>
  import("./components/ProblemSolver").then((m) => ({
    default: m.ProblemSolver,
  }));
const loadHandwrittenGrader = () =>
  import("./components/HandwrittenGrader").then((m) => ({
    default: m.HandwrittenGrader,
  }));
const loadResearchSlideStudio = () =>
  import("./components/ResearchSlideStudio").then((m) => ({
    default: m.ResearchSlideStudio,
  }));
const loadResearchPaperStudio = () =>
  import("./components/ResearchPaperStudio").then((m) => ({
    default: m.ResearchPaperStudio,
  }));
const loadPaperTranslatorStudio = () =>
  import("./components/PaperTranslatorStudio").then((m) => ({
    default: m.PaperTranslatorStudio,
  }));
const loadInteractiveScienceLab = () =>
  import("./components/InteractiveScienceLab").then((m) => ({
    default: m.InteractiveScienceLab,
  }));
const loadGraphPlotterStudio = () =>
  import("./components/GraphPlotterStudio").then((m) => ({
    default: m.GraphPlotterStudio,
  }));
const loadStudyLibrary = () =>
  import("./components/StudyLibrary").then((m) => ({
    default: m.StudyLibrary,
  }));
const loadGlobalSearchModal = () =>
  import("./components/GlobalSearchModal").then((m) => ({
    default: m.GlobalSearchModal,
  }));

const VoiceTutorStudio = lazy(loadVoiceTutorStudio);
const ReferenceBooksLibrary = lazy(loadReferenceBooksLibrary);
const PodcastStudio = lazy(loadPodcastStudio);
const NoteBuilder = lazy(loadNoteBuilder);
const ExamBuilder = lazy(loadExamBuilder);
const Summarizer = lazy(loadSummarizer);
const ConceptMapBuilder = lazy(loadConceptMapBuilder);
const ProblemSolver = lazy(loadProblemSolver);
const HandwrittenGrader = lazy(loadHandwrittenGrader);
const ResearchSlideStudio = lazy(loadResearchSlideStudio);
const ResearchPaperStudio = lazy(loadResearchPaperStudio);
const PaperTranslatorStudio = lazy(loadPaperTranslatorStudio);
const InteractiveScienceLab = lazy(loadInteractiveScienceLab);
const GraphPlotterStudio = lazy(loadGraphPlotterStudio);
const StudyLibrary = lazy(loadStudyLibrary);
const GlobalSearchModal = lazy(loadGlobalSearchModal);

const MODULE_PREFETCHERS: Partial<Record<ModuleId, () => Promise<unknown>>> = {
  voice_tutor: loadVoiceTutorStudio,
  books: loadReferenceBooksLibrary,
  podcast: loadPodcastStudio,
  notes: loadNoteBuilder,
  exam: loadExamBuilder,
  summary: loadSummarizer,
  concept_map: loadConceptMapBuilder,
  solver: loadProblemSolver,
  grader: loadHandwrittenGrader,
  research: loadResearchSlideStudio,
  research_paper: loadResearchPaperStudio,
  translator: loadPaperTranslatorStudio,
  lab: loadInteractiveScienceLab,
  graphing: loadGraphPlotterStudio,
  library: loadStudyLibrary,
};

function prefetchModule(id: ModuleId) {
  const loader = MODULE_PREFETCHERS[id];
  if (loader) {
    void loader().catch(() => {});
  }
}

function ModuleLoadingFallback() {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 animate-pulse">
      <div className="h-5 w-44 bg-slate-200 rounded-lg" />
      <div className="h-3 w-72 max-w-full bg-slate-100 rounded-lg" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
        <div className="h-24 bg-slate-100 rounded-xl" />
        <div className="h-24 bg-slate-100 rounded-xl" />
      </div>
    </div>
  );
}
import {
  OfflineIndicator,
  PWAInstallButton,
  PWAUpdateBanner,
  PWAUpdateCheckButton,
} from "./components/PWAInstallButton";
import {
  deleteFromLibrary,
  loadLibrary,
  saveToLibrary,
} from "./utils/storage";
import {
  deleteCloudCustomBook,
  deleteCloudStudyItem,
  ensureUserProfile,
  fetchCloudCustomBooks,
  fetchCloudStudyItems,
  loadLocalCustomBooks,
  saveCloudCustomBook,
  saveCloudStudyItem,
  saveLocalCustomBooks,
} from "./utils/cloudSync";

interface NavItem {
  id: ModuleId;
  label: string;
  description: string;
  icon: typeof Headphones;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: "tutor",
    label: "استاد آنلاین (چت درسی)",
    description: "پاسخ‌گویی هوشمند با متن، عکس و ویس",
    icon: MessageSquareText,
  },
  {
    id: "voice_tutor",
    label: "استاد صوتی زنده",
    description: "مکالمه صوتی و تخته زنده همزمان",
    icon: Mic,
  },
  {
    id: "books",
    label: "کتابخانه کتاب‌های مرجع",
    description: "کتب دانشگاهی و سرفصل فصول",
    icon: BookOpen,
  },
  {
    id: "podcast",
    label: "تدریس پادکست‌محور",
    description: "کلاس صوتی و منابع خود دانشجو",
    icon: Headphones,
  },
  {
    id: "notes",
    label: "جزوه‌ساز و PDF",
    description: "تدوین جزوه استاندارد چاپی",
    icon: FileText,
  },
  {
    id: "exam",
    label: "آزمون‌ساز هوشمند",
    description: "طراحی و تصحیح آزمون درس",
    icon: ClipboardCheck,
  },
  {
    id: "summary",
    label: "خلاصه‌ساز درس",
    description: "مرور سریع و فلش‌کارت",
    icon: Layers,
  },
  {
    id: "concept_map",
    label: "نقشه مفهومی و فرمول‌نامه",
    description: "درخت مفاهیم و برگه شب امتحان",
    icon: GitBranch,
  },
  {
    id: "solver",
    label: "حل گام‌به‌گام مسائل",
    description: "تحلیل سوال با متن یا عکس",
    icon: Calculator,
  },
  {
    id: "grader",
    label: "مصحح برگه دست‌نویس",
    description: "تصحیح خط‌به‌خط و نمره‌دهی دقیق",
    icon: FileCheck2,
  },
  {
    id: "research_paper",
    label: "تحقیق‌ساز و مقاله‌نویس",
    description: "تحقیق کلاسی، مقاله، پروپوزال و Word/PDF",
    icon: ScrollText,
  },
  {
    id: "research",
    label: "پژوهش، آزمایشگاه و اسلاید",
    description: "گزارش کار، مقاله و ارائه کلاسی",
    icon: Presentation,
  },
  {
    id: "translator",
    label: "مترجم و تحلیل مقاله انگلیسی",
    description: "ترجمه دوزبانه، واژه‌نامه و پرسش‌وپاسخ",
    icon: Languages,
  },
  {
    id: "lab",
    label: "آزمایشگاه ریاضی و فیزیک",
    description: "۱۰ شبیه‌ساز زنده فیزیک و ریاضی",
    icon: FlaskConical,
  },
  {
    id: "graphing",
    label: "سیستم رسم نمودار حرفه‌ای",
    description: "دکارتی، قطبی، پارامتری و رگرسیون",
    icon: LineChart,
  },
  {
    id: "library",
    label: "آرشیو و سوابق من",
    description: "جزوه‌ها و پادکست‌های ذخیره‌شده",
    icon: Library,
  },
];

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleId>("tutor");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const [libraryItems, setLibraryItems] = useState<SavedStudyItem[]>(() =>
    loadLibrary()
  );
  const [customBooks, setCustomBooks] = useState<ReferenceBook[]>(() =>
    loadLocalCustomBooks()
  );

  const [openedPodcast, setOpenedPodcast] = useState<PodcastData | null>(null);
  const [openedNotes, setOpenedNotes] = useState<NotesData | null>(null);
  const [openedExam, setOpenedExam] = useState<ExamData | null>(null);
  const [openedSummary, setOpenedSummary] = useState<SummaryData | null>(null);
  const [openedConceptMap, setOpenedConceptMap] =
    useState<ConceptMapData | null>(null);
  const [openedSolution, setOpenedSolution] = useState<SolutionData | null>(
    null
  );
  const [openedGradedPaper, setOpenedGradedPaper] =
    useState<GradedPaperData | null>(null);
  const [openedResearchDeck, setOpenedResearchDeck] =
    useState<ResearchDeckData | null>(null);
  const [openedResearchPaper, setOpenedResearchPaper] =
    useState<FullResearchPaperData | null>(null);
  const [openedTranslation, setOpenedTranslation] =
    useState<TranslatedPaperData | null>(null);

  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem("daneshyar_theme_v1") === "dark";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDarkMode);
    try {
      localStorage.setItem("daneshyar_theme_v1", isDarkMode ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  }, [isDarkMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setGlobalSearchOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const [tutorPreset, setTutorPreset] = useState<ModuleLaunchPreset | null>(
    null
  );
  const [podcastPreset, setPodcastPreset] =
    useState<ModuleLaunchPreset | null>(null);
  const [notesPreset, setNotesPreset] = useState<ModuleLaunchPreset | null>(
    null
  );
  const [examPreset, setExamPreset] = useState<ModuleLaunchPreset | null>(null);
  const [summaryPreset, setSummaryPreset] =
    useState<ModuleLaunchPreset | null>(null);
  const [conceptMapPreset, setConceptMapPreset] =
    useState<ModuleLaunchPreset | null>(null);
  const [researchPaperPreset, setResearchPaperPreset] =
    useState<ModuleLaunchPreset | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    let cancelled = false;
    const syncFromCloud = async () => {
      try {
        await ensureUserProfile(user);
        const [cloudItems, cloudBooks] = await Promise.all([
          fetchCloudStudyItems(user.uid),
          fetchCloudCustomBooks(user.uid),
        ]);
        if (cancelled) return;
        setCloudError(null);
        if (cloudItems.length > 0) {
          setLibraryItems(cloudItems);
        }
        if (cloudBooks.length > 0) {
          setCustomBooks(cloudBooks);
        }
      } catch (err) {
        if (!cancelled) {
          console.error("Cloud sync error:", err);
          setCloudError(
            "همگام‌سازی ابری با خطا مواجه شد؛ داده‌ها به صورت محلی محفوظ هستند."
          );
        }
      }
    };

    void syncFromCloud();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setCloudError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error("Google Sign-In error:", err);
      setCloudError(
        "پنجره ورود گوگل بسته یا مسدود شد. اگر در مرورگر مسدود شده، اجازه باز شدن پنجره (Popup) را بدهید."
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      setLibraryItems(loadLibrary());
      setCustomBooks(loadLocalCustomBooks());
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSave = (
    title: string,
    subtitle: string,
    payload: SavedItemPayload,
    existingId?: string
  ) => {
    const id = existingId || `${payload.kind}_${Date.now()}`;
    const item: SavedStudyItem = {
      id,
      title,
      subtitle,
      createdAt: new Date().toISOString(),
      payload,
    };
    const updated = saveToLibrary(item);
    setLibraryItems(updated);

    if (user?.uid && user.emailVerified) {
      void saveCloudStudyItem(user.uid, item).catch((err) => {
        console.error(err);
        setCloudError("ذخیره در فضای ابری انجام نشد (نسخه محلی ذخیره شد).");
      });
    }
  };

  const handleDelete = (id: string) => {
    setLibraryItems(deleteFromLibrary(id));
    if (user?.uid && user.emailVerified) {
      void deleteCloudStudyItem(user.uid, id).catch((err) => {
        console.error(err);
      });
    }
  };

  const handleAddCustomBook = (book: ReferenceBook) => {
    const next = [book, ...customBooks.filter((b) => b.id !== book.id)];
    setCustomBooks(next);
    saveLocalCustomBooks(next);
    if (user?.uid && user.emailVerified) {
      void saveCloudCustomBook(user.uid, book).catch((err) => {
        console.error(err);
      });
    }
  };

  const handleDeleteCustomBook = (id: string) => {
    const next = customBooks.filter((b) => b.id !== id);
    setCustomBooks(next);
    saveLocalCustomBooks(next);
    if (user?.uid && user.emailVerified) {
      void deleteCloudCustomBook(user.uid, id).catch((err) => {
        console.error(err);
      });
    }
  };

  const handleOpenLibraryItem = (item: SavedStudyItem) => {
    const { payload } = item;
    if (payload.kind === "podcast") {
      setOpenedPodcast(payload.data);
      setActiveModule("podcast");
    } else if (payload.kind === "notes") {
      setOpenedNotes(payload.data);
      setActiveModule("notes");
    } else if (payload.kind === "exam") {
      setOpenedExam(payload.data);
      setActiveModule("exam");
    } else if (payload.kind === "summary") {
      setOpenedSummary(payload.data);
      setActiveModule("summary");
    } else if (payload.kind === "concept_map") {
      setOpenedConceptMap(payload.data);
      setActiveModule("concept_map");
    } else if (payload.kind === "solver") {
      setOpenedSolution(payload.data);
      setActiveModule("solver");
    } else if (payload.kind === "grader") {
      setOpenedGradedPaper(payload.data);
      setActiveModule("grader");
    } else if (payload.kind === "research") {
      if (
        payload.data &&
        "schemaType" in payload.data &&
        payload.data.schemaType === "full_research_paper"
      ) {
        setOpenedResearchPaper(payload.data);
        setActiveModule("research_paper");
      } else {
        setOpenedResearchDeck(payload.data as ResearchDeckData);
        setActiveModule("research");
      }
    } else if (payload.kind === "translation") {
      setOpenedTranslation(payload.data);
      setActiveModule("translator");
    }
  };

  const handleLaunchFromBook = (target: ModuleId, preset: ModuleLaunchPreset) => {
    if (target === "tutor") {
      setTutorPreset(preset);
      setActiveModule("tutor");
    } else if (target === "podcast") {
      setPodcastPreset(preset);
      setActiveModule("podcast");
    } else if (target === "notes") {
      setNotesPreset(preset);
      setActiveModule("notes");
    } else if (target === "exam") {
      setExamPreset(preset);
      setActiveModule("exam");
    } else if (target === "summary") {
      setSummaryPreset(preset);
      setActiveModule("summary");
    } else if (target === "concept_map") {
      setConceptMapPreset(preset);
      setActiveModule("concept_map");
    } else if (target === "research_paper") {
      setResearchPaperPreset(preset);
      setActiveModule("research_paper");
    } else {
      setActiveModule(target);
    }
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === activeModule) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* Minimalist Top Bar */}
      <header className="no-print sticky top-0 z-30 w-full max-w-full overflow-x-clip bg-white/95 backdrop-blur border-b border-slate-200 px-3 sm:px-4 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="باز کردن منوی بخش‌ها"
            className="lg:hidden p-2 -mr-1 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer shrink-0"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" />
            ) : (
              <Menu className="w-5 h-5" />
            )}
          </button>
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveModule("tutor");
            }}
            className="inline-flex items-center gap-2 text-base sm:text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap min-w-0"
          >
            <GraduationCap className="w-5 h-5 text-[#0F4C81] shrink-0" />
            <span className="truncate">دانش‌یار</span>
            <span className="hidden sm:inline text-xs font-medium text-slate-400 truncate">
              · {activeNav.label}
            </span>
          </a>
        </div>

        <div className="shrink-0 flex items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            onMouseEnter={() => void loadGlobalSearchModal().catch(() => {})}
            onClick={() => setGlobalSearchOpen(true)}
            aria-label="جست‌وجوی سراسری"
            className="inline-flex items-center justify-center gap-2 p-2 md:px-3 md:py-2 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4 md:w-3.5 md:h-3.5 text-[#0F4C81]" />
            <span className="hidden md:inline">جست‌وجو در کل برنامه...</span>
          </button>

          <button
            type="button"
            onClick={() => setIsDarkMode((d) => !d)}
            aria-label={isDarkMode ? "تغییر به حالت روز" : "تغییر به حالت شب مطالعه"}
            title={isDarkMode ? "حالت روز" : "حالت شب ویژه مطالعه"}
            className="inline-flex items-center justify-center gap-1.5 p-2 sm:px-2.5 sm:py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            {isDarkMode ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-[#0F4C81]" />
            )}
            <span className="hidden sm:inline">
              {isDarkMode ? "حالت روز" : "حالت شب"}
            </span>
          </button>

          {user ? (
            <button
              type="button"
              disabled={authBusy}
              onClick={handleSignOut}
              title={user.displayName || user.email || "خروج از حساب"}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-slate-600 shrink-0" />
              <span className="hidden sm:inline truncate max-w-[120px] md:max-w-[150px]">
                {user.displayName || user.email} ·
              </span>
              <span>خروج</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={authBusy || !authReady}
              onClick={handleGoogleSignIn}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-[#0F4C81] rounded-lg hover:bg-[#0c3d68] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span>ورود</span>
              <span className="hidden sm:inline">با گوگل</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Sidebar + Content Viewport */}
      <div className="print-layout-reset flex-1 flex max-w-[1440px] w-full mx-auto overflow-x-clip">
        {/* Clean Single-Line Desktop Sidebar */}
        <aside className="no-print hidden lg:flex flex-col w-60 shrink-0 border-l border-slate-200/80 bg-white px-3.5 py-6 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => prefetchModule(item.id)}
                onFocus={() => prefetchModule(item.id)}
                onClick={() => setActiveModule(item.id)}
                className={`w-full text-right px-3.5 py-2.5 rounded-xl transition-colors flex items-center justify-between gap-2.5 cursor-pointer ${
                  isActive
                    ? "bg-[#0F4C81]/8 text-[#0F4C81] font-semibold"
                    : "text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-medium"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? "text-[#0F4C81]" : "text-slate-400"
                    }`}
                  />
                  <span className="text-sm whitespace-nowrap truncate">
                    {item.label}
                  </span>
                </span>
                {item.id === "library" && libraryItems.length > 0 && (
                  <span className="text-xs text-slate-400 tabular-nums shrink-0">
                    {libraryItems.length}
                  </span>
                )}
              </button>
            );
          })}

          <div className="mt-auto pt-5 border-t border-slate-100 space-y-2.5">
            <PWAInstallButton />
            <PWAUpdateCheckButton />
            <div className="px-2 text-[11px] text-slate-400 flex items-center gap-2">
              <Cloud className="w-3.5 h-3.5 text-[#0F4C81] shrink-0" />
              <span>{user ? "همگام‌سازی ابری فعال" : "ذخیره محلی فعال"}</span>
            </div>
          </div>
        </aside>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="no-print fixed inset-0 z-40 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/30"
              onClick={() => setMobileMenuOpen(false)}
            />
            <nav className="relative z-10 w-72 max-w-[85vw] bg-white h-full p-5 space-y-1.5 border-l border-slate-200 overflow-y-auto">
              <div className="flex items-center justify-between px-2 pb-4 mb-3 border-b border-slate-100">
                <span className="text-sm font-bold text-slate-900">
                  بخش‌های دانش‌یار
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onTouchStart={() => prefetchModule(item.id)}
                    onClick={() => {
                      setActiveModule(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full text-right px-3.5 py-3 rounded-xl transition-colors flex items-center gap-3 cursor-pointer ${
                      isActive
                        ? "bg-[#0F4C81]/8 text-[#0F4C81] font-semibold"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="text-sm">{item.label}</span>
                  </button>
                );
              })}
              <div className="pt-4 mt-4 border-t border-slate-100 space-y-2">
                <PWAInstallButton />
                <PWAUpdateCheckButton />
              </div>
            </nav>
          </div>
        )}

        {/* Active Module Viewport with generous breathing space */}
        <main className="print-layout-reset flex-1 min-w-0 w-full p-3.5 sm:p-8 lg:p-10 overflow-x-clip">
          <div className="print-layout-reset max-w-6xl w-full mx-auto space-y-6 sm:space-y-8">
            {cloudError && (
              <div className="no-print text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
                {cloudError}
              </div>
            )}

          <Suspense fallback={<ModuleLoadingFallback />}>
            {activeModule === "tutor" && (
              <AcademicTutorChat launchPreset={tutorPreset} />
            )}

            {activeModule === "voice_tutor" && <VoiceTutorStudio />}

            {activeModule === "books" && (
              <ReferenceBooksLibrary
                customBooks={customBooks}
                onAddCustomBook={handleAddCustomBook}
                onDeleteCustomBook={handleDeleteCustomBook}
                onLaunchModule={handleLaunchFromBook}
              />
            )}

            {activeModule === "podcast" && (
              <PodcastStudio
                initialData={openedPodcast}
                launchPreset={podcastPreset}
                onSaveItem={(title, subtitle, data, saveId) =>
                  handleSave(title, subtitle, { kind: "podcast", data }, saveId)
                }
              />
            )}

            {activeModule === "notes" && (
              <NoteBuilder
                initialData={openedNotes}
                launchPreset={notesPreset}
                onSaveItem={(title, subtitle, data) =>
                  handleSave(title, subtitle, { kind: "notes", data })
                }
              />
            )}

            {activeModule === "exam" && (
              <ExamBuilder
                initialData={openedExam}
                launchPreset={examPreset}
                onSaveItem={(title, subtitle, data) =>
                  handleSave(title, subtitle, { kind: "exam", data })
                }
              />
            )}

            {activeModule === "summary" && (
              <Summarizer
                initialData={openedSummary}
                launchPreset={summaryPreset}
                onSaveItem={(title, subtitle, data) =>
                  handleSave(title, subtitle, { kind: "summary", data })
                }
              />
            )}

            {activeModule === "concept_map" && (
              <ConceptMapBuilder
                initialData={openedConceptMap}
                launchPreset={conceptMapPreset}
                onSaveItem={(title, subtitle, data) =>
                  handleSave(title, subtitle, { kind: "concept_map", data })
                }
              />
            )}

            {activeModule === "solver" && (
              <ProblemSolver
                initialData={openedSolution}
                onSaveItem={(title, subtitle, data) =>
                  handleSave(title, subtitle, { kind: "solver", data })
                }
              />
            )}

            {activeModule === "grader" && (
              <HandwrittenGrader
                initialData={openedGradedPaper}
                onSaveToLibrary={(title, subtitle, data) =>
                  handleSave(title, subtitle, { kind: "grader", data })
                }
              />
            )}

            {activeModule === "research_paper" && (
              <ResearchPaperStudio
                initialData={openedResearchPaper}
                launchPreset={researchPaperPreset}
                onSaveToLibrary={(title, subtitle, data, saveId) =>
                  handleSave(title, subtitle, { kind: "research", data }, saveId)
                }
              />
            )}

            {activeModule === "research" && (
              <ResearchSlideStudio
                initialData={openedResearchDeck}
                onSaveToLibrary={(title, subtitle, data) =>
                  handleSave(title, subtitle, { kind: "research", data })
                }
              />
            )}

            {activeModule === "translator" && (
              <PaperTranslatorStudio
                initialData={openedTranslation}
                onSaveToLibrary={(title, subtitle, data) =>
                  handleSave(title, subtitle, { kind: "translation", data })
                }
              />
            )}

            {activeModule === "lab" && (
              <InteractiveScienceLab onLaunchModule={handleLaunchFromBook} />
            )}

            {activeModule === "graphing" && (
              <GraphPlotterStudio onLaunchModule={handleLaunchFromBook} />
            )}

            {activeModule === "library" && (
              <StudyLibrary
                items={libraryItems}
                onOpenItem={handleOpenLibraryItem}
                onDeleteItem={handleDelete}
                onNavigateModule={setActiveModule}
              />
            )}
          </Suspense>
          </div>
        </main>
      </div>
      {globalSearchOpen && (
        <Suspense fallback={null}>
          <GlobalSearchModal
            open={globalSearchOpen}
            onClose={() => setGlobalSearchOpen(false)}
            navItems={NAV_ITEMS.map(({ id, label, description }) => ({
              id,
              label,
              description,
            }))}
            libraryItems={libraryItems}
            customBooks={customBooks}
            onNavigateModule={setActiveModule}
            onOpenLibraryItem={handleOpenLibraryItem}
            onLaunchBookTopic={handleLaunchFromBook}
          />
        </Suspense>
      )}
      <PWAUpdateBanner />
      <OfflineIndicator />
    </div>
  );
}

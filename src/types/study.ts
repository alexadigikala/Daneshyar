export type ModuleId =
  | "tutor"
  | "voice_tutor"
  | "books"
  | "podcast"
  | "notes"
  | "exam"
  | "summary"
  | "concept_map"
  | "solver"
  | "grader"
  | "research"
  | "research_paper"
  | "translator"
  | "lab"
  | "graphing"
  | "library";

export type AcademicLevel =
  | "کارشناسی"
  | "کارشناسی ارشد"
  | "دکتری و پژوهش"
  | "کنکور ارشد / المپیاد";

export interface AttachedImageItem {
  id: string;
  base64: string;
  mimeType: string;
  previewUrl: string;
  fileName: string;
  fileSizeBytes?: number;
}

export interface AttachedMedia {
  images?: AttachedImageItem[];
  sourceText?: string;
}

export interface BookChapter {
  number: number;
  title: string;
  topics: string[];
  keyFormulas?: string[];
}

export interface ReferenceBook {
  id: string;
  title: string;
  author: string;
  category: string;
  level: string;
  description: string;
  chapters: BookChapter[];
  sourceNotes?: string;
  isCustom?: boolean;
}

export interface ModuleLaunchPreset {
  key: number;
  topic: string;
  textbook: string;
  courseName?: string;
  extraNotes?: string;
  sourceMode?: "textbook" | "student_sources";
}

// 1. Exam
export interface ExamQuestion {
  id: number;
  type: "mcq" | "descriptive";
  prompt: string;
  options: string[];
  correctIndex: number;
  modelAnswer: string;
  explanation: string;
  shortcutMethod?: string;
  examTip?: string;
  topicTag?: string;
  points: number;
  difficultyTag: string;
}

export interface ExamData {
  title: string;
  subject: string;
  estimatedMinutes: number;
  totalPoints: number;
  questions: ExamQuestion[];
}

// 2. Summary
export interface SummarySection {
  heading: string;
  bullets: string[];
  highlightNote?: string;
}

export interface SummaryTerm {
  term: string;
  definitionOrFormula: string;
}

export interface Flashcard {
  front: string;
  back: string;
}

export interface SummaryData {
  title: string;
  subject: string;
  readingMinutes: number;
  executiveOverview: string;
  sections: SummarySection[];
  keyFormulasAndTerms: SummaryTerm[];
  examTraps?: string[];
  flashcards: Flashcard[];
}

// 3. Lecture Notes
export interface WorkedExampleItem {
  title?: string;
  difficulty?: string;
  problem: string;
  givenAndStrategy?: string;
  solution: string;
  alternativeMethod?: string;
  verificationOrTakeaway?: string;
}

export interface NoteFormulaItem {
  name: string;
  formulaLatex: string;
  variablesAndConditions: string;
}

export interface NoteProofStep {
  stepTitle: string;
  explanation: string;
  mathExpression?: string;
}

export interface NoteProofBlock {
  proofTitle: string;
  assumptions: string;
  steps: NoteProofStep[];
  conclusion: string;
}

export interface NoteDiagram {
  title: string;
  caption: string;
  svgMarkup: string;
}

export interface NoteSectionPlan {
  sectionNumber: number;
  heading: string;
  focusSummary: string;
  subtopics: string[];
  proofFocus: string;
  diagramTopic: string;
  examplesTargetCount: number;
}

export interface NoteSection {
  heading: string;
  bodyMarkdown: string;
  keyFormulaLatex?: string;
  keyFormulas?: NoteFormulaItem[];
  formalProof?: NoteProofBlock;
  diagram?: NoteDiagram;
  workedExample?: WorkedExampleItem;
  workedExamples?: WorkedExampleItem[];
  examTip?: string;
  commonMistake?: string;
}

export interface NoteExerciseItem {
  problem: string;
  difficulty?: string;
  hint?: string;
  finalAnswer: string;
}

export interface NotesData {
  title: string;
  courseName: string;
  textbookRef: string;
  sessionLabel: string;
  chapterPreface?: string;
  prerequisitesReview?: string[];
  learningObjectives: string[];
  sectionPlans?: NoteSectionPlan[];
  sections: NoteSection[];
  formulaSheet?: NoteFormulaItem[];
  summaryChecklist: string[];
  recommendedExercises: Array<string | NoteExerciseItem>;
}

// 4. Problem Solver
export interface SolutionStep {
  stepNumber: number;
  title: string;
  explanation: string;
  mathExpression?: string;
}

export interface SolutionData {
  title: string;
  restatedProblem: string;
  givenData: string[];
  strategyOverview: string;
  steps: SolutionStep[];
  finalAnswer: string;
  alternativeMethod?: {
    methodTitle: string;
    explanation: string;
  };
  professorRecommendation?: string;
  commonPitfall: string;
  verificationNote: string;
}

// 5. Podcast Teaching
export interface SegmentBoardStep {
  stepTitle: string;
  equations: string[];
  derivationNote?: string;
}

export interface PodcastSegment {
  speaker: "Professor" | "Student";
  displayName: string;
  text: string;
  emotionStyle: string;
  boardStep?: SegmentBoardStep;
}

export interface PodcastChapterQuiz {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface PracticeProblem {
  problem: string;
  hint?: string;
  finalAnswer: string;
}

export interface ExamTrapItem {
  trap: string;
  correction: string;
}

export interface AlternativeMethodGuide {
  title: string;
  whenToUse: string;
}

export interface PodcastChapter {
  chapterNumber: number;
  title: string;
  partGoal?: string;
  durationEstimateMin: number;
  keyTakeaways: string[];
  boardEquations: string[];
  testTips?: string[];
  segments: PodcastSegment[];
  chapterQuiz?: PodcastChapterQuiz[];
  practiceProblems?: PracticeProblem[];
  commonMistakesAndTraps?: ExamTrapItem[];
  alternativeMethodsGuide?: AlternativeMethodGuide[];
}

export interface PodcastOutlinePart {
  partNumber: number;
  title: string;
  focusGoal: string;
  targetMinutes: number;
  examplesTargetCount: number;
  subtopics: string[];
  testTipFocus: string;
}

export type InternationalSourceStyle =
  | "global_mix"
  | "oxford_cambridge"
  | "mit_stanford"
  | "none";

export interface PodcastData {
  podcastTitle: string;
  textbookRef: string;
  overview: string;
  format: "dialogue" | "lecture";
  targetDurationMin?: number;
  internationalSourceStyle?: InternationalSourceStyle;
  outlineParts?: PodcastOutlinePart[];
  chapters: PodcastChapter[];
}

// 6. Concept Map & Exam-Night Formula Cheat Sheet
export interface ConceptSubNode {
  title: string;
  detail: string;
  formulaLatex?: string;
}

export interface ConceptBranchNode {
  id: string;
  title: string;
  subtitle?: string;
  category: "definition" | "law" | "formula" | "method" | "warning";
  keyIdea: string;
  formulaLatex?: string;
  whenToUse?: string;
  children: ConceptSubNode[];
}

export interface ConceptRelationEdge {
  fromBranchTitle: string;
  toBranchTitle: string;
  relationLabel: string;
}

export interface CheatSheetFormulaItem {
  name: string;
  formulaLatex: string;
  conditionOrUnit: string;
}

export interface CheatSheetFormulaGroup {
  groupTitle: string;
  items: CheatSheetFormulaItem[];
}

export interface QuickDecisionRule {
  ifYouSee: string;
  thenUse: string;
  formulaLatex?: string;
}

export interface ConceptMapData {
  title: string;
  courseName: string;
  textbookRef: string;
  centralConcept: string;
  centralSummary: string;
  branches: ConceptBranchNode[];
  crossLinks: ConceptRelationEdge[];
  cheatSheetGroups: CheatSheetFormulaGroup[];
  quickDecisionTree: QuickDecisionRule[];
  lastMinuteTraps: string[];
}

// 7. Live Conversational Voice Tutor
export interface VoiceTutorBoardStep {
  label: string;
  latex?: string;
  note?: string;
}

export interface VoiceTutorChalkboard {
  boardTitle: string;
  keyConcept: string;
  steps: VoiceTutorBoardStep[];
  quickCheckQuestion?: string;
}

export interface VoiceTutorReply {
  spokenReply: string;
  writtenExplanation: string;
  chalkboard: VoiceTutorChalkboard;
  followUpSuggestions: string[];
}

// 8. Handwritten Solution Grader
export interface GradedLineItem {
  lineNumber: number;
  studentWrote: string;
  status: "correct" | "partial" | "error";
  pointsEarned: number;
  pointsPossible: number;
  professorComment: string;
  correctedStepLatex?: string;
}

export interface GradedFirstError {
  found: boolean;
  lineNumber?: number;
  summary: string;
  whyItMatters: string;
  exactFixLatex?: string;
}

export interface GradedPaperData {
  title: string;
  courseName: string;
  scoreAwarded: number;
  maxScore: number;
  letterGrade: string;
  overallVerdict: string;
  detectedProblem: string;
  firstCriticalError: GradedFirstError;
  lineByLineReview: GradedLineItem[];
  correctedFullSolution: string;
  strengths: string[];
  recurringHabitsToFix: string[];
  studyRecommendation: string;
}

// 9. Research, Lab Report & Presentation Slide Studio
export type ResearchStudioMode =
  | "presentation"
  | "lab_report"
  | "research_paper";

export interface ResearchTableData {
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface ResearchReportSection {
  heading: string;
  contentMarkdown: string;
  keyHighlight?: string;
  formulaLatex?: string;
  dataTable?: ResearchTableData;
}

export interface PresentationSlide {
  slideNumber: number;
  layout:
    | "title"
    | "bullets"
    | "two_column"
    | "formula_focus"
    | "comparison"
    | "conclusion";
  title: string;
  subtitle?: string;
  bullets: string[];
  visualCallout?: string;
  formulaLatex?: string;
  speakerNotes: string;
}

export interface ResearchReferenceItem {
  citation: string;
  note: string;
}

export interface ResearchDefenseQA {
  question: string;
  idealAnswer: string;
}

export interface ResearchDeckData {
  title: string;
  subtitle: string;
  mode: ResearchStudioMode;
  courseName: string;
  academicLevel: string;
  abstract: string;
  keywords: string[];
  reportSections: ResearchReportSection[];
  references: ResearchReferenceItem[];
  slides: PresentationSlide[];
  defenseQuestions: ResearchDefenseQA[];
}

// 10. Academic Paper & English Textbook Translator / Analyzer
export interface TranslatedParagraph {
  sectionLabel: string;
  originalEnglish: string;
  persianTranslation: string;
  keyTakeaway?: string;
}

export interface PaperGlossaryTerm {
  englishTerm: string;
  persianEquivalent: string;
  explanationInContext: string;
}

export interface TranslatedPaperData {
  persianTitle: string;
  originalTitle: string;
  fieldOrCourse: string;
  executiveSummary: string;
  researchProblem: string;
  methodologySummary: string;
  keyFindings: string[];
  strengthsAndLimitations: string[];
  paragraphs: TranslatedParagraph[];
  glossary: PaperGlossaryTerm[];
}

// 11. Dedicated Professional Research Paper, Academic Article & Proposal Studio
export type ResearchPaperType =
  | "term_paper"
  | "academic_article"
  | "proposal"
  | "case_study";

export type CitationStyle = "APA 7" | "IEEE" | "Vancouver" | "شیوه فارسی استاندارد";

export type ResearchPaperDepth = "standard" | "comprehensive" | "exhaustive";

export type ResearchPaperCoverTheme =
  | "classic_university"
  | "modern_academic"
  | "journal_editorial";

export interface ResearchPaperChapterPlan {
  chapterNumber: number;
  title: string;
  goal: string;
  subheadings: string[];
  includeTable: boolean;
  includeFormulaOrModel: boolean;
  suggestedFigures?: string[];
}

export interface ResearchPaperTable {
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface ResearchPaperFigure {
  id: string;
  caption: string;
  imageQuery: string;
  imageUrl?: string;
  sourceCredit?: string;
  explanation?: string;
}

export interface ResearchPaperChartItem {
  label: string;
  value: number;
  displayValue?: string;
}

export interface ResearchPaperChart {
  title: string;
  unit?: string;
  items: ResearchPaperChartItem[];
}

export interface ResearchPaperChapter {
  chapterNumber: number;
  title: string;
  bodyMarkdown: string;
  keyFormulaLatex?: string;
  figures?: ResearchPaperFigure[];
  chartData?: ResearchPaperChart;
  tables?: ResearchPaperTable[];
  analyticalInsight?: string;
  chapterConclusion?: string;
  wordCount?: number;
}

export interface ResearchPaperReference {
  id: number;
  citationKey: string;
  formattedCitation: string;
  type: "book" | "journal" | "conference" | "report";
  relevanceNote?: string;
}

export interface FullResearchPaperData {
  schemaType: "full_research_paper";
  paperType: ResearchPaperType;
  citationStyle: CitationStyle;
  academicLevel: string;
  coverTheme?: ResearchPaperCoverTheme;
  universityName: string;
  facultyName?: string;
  courseName: string;
  professorName: string;
  studentName: string;
  studentId?: string;
  academicTerm?: string;
  persianTitle: string;
  englishTitle: string;
  persianAbstract: string;
  englishAbstract: string;
  persianKeywords: string[];
  englishKeywords: string[];
  researchQuestions: string[];
  hypotheses: string[];
  methodologySummary: string;
  chaptersPlan: ResearchPaperChapterPlan[];
  chapters: ResearchPaperChapter[];
  overallConclusion?: string;
  futureRecommendations?: string[];
  references: ResearchPaperReference[];
}

export type SavedItemPayload =
  | { kind: "exam"; data: ExamData }
  | { kind: "summary"; data: SummaryData }
  | { kind: "notes"; data: NotesData }
  | { kind: "solver"; data: SolutionData }
  | { kind: "podcast"; data: PodcastData }
  | { kind: "concept_map"; data: ConceptMapData }
  | { kind: "grader"; data: GradedPaperData }
  | { kind: "research"; data: ResearchDeckData | FullResearchPaperData }
  | { kind: "translation"; data: TranslatedPaperData };

export interface SavedStudyItem {
  id: string;
  title: string;
  subtitle: string;
  createdAt: string;
  payload: SavedItemPayload;
}

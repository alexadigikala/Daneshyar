import { SavedStudyItem } from "../types/study";

const STORAGE_KEY = "daneshyar_study_library_v1";

export function loadLibrary(): SavedStudyItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveToLibrary(item: SavedStudyItem): SavedStudyItem[] {
  const existing = loadLibrary();
  const updated = [item, ...existing.filter((x) => x.id !== item.id)].slice(
    0,
    40
  );
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Retry with fewer recent items if storage quota is nearly full
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated.slice(0, 10)));
    } catch {
      // Ignore storage quota errors in restricted webviews
    }
  }
  return updated;
}

export function deleteFromLibrary(id: string): SavedStudyItem[] {
  const existing = loadLibrary();
  const updated = existing.filter((x) => x.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors
  }
  return updated;
}

export function formatPersianDate(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(isoDate));
  } catch {
    return isoDate;
  }
}

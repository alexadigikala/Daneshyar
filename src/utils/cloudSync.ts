import { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { ReferenceBook, SavedStudyItem } from "../types/study";

const CUSTOM_BOOKS_LOCAL_KEY = "daneshyar_custom_books_v1";

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

/**
 * Recursively strips `undefined` values so Firestore setDoc never fails on optional fields.
 */
function stripUndefined<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (input !== null && typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return input;
}

export async function ensureUserProfile(
  user: User,
  academicLevel = "کارشناسی"
): Promise<void> {
  if (!user.emailVerified) return;
  const userPath = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: (user.displayName || "دانشجو").slice(0, 120),
        email: (user.email || "student@example.com").slice(0, 160),
        academicLevel: academicLevel.slice(0, 60),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function fetchCloudStudyItems(
  uid: string
): Promise<SavedStudyItem[]> {
  const path = `users/${uid}/studyItems`;
  try {
    // Query single-field ownerId without orderBy to avoid requiring a composite index
    const q = query(
      collection(db, "users", uid, "studyItems"),
      where("ownerId", "==", uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => {
      const val = d.data();
      const ts = val.createdAt as Timestamp | undefined;
      return {
        id: val.id || d.id,
        title: val.title || "",
        subtitle: val.subtitle || "",
        createdAt: ts?.toDate
          ? ts.toDate().toISOString()
          : new Date().toISOString(),
        payload: {
          kind: val.kind,
          data: val.data,
        },
      } as SavedStudyItem;
    });
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudStudyItem(
  uid: string,
  item: SavedStudyItem
): Promise<void> {
  const safeId = sanitizeId(item.id);
  const path = `users/${uid}/studyItems/${safeId}`;
  try {
    await setDoc(doc(db, "users", uid, "studyItems", safeId), {
      id: safeId,
      ownerId: uid,
      kind: item.payload.kind,
      title: item.title.slice(0, 300),
      subtitle: (item.subtitle || "").slice(0, 300),
      data: stripUndefined(item.payload.data),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudStudyItem(
  uid: string,
  itemId: string
): Promise<void> {
  const safeId = sanitizeId(itemId);
  const path = `users/${uid}/studyItems/${safeId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "studyItems", safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function loadLocalCustomBooks(): ReferenceBook[] {
  try {
    const raw = localStorage.getItem(CUSTOM_BOOKS_LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalCustomBooks(books: ReferenceBook[]): void {
  try {
    localStorage.setItem(
      CUSTOM_BOOKS_LOCAL_KEY,
      JSON.stringify(books.slice(0, 40))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchCloudCustomBooks(
  uid: string
): Promise<ReferenceBook[]> {
  const path = `users/${uid}/customBooks`;
  try {
    const q = query(
      collection(db, "users", uid, "customBooks"),
      where("ownerId", "==", uid),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const val = d.data();
      return {
        id: val.id || d.id,
        title: val.title || "",
        author: val.author || "",
        category: val.category || "منبع دانشجو",
        level: val.level || "کارشناسی",
        description: val.description || "",
        chapters: Array.isArray(val.chapters) ? val.chapters : [],
        sourceNotes: val.sourceNotes || "",
        isCustom: true,
      } as ReferenceBook;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudCustomBook(
  uid: string,
  book: ReferenceBook
): Promise<void> {
  const safeId = sanitizeId(book.id);
  const path = `users/${uid}/customBooks/${safeId}`;
  try {
    await setDoc(doc(db, "users", uid, "customBooks", safeId), {
      id: safeId,
      ownerId: uid,
      title: book.title.slice(0, 200),
      author: book.author.slice(0, 150),
      category: book.category.slice(0, 80),
      level: book.level.slice(0, 60),
      description: (book.description || "").slice(0, 1200),
      chapters: stripUndefined(book.chapters.slice(0, 40)),
      sourceNotes: (book.sourceNotes || "").slice(0, 60000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudCustomBook(
  uid: string,
  bookId: string
): Promise<void> {
  const safeId = sanitizeId(bookId);
  const path = `users/${uid}/customBooks/${safeId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "customBooks", safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

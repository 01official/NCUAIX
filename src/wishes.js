import { initializeApp, getApps } from 'firebase/app';
import {
  getFirestore,
  initializeFirestore,
  collection,
  addDoc,
  query,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';

const LOCAL_WISHES_KEY = 'ncuaix_local_wishes_v1';
const MAX_WISHES = 40;
const CONNECT_TIMEOUT_MS = 10000;
const SUBMIT_COOLDOWN_MS = 4000;

function readFirebaseConfig() {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim();
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim();
  const appId = import.meta.env.VITE_FIREBASE_APP_ID?.trim();

  if (!apiKey || !projectId || !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket:
      import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || `${projectId}.firebasestorage.app`,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '',
    appId,
  };
}

function loadLocalWishes() {
  try {
    const raw = localStorage.getItem(LOCAL_WISHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_WISHES) : [];
  } catch {
    return [];
  }
}

function saveLocalWishes(list) {
  try {
    localStorage.setItem(LOCAL_WISHES_KEY, JSON.stringify(list.slice(0, MAX_WISHES)));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

/**
 * Map Firestore error codes to human-readable status labels without leaking config.
 */
function describeFirestoreError(error, fallbackText) {
  const code = error?.code || '';
  if (code === 'permission-denied') {
    return '云端权限受限 · 请检查 Firestore 规则';
  }
  if (code === 'not-found' || code === 'failed-precondition') {
    return '未检测到 Firestore 数据库';
  }
  return fallbackText;
}

/**
 * Create a Firestore-backed Wish Wall service with a 10s connection timeout,
 * long-polling fallback for restricted networks, remote wish callbacks,
 * and seamless localStorage fallback when offline or unconfigured.
 */
export function createWishService({ onWishesChange, onStatusChange, onNewRemoteWish }) {
  const config = readFirebaseConfig();
  let db = null;
  let unsubscribe = null;
  let connectTimer = null;
  let isCloudOnline = false;
  let lastSubmitAt = 0;
  let hasReceivedInitialSnapshot = false;
  const seenIds = new Set();
  const attemptedSyncIds = new Set();

  function mergeWithLocal(cloudList) {
    const cloudKeys = new Set(
      cloudList.map((w) => `${w.text.trim()}::${w.author || '匿名旅人'}`)
    );
    const localPending = loadLocalWishes().filter(
      (w) => !cloudKeys.has(`${String(w.text || '').trim()}::${w.author || '匿名旅人'}`)
    );
    return [...cloudList, ...localPending]
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
      .slice(0, MAX_WISHES);
  }

  async function syncPendingLocalWishes(localList) {
    if (!db || !isCloudOnline) return;
    for (const item of localList) {
      if (!item?.id?.startsWith('local-') || attemptedSyncIds.has(item.id)) continue;
      attemptedSyncIds.add(item.id);
      try {
        const docRef = await addDoc(collection(db, 'wishes'), {
          text: item.text,
          author: item.author && item.author !== '匿名旅人' ? item.author : '',
          createdAt: serverTimestamp(),
        });
        seenIds.add(docRef.id);
        const remaining = loadLocalWishes().filter((w) => w.id !== item.id);
        saveLocalWishes(remaining);
      } catch {
        // Keep in localStorage if cloud write fails
      }
    }
  }

  function emitLocalWishes(statusText) {
    onStatusChange?.({ online: false, text: statusText });
    onWishesChange?.(loadLocalWishes());
  }

  if (!config) {
    emitLocalWishes('未配置云端 · 当前为本机愿望墙');
  } else {
    try {
      const app = getApps().length > 0 ? getApps()[0] : initializeApp(config);
      try {
        db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
      } catch {
        db = getFirestore(app);
      }
      onStatusChange?.({ online: false, text: '正在连接云端愿望墙…' });
      // Show cached/local wishes immediately instead of leaving meteors empty while connecting
      const initialLocal = loadLocalWishes();
      if (initialLocal.length > 0) {
        onWishesChange?.(initialLocal);
      }

      connectTimer = window.setTimeout(() => {
        if (!isCloudOnline) {
          emitLocalWishes('云端暂未连接 · 仅本机保存');
        }
      }, CONNECT_TIMEOUT_MS);

      const q = query(
        collection(db, 'wishes'),
        orderBy('createdAt', 'desc'),
        limit(MAX_WISHES)
      );

      unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          if (connectTimer !== null) {
            clearTimeout(connectTimer);
            connectTimer = null;
          }
          isCloudOnline = true;
          onStatusChange?.({ online: true, text: '云端实时同步' });

          const list = snapshot.docs.map((doc) => {
            const data = doc.data();
            const ts = data.createdAt;
            const createdAtMs =
              ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now();
            return {
              id: doc.id,
              text: typeof data.text === 'string' ? data.text : '',
              author: typeof data.author === 'string' && data.author ? data.author : '匿名旅人',
              createdAtMs,
            };
          });

          if (!hasReceivedInitialSnapshot) {
            hasReceivedInitialSnapshot = true;
            list.forEach((item) => seenIds.add(item.id));
          } else {
            for (const item of list) {
              if (!seenIds.has(item.id)) {
                seenIds.add(item.id);
                onNewRemoteWish?.(item);
              }
            }
          }

          onWishesChange?.(mergeWithLocal(list));
          syncPendingLocalWishes(loadLocalWishes());
        },
        (error) => {
          console.warn('[WishWall]', error?.code || 'unknown', error?.message || error);
          if (connectTimer !== null) {
            clearTimeout(connectTimer);
            connectTimer = null;
          }
          isCloudOnline = false;
          emitLocalWishes(describeFirestoreError(error, '云端暂未连接 · 仅本机保存'));
        }
      );
    } catch (error) {
      console.warn('[WishWall]', error?.code || 'unknown', error?.message || error);
      emitLocalWishes(describeFirestoreError(error, '云端暂未连接 · 仅本机保存'));
    }
  }

  function addLocalWish(cleanText, cleanAuthor) {
    const nextItem = {
      id: `local-${Date.now()}`,
      text: cleanText,
      author: cleanAuthor || '匿名旅人',
      createdAtMs: Date.now(),
    };
    const updated = [nextItem, ...loadLocalWishes()].slice(0, MAX_WISHES);
    saveLocalWishes(updated);
    onWishesChange?.(updated);
    return { ok: true, mode: 'local', wish: nextItem };
  }

  async function submitWish({ text, author }) {
    const cleanText = String(text || '').trim();
    const cleanAuthor = String(author || '').trim().slice(0, 20);

    if (cleanText.length === 0) {
      return { ok: false, error: '先写下一句冬夜愿望吧' };
    }
    if (cleanText.length > 80) {
      return { ok: false, error: '愿望请控制在 80 字以内' };
    }

    const now = Date.now();
    if (now - lastSubmitAt < SUBMIT_COOLDOWN_MS) {
      return { ok: false, error: '稍等几秒再放飞下一个愿望' };
    }
    lastSubmitAt = now;

    if (!db || !isCloudOnline) {
      return addLocalWish(cleanText, cleanAuthor);
    }

    try {
      const writePromise = addDoc(collection(db, 'wishes'), {
        text: cleanText,
        author: cleanAuthor,
        createdAt: serverTimestamp(),
      });
      const timeoutPromise = new Promise((_, reject) => {
        window.setTimeout(() => reject(new Error('timeout')), CONNECT_TIMEOUT_MS);
      });
      const docRef = await Promise.race([writePromise, timeoutPromise]);
      seenIds.add(docRef.id);
      const wishItem = {
        id: docRef.id,
        text: cleanText,
        author: cleanAuthor || '匿名旅人',
        createdAtMs: Date.now(),
      };
      return { ok: true, mode: 'cloud', wish: wishItem };
    } catch (error) {
      console.warn('[WishWall]', error?.code || 'unknown', error?.message || error);
      isCloudOnline = false;
      onStatusChange?.({
        online: false,
        text: describeFirestoreError(error, '云端暂未连接 · 已转存本机'),
      });
      return addLocalWish(cleanText, cleanAuthor);
    }
  }

  function dispose() {
    if (connectTimer !== null) {
      clearTimeout(connectTimer);
      connectTimer = null;
    }
    unsubscribe?.();
    unsubscribe = null;
  }

  return {
    submitWish,
    dispose,
  };
}

const LOCAL_WISHES_KEY = 'ncuaix_local_wishes_v1';
const MAX_WISHES = 40;
const REQUEST_TIMEOUT_MS = 10000;
const POLL_INTERVAL_MS = 12000;
const SUBMIT_COOLDOWN_MS = 4000;

function readSupabaseConfig() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    return null;
  }

  return { url, anonKey };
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

function normalizeRow(row) {
  const createdMs = row?.created_at ? Date.parse(row.created_at) : Date.now();
  return {
    id: String(row?.id ?? `row-${Date.now()}`),
    text: typeof row?.text === 'string' ? row.text : '',
    author: typeof row?.author === 'string' && row.author.trim() ? row.author.trim() : '匿名旅人',
    createdAtMs: Number.isFinite(createdMs) ? createdMs : Date.now(),
  };
}

function buildHeaders(anonKey, extra = {}) {
  return {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    ...extra,
  };
}

async function fetchWithTimeout(url, options, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function describeSupabaseError(status, bodyText = '') {
  const lower = String(bodyText || '').toLowerCase();
  if (status === 401 || status === 403 || lower.includes('row-level security')) {
    return '云端权限受限 · 请检查 Supabase 规则';
  }
  if (status === 404 || lower.includes('42p01') || lower.includes('does not exist')) {
    return '尚未创建 wishes 数据表';
  }
  return '云端暂未连接 · 仅本机保存';
}

/**
 * Create a Supabase PostgREST-backed Wish Wall service with visibility-aware polling,
 * 10s request timeout, local wish migration, and seamless localStorage fallback.
 */
export function createWishService({ onWishesChange, onStatusChange, onNewRemoteWish }) {
  const config = readSupabaseConfig();
  let pollTimer = null;
  let isDisposed = false;
  let isCloudOnline = false;
  let lastSubmitAt = 0;
  let hasReceivedInitialFetch = false;
  let latestCloudWishes = [];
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

  async function syncPendingLocalWishes() {
    if (!config || !isCloudOnline || isDisposed) return;
    const localList = loadLocalWishes();
    let syncedAny = false;

    for (const item of localList) {
      if (!item?.id?.startsWith('local-') || attemptedSyncIds.has(item.id)) continue;
      attemptedSyncIds.add(item.id);
      try {
        const res = await fetchWithTimeout(`${config.url}/rest/v1/wishes`, {
          method: 'POST',
          headers: buildHeaders(config.anonKey, {
            'Content-Type': 'application/json',
            Prefer: 'return=representation',
          }),
          body: JSON.stringify({
            text: item.text,
            author: item.author && item.author !== '匿名旅人' ? item.author : '',
          }),
        });
        if (!res.ok) continue;

        const rows = await res.json();
        if (Array.isArray(rows) && rows[0]) {
          seenIds.add(String(rows[0].id));
        }
        const remaining = loadLocalWishes().filter((w) => w.id !== item.id);
        saveLocalWishes(remaining);
        syncedAny = true;
      } catch {
        // Keep in localStorage for future retry
      }
    }

    if (syncedAny && !isDisposed) {
      await fetchCloudWishes();
    }
  }

  async function fetchCloudWishes() {
    if (!config || isDisposed) return;
    const endpoint =
      `${config.url}/rest/v1/wishes` +
      `?select=id,text,author,created_at&order=created_at.desc&limit=${MAX_WISHES}`;

    try {
      const res = await fetchWithTimeout(endpoint, {
        method: 'GET',
        headers: buildHeaders(config.anonKey),
      });

      if (!res.ok) {
        const bodyText = await res.text().catch(() => '');
        console.warn('[WishWall]', res.status, bodyText);
        isCloudOnline = false;
        onStatusChange?.({ online: false, text: describeSupabaseError(res.status, bodyText) });
        onWishesChange?.(loadLocalWishes());
        return;
      }

      const rows = await res.json();
      const cloudList = Array.isArray(rows) ? rows.map(normalizeRow) : [];

      if (isDisposed) return;
      isCloudOnline = true;
      latestCloudWishes = cloudList;
      onStatusChange?.({ online: true, text: '云端实时同步' });

      if (!hasReceivedInitialFetch) {
        hasReceivedInitialFetch = true;
        cloudList.forEach((item) => seenIds.add(item.id));
      } else {
        for (const item of cloudList) {
          if (!seenIds.has(item.id)) {
            seenIds.add(item.id);
            onNewRemoteWish?.(item);
          }
        }
      }

      onWishesChange?.(mergeWithLocal(cloudList));
      syncPendingLocalWishes();
    } catch (error) {
      console.warn('[WishWall]', error?.name || 'error', error?.message || error);
      if (isDisposed) return;
      isCloudOnline = false;
      onStatusChange?.({ online: false, text: '云端暂未连接 · 仅本机保存' });
      onWishesChange?.(mergeWithLocal(latestCloudWishes));
    }
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'visible') {
      fetchCloudWishes();
    }
  }

  // Emit local/cached wishes immediately so meteors are populated at 0ms
  const initialLocal = loadLocalWishes();
  if (initialLocal.length > 0) {
    onWishesChange?.(initialLocal);
  }

  if (!config) {
    onStatusChange?.({ online: false, text: '未配置云端 · 当前为本机愿望墙' });
    if (initialLocal.length === 0) {
      onWishesChange?.([]);
    }
  } else {
    onStatusChange?.({ online: false, text: '正在连接云端愿望墙…' });
    fetchCloudWishes();
    pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchCloudWishes();
      }
    }, POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }

  function addLocalWish(cleanText, cleanAuthor) {
    const nextItem = {
      id: `local-${Date.now()}`,
      text: cleanText,
      author: cleanAuthor || '匿名旅人',
      createdAtMs: Date.now(),
    };
    const updatedLocal = [nextItem, ...loadLocalWishes()].slice(0, MAX_WISHES);
    saveLocalWishes(updatedLocal);
    onWishesChange?.(mergeWithLocal(latestCloudWishes));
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

    if (!config) {
      return addLocalWish(cleanText, cleanAuthor);
    }

    try {
      const res = await fetchWithTimeout(`${config.url}/rest/v1/wishes`, {
        method: 'POST',
        headers: buildHeaders(config.anonKey, {
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        }),
        body: JSON.stringify({
          text: cleanText,
          author: cleanAuthor,
        }),
      });

      if (!res.ok) {
        const bodyText = await res.text().catch(() => '');
        console.warn('[WishWall]', res.status, bodyText);
        isCloudOnline = false;
        onStatusChange?.({ online: false, text: describeSupabaseError(res.status, bodyText) });
        return addLocalWish(cleanText, cleanAuthor);
      }

      const rows = await res.json().catch(() => []);
      const wishItem =
        Array.isArray(rows) && rows[0]
          ? normalizeRow(rows[0])
          : {
              id: `cloud-${Date.now()}`,
              text: cleanText,
              author: cleanAuthor || '匿名旅人',
              createdAtMs: Date.now(),
            };

      seenIds.add(wishItem.id);
      isCloudOnline = true;
      latestCloudWishes = [wishItem, ...latestCloudWishes.filter((w) => w.id !== wishItem.id)].slice(
        0,
        MAX_WISHES
      );
      onStatusChange?.({ online: true, text: '云端实时同步' });
      onWishesChange?.(mergeWithLocal(latestCloudWishes));
      return { ok: true, mode: 'cloud', wish: wishItem };
    } catch (error) {
      console.warn('[WishWall]', error?.name || 'error', error?.message || error);
      isCloudOnline = false;
      onStatusChange?.({ online: false, text: '云端暂未连接 · 已转存本机' });
      return addLocalWish(cleanText, cleanAuthor);
    }
  }

  function dispose() {
    isDisposed = true;
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  }

  return {
    submitWish,
    dispose,
  };
}

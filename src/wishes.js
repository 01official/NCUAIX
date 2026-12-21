import {
  validateAndNormalizeName,
  toHexUtf8,
  fromHexUtf8,
  hashNamePin,
} from './identity.js';

const LOCAL_PROFILES_KEY = 'ncuaix_local_profiles_v1';
const LOCAL_TREE_SNAPSHOTS_KEY = 'ncuaix_local_tree_snapshots_v1';
const LOCAL_WISHES_V2_KEY = 'ncuaix_local_wishes_v2';

const PROFILE_TEXT_MARKER = '专属圣诞树认领档案';
const TREE_TEXT_MARKER = '专属圣诞树装扮存档';
const MAX_WISHES = 40;
const REQUEST_TIMEOUT_MS = 10000;
const POLL_INTERVAL_MS = 12000;
const SUBMIT_COOLDOWN_MS = 2500;

const W2_RE = /^W2:t=([0-9a-f]+):f=([0-9a-f]+):c=([0-9a-f]+):([\s\S]*)$/;
const P2_RE = /^P2:([0-9a-f]+):([A-Z0-9a-f]+):([\s\S]*)$/;
const P2TREE_RE = /^P2TREE:([0-9a-f]+):([\s\S]*)$/;

function readSupabaseConfig() {
  const env = import.meta.env || {};
  const url = env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) return null;
  return { url, anonKey };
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

function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

function loadLocalProfiles() {
  const list = readJsonStorage(LOCAL_PROFILES_KEY, []);
  return Array.isArray(list) ? list : [];
}

function saveLocalProfiles(list) {
  writeJsonStorage(LOCAL_PROFILES_KEY, list);
}

function loadLocalWishesV2() {
  const list = readJsonStorage(LOCAL_WISHES_V2_KEY, []);
  return Array.isArray(list) ? list.slice(0, 200) : [];
}

function saveLocalWishesV2(list) {
  writeJsonStorage(LOCAL_WISHES_V2_KEY, list.slice(0, 200));
}

function loadLocalTreeSnapshots() {
  const map = readJsonStorage(LOCAL_TREE_SNAPSHOTS_KEY, {});
  return map && typeof map === 'object' && !Array.isArray(map) ? map : {};
}

function saveLocalTreeSnapshots(map) {
  writeJsonStorage(LOCAL_TREE_SNAPSHOTS_KEY, map);
}

function parseProfileRow(row) {
  const author = typeof row?.author === 'string' ? row.author : '';
  const match = P2_RE.exec(author);
  if (!match) return null;
  const [, nameHex, pinHash, metaStr] = match;
  let displayName = '';
  try {
    const parsed = JSON.parse(metaStr);
    if (parsed && typeof parsed.name === 'string') {
      displayName = parsed.name;
    }
  } catch {
    displayName = fromHexUtf8(nameHex);
  }
  if (!displayName) displayName = fromHexUtf8(nameHex);
  return {
    id: String(row?.id ?? ''),
    name: displayName,
    normName: displayName.trim().toLowerCase(),
    nameHex,
    pinHash: pinHash || 'OPEN',
    createdAtMs: row?.created_at ? Date.parse(row.created_at) : Date.now(),
  };
}

function parseDirectedWishRow(row) {
  const author = typeof row?.author === 'string' ? row.author : '';
  const match = W2_RE.exec(author);
  if (!match) return null;

  const [, toHex, fromHex, clientHex, metaStr] = match;
  let toName = '';
  let fromName = '';
  try {
    const parsed = JSON.parse(metaStr);
    if (parsed && typeof parsed.to === 'string') toName = parsed.to;
    if (parsed && typeof parsed.from === 'string') fromName = parsed.from;
  } catch {
    // Fallback below
  }
  if (!toName) toName = fromHexUtf8(toHex);
  if (!fromName) fromName = fromHex !== '0' ? fromHexUtf8(fromHex) : '匿名好友';

  const createdMs = row?.created_at ? Date.parse(row.created_at) : Date.now();
  return {
    id: String(row?.id ?? `row-${Date.now()}`),
    text: typeof row?.text === 'string' ? row.text : '',
    author: fromName || '匿名好友',
    fromName: fromName || '匿名好友',
    fromHex,
    toName: toName || '',
    toHex,
    clientHex,
    createdAtMs: Number.isFinite(createdMs) ? createdMs : Date.now(),
    direction: 'received',
  };
}

function encodeProfileAuthor(nameHex, pinHash, displayName) {
  return `P2:${nameHex}:${pinHash}:${JSON.stringify({ name: displayName })}`;
}

function encodeWishAuthor(toHex, fromHex, clientHex, toName, fromName) {
  const safeFromHex = fromHex && /^[0-9a-f]+$/.test(fromHex) ? fromHex : '0';
  return `W2:t=${toHex}:f=${safeFromHex}:c=${clientHex}:${JSON.stringify({
    to: toName,
    from: fromName,
  })}`;
}

function filterAndTagWishes(rawParsedList, scope) {
  if (!scope || scope.mode === 'guest') return [];
  const clientHex = scope.clientHex || '';
  const myHex = scope.myIdentity?.nameHex || '';

  if (scope.mode === 'visitor') {
    const targetHex = scope.targetHex || '';
    if (!targetHex) return [];
    const matched = [];
    for (const item of rawParsedList) {
      if (item.toHex !== targetHex) continue;
      const isMine =
        (myHex && item.fromHex === myHex) ||
        (item.fromHex === '0' && clientHex && item.clientHex === clientHex);
      if (!isMine) continue;
      matched.push({ ...item, direction: 'sent' });
    }
    return matched
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
      .slice(0, MAX_WISHES);
  }

  // Owner mode: strictly my received wishes + my sent wishes (zero stranger wishes)
  if (!myHex) return [];
  const matched = [];
  for (const item of rawParsedList) {
    if (item.toHex === myHex) {
      matched.push({ ...item, direction: 'received' });
    } else if (
      item.fromHex === myHex ||
      (item.fromHex === '0' && clientHex && item.clientHex === clientHex)
    ) {
      matched.push({ ...item, direction: 'sent' });
    }
  }
  return matched
    .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
    .slice(0, MAX_WISHES);
}

function deduplicateWishes(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const key = item.id?.startsWith('local-')
      ? `local:${item.toHex}:${item.fromHex}:${item.text.trim()}:${item.author}`
      : `id:${item.id}`;
    const contentKey = `sig:${item.toHex}:${item.fromHex}:${item.clientHex}:${item.text.trim()}`;
    if (seen.has(key) || seen.has(contentKey)) continue;
    seen.add(key);
    seen.add(contentKey);
    out.push(item);
  }
  return out.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)).slice(0, MAX_WISHES);
}

/**
 * Zero-migration Supabase PostgREST service supporting:
 * - Globally unique named Christmas tree profiles (`P2:`)
 * - Optional owner tree ornament snapshots (`P2TREE:`)
 * - Strictly scoped private directed QR wishes (`W2:`)
 * - Full offline/local parity via localStorage
 */
export function createWishService({
  onWishesChange,
  onStatusChange,
  onNewRemoteWish,
  onMetaChange,
}) {
  const config = readSupabaseConfig();
  let pollTimer = null;
  let isDisposed = false;
  let isCloudOnline = false;
  let lastSubmitAt = 0;
  let currentScope = { mode: 'guest', clientHex: '', myIdentity: null, targetName: '', targetHex: '' };
  let activeScopeKey = 'guest';
  let hasReceivedInitialFetchForScope = false;
  let latestCloudRows = [];
  let lastSavedTreeSig = {};
  const seenReceivedIds = new Set();
  const attemptedSyncIds = new Set();

  function computeScopeKey(scope) {
    if (scope.mode === 'owner') return `owner:${scope.myIdentity?.nameHex || ''}`;
    if (scope.mode === 'visitor') return `visitor:${scope.targetHex || ''}:${scope.myIdentity?.nameHex || 'anon'}`;
    return 'guest';
  }

  function emitScopedFromSources() {
    const localParsed = loadLocalWishesV2()
      .map(parseDirectedWishRow)
      .filter(Boolean);
    const merged = deduplicateWishes(
      filterAndTagWishes([...latestCloudRows, ...localParsed], currentScope)
    );
    onWishesChange?.(merged);

    if (currentScope.mode === 'visitor' && currentScope.targetHex && !isCloudOnline) {
      const localCount = localParsed.filter((w) => w.toHex === currentScope.targetHex).length;
      onMetaChange?.({ targetTotalCount: localCount });
    }
  }

  async function lookupProfileByHex(nameHex) {
    // Cloud lookup first (first-write-wins canonical profile)
    if (config) {
      try {
        const endpoint =
          `${config.url}/rest/v1/wishes` +
          `?select=id,author,created_at&author=like.P2:${nameHex}:*&order=created_at.asc,id.asc&limit=1`;
        const res = await fetchWithTimeout(endpoint, {
          method: 'GET',
          headers: buildHeaders(config.anonKey),
        });
        if (res.ok) {
          isCloudOnline = true;
          const rows = await res.json();
          if (Array.isArray(rows) && rows[0]) {
            const parsed = parseProfileRow(rows[0]);
            if (parsed) {
              return { source: 'cloud', profile: parsed, cloudChecked: true };
            }
          }
          // Cloud is reachable and confirms not claimed there; still check local pending
          const localMatch = loadLocalProfiles()
            .map(parseProfileRow)
            .find((p) => p && p.nameHex === nameHex);
          return localMatch
            ? { source: 'local', profile: localMatch, cloudChecked: true }
            : { source: 'none', profile: null, cloudChecked: true };
        }
      } catch {
        isCloudOnline = false;
      }
    }

    const localMatch = loadLocalProfiles()
      .map(parseProfileRow)
      .find((p) => p && p.nameHex === nameHex);
    return localMatch
      ? { source: 'local', profile: localMatch, cloudChecked: false }
      : { source: 'none', profile: null, cloudChecked: false };
  }

  async function claimUniqueProfile({ name, pin = '' }) {
    const valid = validateAndNormalizeName(name);
    if (!valid.ok) {
      return { ok: false, code: 'INVALID_NAME', error: valid.error };
    }

    const { displayName, normName, nameHex } = valid;
    const existing = await lookupProfileByHex(nameHex);
    if (existing.profile) {
      return {
        ok: false,
        code: 'TAKEN',
        error: `「${existing.profile.name}」已被认领，请换一个独一无二的名字`,
      };
    }

    const pinHash = await hashNamePin(normName, pin);
    const authorStr = encodeProfileAuthor(nameHex, pinHash, displayName);
    const profileObj = {
      name: displayName,
      normName,
      nameHex,
      pinHash,
    };

    if (config && existing.cloudChecked) {
      try {
        const res = await fetchWithTimeout(`${config.url}/rest/v1/wishes`, {
          method: 'POST',
          headers: buildHeaders(config.anonKey, {
            'Content-Type': 'application/json',
            Prefer: 'return=representation',
          }),
          body: JSON.stringify({
            text: PROFILE_TEXT_MARKER,
            author: authorStr,
          }),
        });

        if (res.ok) {
          isCloudOnline = true;
          const rows = await res.json().catch(() => []);
          const insertedId = Array.isArray(rows) && rows[0] ? String(rows[0].id) : null;

          // Race guard: verify earliest canonical row matches our inserted id
          if (insertedId) {
            const check = await lookupProfileByHex(nameHex);
            if (check.profile && check.profile.id && check.profile.id !== insertedId) {
              return {
                ok: false,
                code: 'TAKEN',
                error: `「${check.profile.name}」刚刚被别人先认领啦，请换一个名字`,
              };
            }
          }

          const locals = loadLocalProfiles().filter((r) => !String(r.author || '').startsWith(`P2:${nameHex}:`));
          locals.unshift({
            id: insertedId || `local-p-${Date.now()}`,
            author: authorStr,
            created_at: new Date().toISOString(),
          });
          saveLocalProfiles(locals);
          return { ok: true, mode: 'cloud', profile: profileObj };
        }
      } catch {
        isCloudOnline = false;
      }
    }

    // Offline / local fallback
    const locals = loadLocalProfiles();
    locals.unshift({
      id: `local-p-${Date.now()}`,
      author: authorStr,
      created_at: new Date().toISOString(),
    });
    saveLocalProfiles(locals);
    return { ok: true, mode: 'local', profile: profileObj };
  }

  async function enterExistingProfile({ name, pin = '' }) {
    const valid = validateAndNormalizeName(name);
    if (!valid.ok) {
      return { ok: false, code: 'INVALID_NAME', error: valid.error };
    }
    const { normName, nameHex } = valid;
    const found = await lookupProfileByHex(nameHex);
    if (!found.profile) {
      return {
        ok: false,
        code: 'NOT_FOUND',
        error: `暂未找到「${valid.displayName}」的专属圣诞树`,
      };
    }

    const storedPinHash = found.profile.pinHash || 'OPEN';
    const cleanPin = String(pin || '').trim();
    if (storedPinHash !== 'OPEN') {
      if (!cleanPin) {
        return {
          ok: false,
          code: 'PIN_REQUIRED',
          error: '这棵圣诞树设置了保护小口令，请输入口令后进入',
        };
      }
      const attemptHash = await hashNamePin(normName, cleanPin);
      if (attemptHash !== storedPinHash) {
        return {
          ok: false,
          code: 'WRONG_PIN',
          error: '保护小口令不正确，请再试一次',
        };
      }
    }

    return {
      ok: true,
      mode: found.source,
      profile: {
        name: found.profile.name,
        normName: found.profile.normName,
        nameHex: found.profile.nameHex,
        pinHash: storedPinHash,
      },
    };
  }

  async function saveOwnerTreeSnapshot(ownerHex, compactState) {
    if (!ownerHex || !compactState) return;
    const json = JSON.stringify(compactState);
    if (lastSavedTreeSig[ownerHex] === json) return;
    lastSavedTreeSig[ownerHex] = json;

    const map = loadLocalTreeSnapshots();
    map[ownerHex] = { json, createdAtMs: Date.now() };
    saveLocalTreeSnapshots(map);

    if (!config) return;
    try {
      await fetchWithTimeout(`${config.url}/rest/v1/wishes`, {
        method: 'POST',
        headers: buildHeaders(config.anonKey, {
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({
          text: TREE_TEXT_MARKER,
          author: `P2TREE:${ownerHex}:${json}`,
        }),
      });
    } catch {
      // Non-blocking best-effort snapshot
    }
  }

  async function fetchOwnerTreeSnapshot(ownerHex) {
    if (!ownerHex) return null;
    if (config) {
      try {
        const endpoint =
          `${config.url}/rest/v1/wishes` +
          `?select=id,author,created_at&author=like.P2TREE:${ownerHex}:*&order=created_at.desc,id.desc&limit=1`;
        const res = await fetchWithTimeout(endpoint, {
          method: 'GET',
          headers: buildHeaders(config.anonKey),
        });
        if (res.ok) {
          const rows = await res.json();
          if (Array.isArray(rows) && rows[0]) {
            const match = P2TREE_RE.exec(String(rows[0].author || ''));
            if (match) {
              const parsed = JSON.parse(match[2]);
              if (parsed && typeof parsed === 'object') return parsed;
            }
          }
        }
      } catch {
        // Fallback to local
      }
    }
    const localMap = loadLocalTreeSnapshots();
    const localEntry = localMap[ownerHex];
    if (localEntry?.json) {
      try {
        return JSON.parse(localEntry.json);
      } catch {
        return null;
      }
    }
    return null;
  }

  async function syncPendingLocalWishes() {
    if (!config || !isCloudOnline || isDisposed) return;
    const localList = loadLocalWishesV2();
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
            author: item.author,
          }),
        });
        if (!res.ok) continue;
        const rows = await res.json().catch(() => []);
        if (Array.isArray(rows) && rows[0]) {
          seenReceivedIds.add(String(rows[0].id));
        }
        const remaining = loadLocalWishesV2().filter((w) => w.id !== item.id);
        saveLocalWishesV2(remaining);
        syncedAny = true;
      } catch {
        // Keep for retry
      }
    }

    if (syncedAny && !isDisposed) {
      await fetchCloudWishes();
    }
  }

  async function fetchCloudWishes() {
    if (!config || isDisposed) return;

    if (currentScope.mode === 'guest') {
      onStatusChange?.({ online: isCloudOnline, text: '认领专属名字后开启私密心愿墙' });
      return;
    }

    let endpoint = '';
    const clientHex = currentScope.clientHex || '';
    const myHex = currentScope.myIdentity?.nameHex || '';

    if (currentScope.mode === 'visitor') {
      const targetHex = currentScope.targetHex || '';
      if (!targetHex) return;
      const filterClause = myHex
        ? `or=(author.like.W2:t=${targetHex}:f=${myHex}:*,author.like.W2:t=${targetHex}:*:c=${clientHex}:*)`
        : `author=like.W2:t=${targetHex}:*:c=${clientHex}:*`;
      endpoint =
        `${config.url}/rest/v1/wishes` +
        `?select=id,text,author,created_at&${filterClause}&order=created_at.desc,id.desc&limit=${MAX_WISHES}`;
    } else {
      if (!myHex) return;
      endpoint =
        `${config.url}/rest/v1/wishes` +
        `?select=id,text,author,created_at&or=(author.like.W2:t=${myHex}:*,author.like.*:f=${myHex}:*,author.like.*:c=${clientHex}:*)&order=created_at.desc,id.desc&limit=${MAX_WISHES * 2}`;
    }

    const requestScopeKey = activeScopeKey;
    try {
      const res = await fetchWithTimeout(endpoint, {
        method: 'GET',
        headers: buildHeaders(config.anonKey),
      });

      if (isDisposed || requestScopeKey !== activeScopeKey) return;

      if (!res.ok) {
        const bodyText = await res.text().catch(() => '');
        console.warn('[WishWall]', res.status, bodyText);
        isCloudOnline = false;
        onStatusChange?.({ online: false, text: describeSupabaseError(res.status, bodyText) });
        emitScopedFromSources();
        return;
      }

      const rows = await res.json();
      const parsedRows = (Array.isArray(rows) ? rows : []).map(parseDirectedWishRow).filter(Boolean);

      isCloudOnline = true;
      latestCloudRows = parsedRows;
      onStatusChange?.({
        online: true,
        text: currentScope.mode === 'visitor' ? '私密投递已就绪 · 仅你与树主可见' : '专属云端同步 · 隐私隔离',
      });

      const scoped = filterAndTagWishes(parsedRows, currentScope);
      if (!hasReceivedInitialFetchForScope) {
        hasReceivedInitialFetchForScope = true;
        for (const item of scoped) {
          if (item.direction === 'received') seenReceivedIds.add(item.id);
        }
      } else if (currentScope.mode === 'owner') {
        for (const item of scoped) {
          if (item.direction === 'received' && !seenReceivedIds.has(item.id)) {
            seenReceivedIds.add(item.id);
            onNewRemoteWish?.(item);
          }
        }
      }

      emitScopedFromSources();
      syncPendingLocalWishes();

      // Count-only ambient badge in Visitor Mode (fetches integer ids only, never wish text)
      if (currentScope.mode === 'visitor' && currentScope.targetHex) {
        try {
          const countUrl =
            `${config.url}/rest/v1/wishes` +
            `?select=id&author=like.W2:t=${currentScope.targetHex}:*&limit=40`;
          const countRes = await fetchWithTimeout(countUrl, {
            method: 'GET',
            headers: buildHeaders(config.anonKey),
          });
          if (countRes.ok && requestScopeKey === activeScopeKey) {
            const idRows = await countRes.json();
            onMetaChange?.({ targetTotalCount: Array.isArray(idRows) ? idRows.length : 0 });
          }
        } catch {
          // Non-critical ambient count
        }
      }
    } catch (error) {
      console.warn('[WishWall]', error?.name || 'error', error?.message || error);
      if (isDisposed || requestScopeKey !== activeScopeKey) return;
      isCloudOnline = false;
      onStatusChange?.({ online: false, text: '云端暂未连接 · 仅本机保存' });
      emitScopedFromSources();
    }
  }

  function setScope(nextScope) {
    const mode = nextScope?.mode || 'guest';
    const next = {
      mode,
      targetName: String(nextScope?.targetName || '').trim(),
      targetHex: String(nextScope?.targetHex || ''),
      myIdentity: nextScope?.myIdentity || null,
      clientHex: String(nextScope?.clientHex || ''),
    };
    const nextKey = computeScopeKey(next);
    currentScope = next;

    if (nextKey !== activeScopeKey) {
      activeScopeKey = nextKey;
      hasReceivedInitialFetchForScope = false;
      latestCloudRows = [];
      seenReceivedIds.clear();
    }

    if (!config) {
      onStatusChange?.({
        online: false,
        text:
          mode === 'visitor'
            ? '本机模式 · 仅你与树主可见'
            : mode === 'owner'
              ? '本机专属空间 · 隐私隔离'
              : '认领专属名字后开启心愿墙',
      });
    } else if (mode === 'guest') {
      onStatusChange?.({ online: isCloudOnline, text: '认领专属名字后开启私密心愿墙' });
    } else {
      onStatusChange?.({ online: isCloudOnline, text: '正在同步你的专属心愿…' });
    }

    emitScopedFromSources();
    if (config && mode !== 'guest') {
      fetchCloudWishes();
    }
  }

  async function submitWish({ text, author }) {
    const cleanText = String(text || '').trim();
    const cleanAuthor = String(author || '').trim().slice(0, 20);

    if (currentScope.mode === 'guest') {
      return { ok: false, code: 'NEED_IDENTITY', error: '请先认领你的专属名字' };
    }
    if (cleanText.length === 0) {
      return { ok: false, error: '先写下一句冬夜心愿吧' };
    }
    if (cleanText.length > 80) {
      return { ok: false, error: '心愿请控制在 80 字以内' };
    }

    const now = Date.now();
    if (now - lastSubmitAt < SUBMIT_COOLDOWN_MS) {
      return { ok: false, error: '稍等两秒再放飞下一个心愿' };
    }
    lastSubmitAt = now;

    const clientHex = currentScope.clientHex || '0';
    let toHex = '';
    let toName = '';
    let fromHex = '0';
    let fromName = '';

    if (currentScope.mode === 'visitor') {
      toHex = currentScope.targetHex;
      toName = currentScope.targetName;
      fromName = cleanAuthor || currentScope.myIdentity?.name || '匿名好友';
      fromHex = currentScope.myIdentity?.nameHex || '0';
    } else {
      toHex = currentScope.myIdentity?.nameHex || '';
      toName = currentScope.myIdentity?.name || '';
      fromName = cleanAuthor || toName || '匿名旅人';
      fromHex = toHex;
    }

    if (!toHex) {
      return { ok: false, error: '缺少接收人信息，请刷新后重试' };
    }

    const authorEncoded = encodeWishAuthor(toHex, fromHex, clientHex, toName, fromName);

    const saveLocal = () => {
      const localRow = {
        id: `local-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        text: cleanText,
        author: authorEncoded,
        created_at: new Date().toISOString(),
      };
      const updated = [localRow, ...loadLocalWishesV2()];
      saveLocalWishesV2(updated);
      const parsed = parseDirectedWishRow(localRow);
      emitScopedFromSources();
      return {
        ok: true,
        mode: 'local',
        wish: {
          ...parsed,
          direction: currentScope.mode === 'visitor' ? 'sent' : 'received',
        },
      };
    };

    if (!config) {
      return saveLocal();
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
          author: authorEncoded,
        }),
      });

      if (!res.ok) {
        const bodyText = await res.text().catch(() => '');
        console.warn('[WishWall]', res.status, bodyText);
        isCloudOnline = false;
        onStatusChange?.({ online: false, text: describeSupabaseError(res.status, bodyText) });
        return saveLocal();
      }

      const rows = await res.json().catch(() => []);
      const row =
        Array.isArray(rows) && rows[0]
          ? rows[0]
          : {
              id: `cloud-${Date.now()}`,
              text: cleanText,
              author: authorEncoded,
              created_at: new Date().toISOString(),
            };
      const parsed = parseDirectedWishRow(row);
      if (parsed) {
        if (currentScope.mode === 'owner') {
          seenReceivedIds.add(parsed.id);
        }
        latestCloudRows = [parsed, ...latestCloudRows.filter((w) => w.id !== parsed.id)];
      }
      isCloudOnline = true;
      onStatusChange?.({
        online: true,
        text: currentScope.mode === 'visitor' ? '私密投递已就绪 · 仅你与树主可见' : '专属云端同步 · 隐私隔离',
      });
      emitScopedFromSources();
      return {
        ok: true,
        mode: 'cloud',
        wish: parsed
          ? {
              ...parsed,
              direction: currentScope.mode === 'visitor' ? 'sent' : 'received',
            }
          : null,
      };
    } catch (error) {
      console.warn('[WishWall]', error?.name || 'error', error?.message || error);
      isCloudOnline = false;
      onStatusChange?.({ online: false, text: '云端暂未连接 · 已转存本机' });
      return saveLocal();
    }
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'visible' && currentScope.mode !== 'guest') {
      fetchCloudWishes();
    }
  }

  if (config) {
    pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && currentScope.mode !== 'guest') {
        fetchCloudWishes();
      }
    }, POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', handleVisibilityChange);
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
    setScope,
    submitWish,
    claimUniqueProfile,
    enterExistingProfile,
    saveOwnerTreeSnapshot,
    fetchOwnerTreeSnapshot,
    dispose,
  };
}

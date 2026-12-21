const OWNER_IDENTITY_KEY = 'ncuaix_owner_identity_v1';
const CLIENT_TOKEN_KEY = 'ncuaix_client_token_v2';

const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;

/** Encode UTF-8 text as pure lowercase hex [0-9a-f]+ (safe for PostgREST LIKE/OR). */
export function toHexUtf8(str) {
  const bytes = new TextEncoder().encode(String(str || ''));
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

/** Decode pure lowercase hex back to UTF-8 text. */
export function fromHexUtf8(hex) {
  if (typeof hex !== 'string' || hex.length === 0 || hex.length % 2 !== 0) return '';
  if (!/^[0-9a-f]+$/i.test(hex)) return '';
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Validate & normalize a unique tree handle (1–12 Unicode code points).
 */
export function validateAndNormalizeName(raw) {
  const displayName = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!displayName) {
    return { ok: false, error: '请输入一个独一无二的名字' };
  }
  if (CONTROL_CHAR_RE.test(displayName)) {
    return { ok: false, error: '名字包含不支持的字符' };
  }
  const len = Array.from(displayName).length;
  if (len > 12) {
    return { ok: false, error: '名字请控制在 12 个字以内' };
  }
  const normName = displayName.toLowerCase();
  const nameHex = toHexUtf8(normName);
  return {
    ok: true,
    displayName,
    normName,
    nameHex,
  };
}

function randomHex16() {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(8);
    crypto.getRandomValues(buf);
    return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  let s = '';
  for (let i = 0; i < 16; i += 1) {
    s += Math.floor(Math.random() * 16).toString(16);
  }
  return s;
}

/** Persistent per-device 16-char hex token for visitor/owner private wish recall. */
export function getOrCreateClientHex() {
  try {
    const existing = localStorage.getItem(CLIENT_TOKEN_KEY);
    if (existing && /^[0-9a-f]{16}$/.test(existing)) {
      return existing;
    }
    const created = randomHex16();
    localStorage.setItem(CLIENT_TOKEN_KEY, created);
    return created;
  } catch {
    return randomHex16();
  }
}

function fallbackHashHex(input) {
  // Deterministic 128-bit (32 hex) non-crypto fallback when crypto.subtle is unavailable (HTTP LAN)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ (c * 31), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ (c + h1), 0x27d4eb2f) >>> 0;
  }
  return [h1, h2, h3, h4].map((v) => v.toString(16).padStart(8, '0')).join('');
}

/**
 * Deterministic PIN digest: returns 'OPEN' if empty, or 32-char lowercase hex hash.
 */
export async function hashNamePin(normName, pin) {
  const cleanPin = String(pin || '').trim();
  if (!cleanPin) return 'OPEN';
  const payload = `winter-pine-v2:${normName}:${cleanPin}`;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
      const bytes = new TextEncoder().encode(payload);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest))
        .slice(0, 16)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fall back below
  }
  return fallbackHashHex(payload);
}

export function loadSavedIdentity() {
  try {
    const raw = localStorage.getItem(OWNER_IDENTITY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.name === 'string' &&
      typeof parsed.normName === 'string' &&
      typeof parsed.nameHex === 'string' &&
      /^[0-9a-f]+$/.test(parsed.nameHex)
    ) {
      return {
        name: parsed.name,
        normName: parsed.normName,
        nameHex: parsed.nameHex,
        pinHash: typeof parsed.pinHash === 'string' ? parsed.pinHash : 'OPEN',
      };
    }
  } catch {
    // Ignore storage issues
  }
  return null;
}

export function saveIdentity(profile) {
  if (!profile) return;
  try {
    localStorage.setItem(
      OWNER_IDENTITY_KEY,
      JSON.stringify({
        name: profile.name,
        normName: profile.normName,
        nameHex: profile.nameHex,
        pinHash: profile.pinHash || 'OPEN',
      })
    );
  } catch {
    // Ignore storage issues
  }
}

export function clearSavedIdentity() {
  try {
    localStorage.removeItem(OWNER_IDENTITY_KEY);
  } catch {
    // Ignore storage issues
  }
}

/**
 * Controller for the Unique Identity Claim / Enter Modal (`#identity-modal`).
 */
export function createIdentityModal({
  modalEl,
  wishService,
  onIdentityConfirmed,
  onOpenChange,
}) {
  if (!modalEl) {
    return {
      isOpen: () => false,
      open: () => {},
      close: () => {},
      dispose: () => {},
    };
  }

  const backdropEl = modalEl.querySelector('.share-poster-backdrop');
  const closeBtn = modalEl.querySelector('#btn-identity-close');
  const claimTabBtn = modalEl.querySelector('#btn-identity-tab-claim');
  const enterTabBtn = modalEl.querySelector('#btn-identity-tab-enter');
  const reasonNoteEl = modalEl.querySelector('#identity-reason-note');
  const formEl = modalEl.querySelector('#identity-form');
  const nameInput = modalEl.querySelector('#identity-name-input');
  const pinWrapEl = modalEl.querySelector('#identity-pin-wrap');
  const pinInput = modalEl.querySelector('#identity-pin-input');
  const pinLabelEl = modalEl.querySelector('#identity-pin-label');
  const feedbackEl = modalEl.querySelector('#identity-feedback');
  const submitBtn = modalEl.querySelector('#btn-identity-submit');

  let mode = 'claim'; // 'claim' | 'enter'
  let isOpenState = false;
  let pendingSuccessCb = null;
  let isSubmitting = false;

  function setFeedback(text, kind = 'info', quickAction = null) {
    if (!feedbackEl) return;
    feedbackEl.textContent = '';
    feedbackEl.className = `identity-feedback${kind === 'error' ? ' is-error' : kind === 'ok' ? ' is-ok' : ''}`;
    if (!text) return;

    const msgSpan = document.createElement('span');
    msgSpan.textContent = text;
    feedbackEl.appendChild(msgSpan);

    if (quickAction?.label && typeof quickAction.onClick === 'function') {
      const actBtn = document.createElement('button');
      actBtn.type = 'button';
      actBtn.className = 'identity-quick-link';
      actBtn.textContent = quickAction.label;
      actBtn.addEventListener('click', quickAction.onClick);
      feedbackEl.appendChild(actBtn);
    }
  }

  function applyMode(nextMode, { keepFeedback = false } = {}) {
    mode = nextMode === 'enter' ? 'enter' : 'claim';
    claimTabBtn?.classList.toggle('is-active', mode === 'claim');
    enterTabBtn?.classList.toggle('is-active', mode === 'enter');
    claimTabBtn?.setAttribute('aria-selected', String(mode === 'claim'));
    enterTabBtn?.setAttribute('aria-selected', String(mode === 'enter'));

    if (mode === 'claim') {
      if (pinWrapEl) pinWrapEl.hidden = false;
      if (pinLabelEl) pinLabelEl.textContent = '保护小口令（选填）';
      if (pinInput) {
        pinInput.placeholder = '不填则可直接凭名字进入；填写后仅凭口令可进';
      }
      if (submitBtn) submitBtn.textContent = '创建并进入我的树';
    } else {
      if (pinWrapEl) pinWrapEl.hidden = false;
      if (pinLabelEl) pinLabelEl.textContent = '保护小口令（若曾设置请填写）';
      if (pinInput) {
        pinInput.placeholder = '当初未设口令可直接留空进入';
      }
      if (submitBtn) submitBtn.textContent = '进入我的圣诞树';
    }

    if (!keepFeedback) setFeedback('');
  }

  function open({
    initialMode = 'claim',
    reasonText = '',
    prefillName = '',
    onSuccess = null,
  } = {}) {
    pendingSuccessCb = typeof onSuccess === 'function' ? onSuccess : null;
    applyMode(initialMode);

    if (reasonNoteEl) {
      reasonNoteEl.textContent = reasonText || '';
      reasonNoteEl.hidden = !reasonText;
    }
    if (nameInput && prefillName) {
      nameInput.value = prefillName;
    }
    if (pinInput) {
      pinInput.value = '';
    }

    isOpenState = true;
    modalEl.classList.add('is-open');
    modalEl.setAttribute('aria-hidden', 'false');
    onOpenChange?.(true);

    window.setTimeout(() => {
      nameInput?.focus();
    }, 120);
  }

  function close() {
    if (!isOpenState) return;
    isOpenState = false;
    pendingSuccessCb = null;
    modalEl.classList.remove('is-open');
    modalEl.setAttribute('aria-hidden', 'true');
    onOpenChange?.(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;

    const rawName = nameInput?.value || '';
    const rawPin = pinInput?.value || '';

    isSubmitting = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = mode === 'claim' ? '正在核验并创建…' : '正在寻找你的树…';
    }
    setFeedback('');

    try {
      const result =
        mode === 'claim'
          ? await wishService.claimUniqueProfile({ name: rawName, pin: rawPin })
          : await wishService.enterExistingProfile({ name: rawName, pin: rawPin });

      if (!result.ok) {
        if (result.code === 'TAKEN') {
          setFeedback(result.error || '这个名字已经被认领啦，换一个独一无二的名字吧', 'error', {
            label: '这是我？去进入',
            onClick: () => {
              applyMode('enter', { keepFeedback: true });
              setFeedback('如当初设置了小口令，请在下方输入后进入', 'info');
              pinInput?.focus();
            },
          });
        } else if (result.code === 'NOT_FOUND') {
          setFeedback(result.error || '还没有找到这个名字的圣诞树', 'error', {
            label: '直接认领它',
            onClick: () => {
              applyMode('claim', { keepFeedback: true });
              setFeedback('可以直接创建为你的专属唯一名字', 'info');
            },
          });
        } else if (result.code === 'PIN_REQUIRED' || result.code === 'WRONG_PIN') {
          setFeedback(result.error || '该圣诞树受小口令保护，请输入正确口令', 'error');
          pinInput?.focus();
        } else {
          setFeedback(result.error || '操作暂未成功，请稍后重试', 'error');
        }
        return;
      }

      const profile = result.profile;
      saveIdentity(profile);
      const cb = pendingSuccessCb;
      pendingSuccessCb = null;
      close();
      onIdentityConfirmed?.(profile, mode);
      cb?.(profile);
    } finally {
      isSubmitting = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = mode === 'claim' ? '创建并进入我的树' : '进入我的圣诞树';
      }
    }
  }

  claimTabBtn?.addEventListener('click', () => applyMode('claim'));
  enterTabBtn?.addEventListener('click', () => applyMode('enter'));
  formEl?.addEventListener('submit', handleSubmit);
  closeBtn?.addEventListener('click', close);
  backdropEl?.addEventListener('click', close);

  function dispose() {
    close();
    formEl?.removeEventListener('submit', handleSubmit);
  }

  return {
    isOpen: () => isOpenState,
    open,
    close,
    dispose,
  };
}

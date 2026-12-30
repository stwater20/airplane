// Share decoded clips only within one audio context. PCM samples are Float32.
const caches = new WeakMap();
const CACHE_BYTES = 24 * 1024 * 1024;
const PRELOAD_LIMIT = 6;

function remember(cache, url, buffer) {
  const bytes = buffer.length * buffer.numberOfChannels * 4;
  if (bytes > CACHE_BYTES || cache.has(url)) return;
  let total = bytes;
  for (const entry of cache.values()) total += entry.bytes;
  for (const [key, entry] of cache) {
    if (total <= CACHE_BYTES) break;
    total -= entry.bytes;
    cache.delete(key);
  }
  cache.set(url, { buffer, bytes });
}

async function decode(ctx, url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) return null;
  const data = await response.arrayBuffer();
  if (signal.aborted) return null;
  const buffer = await ctx.decodeAudioData(data);
  return buffer?.duration > 0 ? buffer : null;
}

// The caller owns context suspension. Use a separate player and context for
// previews so listening from the pause menu preserves a paused announcement.
export class PAPlayer {
  constructor(getContext) {
    this.getContext = getContext;
    this.queue = [];
    this.current = null;
    this.paused = false;
    this.pending = new Map();
    this.muted = false;
  }

  get speaking() { return !!this.current?.source; }

  #context() {
    try {
      const ctx = this.getContext();
      return ctx?.state === 'closed' ? null : ctx;
    } catch { return null; }
  }

  async #load(ctx, url) {
    if (!caches.has(ctx)) caches.set(ctx, new Map());
    const cache = caches.get(ctx);
    const hit = cache.get(url);
    if (hit) {
      cache.delete(url);
      cache.set(url, hit);
      return hit.buffer;
    }
    const pending = this.pending.get(url);
    if (pending?.ctx === ctx) return pending.promise;

    // decodeAudioData itself cannot be aborted. Stop waiting on cancellation or timeout.
    const controller = new AbortController();
    const { signal } = controller;
    const cancelled = new Promise(resolve => signal.addEventListener('abort', () => resolve(null), { once:true }));
    const timer = setTimeout(() => controller.abort(), 8000);
    const promise = Promise.race([decode(ctx, url, signal), cancelled]).catch(() => null);
    this.pending.set(url, { ctx, controller, promise });
    try {
      const buffer = await promise;
      if (buffer && !signal.aborted) remember(cache, url, buffer);
      return buffer;
    } finally {
      clearTimeout(timer);
      if (this.pending.get(url)?.promise === promise) this.pending.delete(url);
    }
  }

  async preload(urls) {
    const ctx = this.#context();
    if (!ctx || this.muted) return;
    const loads = [];
    for (const url of new Set(urls)) {
      if (loads.length >= PRELOAD_LIMIT || this.pending.size >= PRELOAD_LIMIT) break;
      if (url) loads.push(this.#load(ctx, url));
    }
    await Promise.all(loads);
  }

  play({ url, group = 'normal', onStart, onDone, captionSeconds = 0 }) {
    // An old airspeed callout is misleading. Show it now if the radio is busy.
    if (group === 'crew' && (this.current || this.queue.length)) {
      onStart?.(0);
      onDone?.('unavailable');
      return;
    }
    const item = { url, onStart, onDone, captionSeconds, offset:0, started:false };
    if (group === 'gpws' || group === 'preview') this.#replace(item);
    else this.queue.push(item);
    this.#advance();
  }

  async #advance() {
    if (this.paused || this.current || !this.queue.length) return;
    const item = this.current = this.queue.shift();
    item.ctx = !this.muted && item.url && this.#context();
    if (item.ctx) item.buffer = await this.#load(item.ctx, item.url);
    item.ready = true;
    this.#start(item);
  }

  #start(item) {
    if (this.current !== item || this.paused || !item.ready || item.source || item.remaining > 0) return;
    const { ctx, buffer, offset } = item;
    if (this.muted || !buffer || ctx.state === 'closed') return this.#finish(item, 'unavailable');
    if (offset >= buffer.duration) return this.#finish(item, 'ended');
    try {
      const source = item.source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.onended = () => {
        if (item.source === source) this.#finish(item, 'ended');
      };
      item.startTime = ctx.currentTime;
      source.start(0, offset);
      // A closed or interrupted audio context may never fire onended.
      item.timer = setTimeout(() => this.#finish(item, 'unavailable'), (buffer.duration - offset + 2) * 1000);
    } catch {
      this.#finish(item, 'unavailable');
      return;
    }
    if (!item.started) {
      item.started = true;
      item.onStart?.(buffer.duration);
    }
  }

  #stop(item) {
    const source = item?.source;
    if (!source) return;
    clearTimeout(item.timer);
    item.source = null;
    source.onended = null;
    try { source.stop(); } catch { /* start failed */ }
    source.disconnect();
  }

  #finish(item, reason) {
    if (this.current !== item) return;
    this.#stop(item);
    if (!item.started) {
      item.started = true;
      item.remaining = item.captionSeconds;
      item.onStart?.(0);
      if (item.remaining > 0) return;
    }
    this.current = null;
    item.onDone?.(reason);
    this.#advance();
  }

  // Use real frame time rather than accelerated flight time. Keep consecutive
  // captions readable even without an audio context or a working download.
  tick(seconds) {
    const item = this.current;
    if (this.paused || !item?.remaining) return;
    item.remaining -= seconds;
    if (item.remaining <= 0) this.#finish(item, 'unavailable');
  }

  setMuted(muted) {
    this.muted = muted;
    if (!muted) return;
    for (const load of this.pending.values()) load.controller.abort();
    const item = this.current;
    if (!item?.source) return;
    item.remaining = item.buffer.duration - item.offset - (item.ctx.currentTime - item.startTime);
    this.#stop(item);
    if (item.remaining <= 0) this.#finish(item, 'ended');
  }

  pause() {
    this.paused = true;
    const item = this.current;
    if (item?.source) {
      item.offset += Math.max(0, item.ctx.currentTime - item.startTime);
      this.#stop(item);
    }
  }

  resume() {
    this.paused = false;
    if (this.current) this.#start(this.current);
    else this.#advance();
  }

  #replace(next) {
    for (const [url, load] of this.pending) {
      // Interrupt the active download but keep other preloaded callouts.
      if (next && (url !== this.current?.url || url === next.url)) continue;
      this.pending.delete(url);
      load.controller.abort();
    }
    const items = this.queue;
    this.queue = next ? [next] : [];
    if (this.current) {
      this.#stop(this.current);
      items.unshift(this.current);
      this.current = null;
    }
    for (const item of items) item.onDone?.('cancelled');
  }

  cancel() { this.#replace(null); }
}

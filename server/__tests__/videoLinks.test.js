import express from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  clearVideoLinkCache, parseShortLink, registerVideoLinkRoute, resolveTikTokShortLink,
} from '../videoLinks.js';

const SHORT = 'https://vt.tiktok.com/ZSsV7AWUU/';
const FULL = 'https://www.tiktok.com/@katlego.stays/video/7441234567890123456';

const redirect = (location, status = 301) => ({
  status,
  headers: new Headers(location ? { location } : {}),
  body: null,
});

describe('parseShortLink', () => {
  it('accepts only TikTok share links', () => {
    expect(parseShortLink(SHORT)).not.toBeNull();
    expect(parseShortLink('https://vm.tiktok.com/ZMabc123/')).not.toBeNull();
    expect(parseShortLink('https://www.tiktok.com/t/ZTabc123/')).not.toBeNull();

    expect(parseShortLink(FULL)).toBeNull();
    expect(parseShortLink('https://example.com/ZSsV7AWUU/')).toBeNull();
    expect(parseShortLink('https://vt.tiktok.com.evil.test/ZSsV7AWUU/')).toBeNull();
    expect(parseShortLink('https://user@vt.tiktok.com/ZSsV7AWUU/')).toBeNull();
    expect(parseShortLink('https://vt.tiktok.com:8443/ZSsV7AWUU/')).toBeNull();
    expect(parseShortLink('file:///etc/passwd')).toBeNull();
    expect(parseShortLink(undefined)).toBeNull();
  });
});

describe('resolveTikTokShortLink', () => {
  it('follows the redirect to the full video link, dropping tracking parameters', async () => {
    const fetchImpl = vi.fn(async () => redirect(`${FULL}?_r=1&_t=ZS-abc`));
    await expect(resolveTikTokShortLink(SHORT, { fetchImpl })).resolves.toBe(FULL);
    expect(fetchImpl.mock.calls[0][1]).toMatchObject({ redirect: 'manual' });
  });

  it('follows more than one hop, and the mobile /v/<id>.html form', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(redirect('https://www.tiktok.com/t/ZTabc123/'))
      .mockResolvedValueOnce(redirect('https://m.tiktok.com/v/7441234567890123456.html'));
    await expect(resolveTikTokShortLink(SHORT, { fetchImpl }))
      .resolves.toBe('https://www.tiktok.com/@tiktok/video/7441234567890123456');
  });

  it('never follows a redirect off tiktok.com', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(redirect('https://evil.test/@x/video/7441234567890123456'));
    await expect(resolveTikTokShortLink(SHORT, { fetchImpl })).resolves.toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('gives up on a link that does not redirect, or a network failure', async () => {
    await expect(resolveTikTokShortLink(SHORT, { fetchImpl: async () => redirect(null, 200) })).resolves.toBeNull();
    await expect(resolveTikTokShortLink(SHORT, { fetchImpl: async () => { throw new Error('down'); } })).resolves.toBeNull();
  });

  it('stops after a few hops', async () => {
    const fetchImpl = vi.fn(async () => redirect('https://www.tiktok.com/t/ZTloop/'));
    await expect(resolveTikTokShortLink(SHORT, { fetchImpl })).resolves.toBeNull();
    expect(fetchImpl.mock.calls.length).toBeLessThanOrEqual(4);
  });

  it('fetches nothing for a link that is not a share link', async () => {
    const fetchImpl = vi.fn();
    await expect(resolveTikTokShortLink('https://example.com/a', { fetchImpl })).resolves.toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('GET /api/video/resolve', () => {
  const servers = [];
  afterEach(async () => {
    clearVideoLinkCache();
    await Promise.all(servers.splice(0).map((s) => new Promise((done) => s.close(done))));
  });

  async function start(resolve) {
    const app = express();
    registerVideoLinkRoute(app, { resolve });
    const server = await new Promise((ready) => {
      const s = app.listen(0, '127.0.0.1', () => ready(s));
    });
    servers.push(server);
    return (url) => fetch(`http://127.0.0.1:${server.address().port}/api/video/resolve?url=${encodeURIComponent(url)}`);
  }

  it('answers with the full link, and remembers it', async () => {
    const resolve = vi.fn(async () => FULL);
    const ask = await start(resolve);

    const first = await ask(SHORT);
    expect(first.status).toBe(200);
    await expect(first.json()).resolves.toEqual({ url: FULL });

    await ask(SHORT);
    expect(resolve).toHaveBeenCalledTimes(1);
  });

  it('refuses anything but a TikTok share link without fetching it', async () => {
    const resolve = vi.fn();
    const ask = await start(resolve);
    const res = await ask('http://169.254.169.254/latest/meta-data/');
    expect(res.status).toBe(400);
    expect(resolve).not.toHaveBeenCalled();
  });

  it('says so when the link leads nowhere', async () => {
    const ask = await start(async () => null);
    expect((await ask(SHORT)).status).toBe(404);
  });
});

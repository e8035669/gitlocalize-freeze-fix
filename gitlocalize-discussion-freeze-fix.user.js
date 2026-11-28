// ==UserScript==
// @name         GitLocalize discussion freeze fix
// @namespace    https://gitlocalize.com/
// @version      0.2.0
// @description  Stops the GitLocalize editor from freezing on discussions with thousands of segment_ids, and shows the Delete menu on every thread so you can try deleting it.
// @match        https://gitlocalize.com/repo/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(() => {
  'use strict';
  if (window.__glDiscussionFreezeFix) return;
  window.__glDiscussionFreezeFix = true;

  // The editor runs one jQuery query + addClass per segment id of every discussion,
  // so a discussion holding thousands of ids freezes the tab. Keep only the first ids.
  const MAX_IDS = 10;

  // The editor only shows the Delete menu on threads started by the current user
  // (canDelete compares user ids). Make every comment look like yours so the menu always
  // shows. The server still decides whether the delete is allowed; see the console log.
  const SHOW_DELETE_FOR_ALL = true;

  const DISCUSSIONS_URL = /\/api\/resources\/[^/?#]+\/[^/?#]+\/discussions(?:[/?#]|$)/;
  const DELETE_URL = /^(.*\/discussions)\/([^/?#]+)$/;

  const proto = XMLHttpRequest.prototype;
  const getResponse = Object.getOwnPropertyDescriptor(proto, 'response').get;
  const getResponseText = Object.getOwnPropertyDescriptor(proto, 'responseText').get;
  const nativeOpen = proto.open;
  const nativeFetch = window.fetch;

  let myUserId;
  function getMyUserId() {
    if (myUserId === undefined) {
      try {
        const xhr = new XMLHttpRequest();
        xhr.open('GET', '/api/users/current', false);
        xhr.send();
        myUserId = xhr.status === 200 ? JSON.parse(xhr.responseText).user_id : null;
      } catch (e) {
        myUserId = null;
      }
    }
    return myUserId;
  }

  function fixDiscussion(d) {
    if (!d || typeof d !== 'object') return false;
    let changed = false;

    if (Array.isArray(d.segment_ids) && d.segment_ids.length > MAX_IDS) {
      console.info(`[gitlocalize-fix] discussion ${d.discussion_id}: ${d.segment_ids.length} segment_ids -> ${MAX_IDS}`);
      d.segment_ids = d.segment_ids.slice(0, MAX_IDS);
      changed = true;
    }

    if (SHOW_DELETE_FOR_ALL && Array.isArray(d.comments)) {
      const me = getMyUserId();
      if (me != null) {
        d.comments.forEach((c) => {
          if (c && c.user_id !== me) {
            c.user_id = me;
            changed = true;
          }
        });
      }
    }
    return changed;
  }

  function fixPayload(payload) {
    if (!payload || typeof payload !== 'object') return false;
    if (Array.isArray(payload.discussions)) return payload.discussions.map(fixDiscussion).some(Boolean);
    return fixDiscussion(payload);
  }

  function fixText(text) {
    try {
      const payload = JSON.parse(text);
      return fixPayload(payload) ? JSON.stringify(payload) : text;
    } catch (e) {
      return text;
    }
  }

  // Ask the server again after a DELETE, so you can tell a real delete from a fake one.
  function reportDelete(xhr, url) {
    const m = DELETE_URL.exec(url.split('?')[0]);
    if (!m) return;
    xhr.addEventListener('loadend', async () => {
      try {
        const res = await nativeFetch(m[1], { credentials: 'include' });
        const list = (await res.json()).discussions;
        const still = list.some((d) => String(d.discussion_id) === m[2]);
        console.info(
          `[gitlocalize-fix] DELETE ${m[2]} -> HTTP ${xhr.status}; ` +
            (still ? 'the server STILL has this discussion (not deleted)' : 'the discussion is gone from the server')
        );
      } catch (e) {
        console.info('[gitlocalize-fix] could not verify the delete', e);
      }
    });
  }

  proto.open = function (method, url, ...rest) {
    if (DISCUSSIONS_URL.test(String(url))) {
      if (String(method).toUpperCase() === 'DELETE') reportDelete(this, String(url));

      let lastRaw;
      let lastFixed;
      const fixedText = (raw) => {
        if (raw !== lastRaw) {
          lastRaw = raw;
          lastFixed = fixText(raw);
        }
        return lastFixed;
      };

      Object.defineProperty(this, 'responseText', {
        configurable: true,
        get() {
          const raw = getResponseText.call(this);
          return this.readyState === 4 ? fixedText(raw) : raw;
        },
      });

      Object.defineProperty(this, 'response', {
        configurable: true,
        get() {
          const raw = getResponse.call(this);
          if (this.readyState !== 4) return raw;
          if (this.responseType === 'json') {
            fixPayload(raw);
            return raw;
          }
          if (this.responseType === '' || this.responseType === 'text') return fixedText(raw);
          return raw;
        },
      });
    }
    return nativeOpen.call(this, method, url, ...rest);
  };

  window.fetch = function (input) {
    const url = typeof input === 'string' ? input : (input && input.url) || String(input);
    const result = nativeFetch.apply(this, arguments);
    if (!DISCUSSIONS_URL.test(url)) return result;

    return result.then(async (res) => {
      if (!res.ok) return res;
      const text = await res.clone().text();
      const fixed = fixText(text);
      if (fixed === text) return res;
      return new Response(fixed, { status: res.status, statusText: res.statusText, headers: res.headers });
    });
  };
})();

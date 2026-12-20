/* Ayyi SetList Archive service worker.
 *
 * Two caches:
 * - ayyi-shell-v<N>: app shell + same-origin statics (stale-while-revalidate).
 * - ayyi-audio-v<N>: per-track offline downloads, filled only when the user
 *   taps a track's download button (mobile PWA). Playback requests for a
 *   downloaded track are served from here — including Range requests
 *   (206 + Content-Range) so play/seek works fully offline. The cache key
 *   is stable per track: our origin + /offline-audio/ + the audio URL
 *   pathname, with the Dropbox signature query ignored, so a cached copy
 *   keeps playing after the signed URL rotates or expires (until removed
 *   or evicted by the browser). Shell deploys never wipe this cache:
 *   activate only deletes superseded ayyi-shell-* / ayyi-audio-* buckets.
 */
var CACHE_NAME = 'ayyi-shell-v1';
var AUDIO_CACHE_NAME = 'ayyi-audio-v1';
var AUDIO_PATH_PREFIX = '/offline-audio/';
var PRECACHE = ['/', '/index.html', '/favicon.svg', '/manifest.webmanifest'];

function isMp3Path(pathname) {
  return /\.mp3$/i.test(pathname);
}

/* Stable per-track cache key, mirroring offlineCacheKey() in
 * src/lib/offlineAudio.ts. */
function audioCacheKey(url) {
  if (url.origin === self.location.origin && url.pathname.indexOf(AUDIO_PATH_PREFIX) === 0) {
    return url.origin + url.pathname;
  }
  return self.location.origin + AUDIO_PATH_PREFIX + url.pathname.replace(/^\/+/, '');
}

/* Single-range parse against a known size. Returns null (serve full),
 * 'unsatisfiable' (416), or {start, end} inclusive. */
function parseRangeHeader(range, size) {
  if (!range || !size || size <= 0) return null;
  var match = String(range).match(/^bytes=(\d*)-(\d*)$/);
  if (!match) return null;
  var startPart = match[1];
  var endPart = match[2];
  if (startPart === '' && endPart === '') return null;
  if (startPart === '') {
    var suffix = parseInt(endPart, 10);
    if (!suffix || suffix <= 0) return null;
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  var start = parseInt(startPart, 10);
  if (isNaN(start) || start < 0) return null;
  if (start >= size) return 'unsatisfiable';
  if (endPart === '') return { start: start, end: size - 1 };
  var end = parseInt(endPart, 10);
  if (isNaN(end) || end < start) return null;
  return { start: start, end: Math.min(end, size - 1) };
}

/* Serve a cached track, slicing for Range requests. The response carries
 * CORS headers so <audio crossOrigin="anonymous"> (and the analyser fed
 * from it) stays CORS-clean when the bytes come from cache. */
function serveCachedAudio(request, cached) {
  return cached.blob().then(function (blob) {
    var size = blob.size;
    var headers = new Headers();
    headers.set('Content-Type', 'audio/mpeg');
    headers.set('Accept-Ranges', 'bytes');
    headers.set('Access-Control-Allow-Origin', '*');
    headers.set('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    var range = parseRangeHeader(request.headers.get('range'), size);
    if (range === 'unsatisfiable') {
      headers.set('Content-Range', 'bytes */' + size);
      return new Response(null, { status: 416, headers: headers });
    }
    if (range) {
      var slice = blob.slice(range.start, range.end + 1, 'audio/mpeg');
      headers.set('Content-Length', String(slice.size));
      headers.set('Content-Range', 'bytes ' + range.start + '-' + range.end + '/' + size);
      return new Response(slice, { status: 206, headers: headers });
    }
    headers.set('Content-Length', String(size));
    return new Response(blob.slice(0, size, 'audio/mpeg'), { status: 200, headers: headers });
  });
}

function postToClient(source, payload) {
  try {
    if (source && source.postMessage) {
      source.postMessage(payload);
      return;
    }
  } catch (err) {
    /* fall through to broadcast */
  }
  self.clients
    .matchAll({ includeUncontrolled: true })
    .then(function (clients) {
      clients.forEach(function (client) {
        client.postMessage(payload);
      });
    })
    .catch(function () {});
}

/* Download one track into the audio cache, streaming the response body
 * into Cache Storage while a teed branch counts bytes for progress.
 * Runs inside the worker so the page never holds the file in memory and
 * the fetch does not re-enter this worker's fetch handler. */
function handleAudioDownload(payload, source) {
  var id = payload.id;
  var cacheKey = payload.cacheKey;
  var audioUrl = payload.audioUrl;

  function reply(type, extra) {
    var message = { type: type, id: id };
    if (extra) {
      Object.keys(extra).forEach(function (key) {
        message[key] = extra[key];
      });
    }
    postToClient(source, message);
  }

  return (async function () {
    var cache = null;
    try {
      var keyUrl = new URL(cacheKey);
      if (
        keyUrl.origin !== self.location.origin ||
        keyUrl.pathname.indexOf(AUDIO_PATH_PREFIX) !== 0
      ) {
        throw new Error('Invalid offline cache key.');
      }
      cache = await caches.open(AUDIO_CACHE_NAME);
      var response = await fetch(audioUrl, { mode: 'cors', credentials: 'omit' });
      if (!response.ok) {
        throw new Error(
          'Download failed (HTTP ' + response.status + '). The link may have expired.',
        );
      }
      if (!response.body) {
        throw new Error('Download stream unavailable in this browser.');
      }
      var total = parseInt(response.headers.get('content-length') || '0', 10) || 0;

      if (total > 0 && navigator.storage && navigator.storage.estimate) {
        var estimate = await navigator.storage.estimate();
        if (estimate.quota && (estimate.usage || 0) + total > estimate.quota) {
          throw new Error('Not enough device storage to download this mix.');
        }
      }

      var parts = response.body.tee();
      var loaded = 0;
      var lastPct = -1;
      var lastSent = 0;
      var counting = (async function () {
        var reader = parts[1].getReader();
        for (;;) {
          var step = await reader.read();
          if (step.done) break;
          loaded += step.value.byteLength;
          var pct = total > 0 ? Math.floor((loaded / total) * 100) : null;
          var shouldReport = pct !== null ? pct !== lastPct : loaded - lastSent >= 1024 * 1024;
          if (shouldReport) {
            lastPct = pct === null ? lastPct : pct;
            lastSent = loaded;
            reply('AYYI_DOWNLOAD_PROGRESS', {
              loaded: loaded,
              total: total,
              progress: pct,
            });
          }
        }
      })();

      var storedHeaders = new Headers();
      storedHeaders.set('Content-Type', 'audio/mpeg');
      if (total > 0) storedHeaders.set('Content-Length', String(total));
      storedHeaders.set('Accept-Ranges', 'bytes');

      try {
        await cache.put(cacheKey, new Response(parts[0], { headers: storedHeaders }));
      } catch (streamError) {
        // Some engines reject streamed cache.put bodies; re-fetch as a blob.
        var retry = await fetch(audioUrl, { mode: 'cors', credentials: 'omit' });
        if (!retry.ok) throw streamError;
        var blob = await retry.blob();
        await cache.put(cacheKey, new Response(blob, { headers: storedHeaders }));
        loaded = blob.size;
        if (!total) total = blob.size;
      }
      await counting;

      if (total > 0 && loaded > 0 && loaded !== total) {
        throw new Error('Downloaded file was incomplete. Please try again.');
      }
      reply('AYYI_DOWNLOAD_COMPLETE', { loaded: loaded, total: total, progress: 100 });
    } catch (error) {
      try {
        if (cache) await cache.delete(cacheKey);
      } catch (cleanupError) {
        /* nothing to clean */
      }
      var message;
      if (error && error.name === 'QuotaExceededError') {
        message = 'Not enough device storage to download this mix.';
      } else if (error && error.message) {
        message = error.message;
      } else {
        message = 'Download failed. Check your connection and try again.';
      }
      reply('AYYI_DOWNLOAD_ERROR', { message: message });
    }
  })();
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(function (cache) {
        return cache.addAll(PRECACHE);
      })
      .then(function () {
        return self.skipWaiting();
      }),
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        return Promise.all(
          keys.map(function (key) {
            var isOldShell = key.indexOf('ayyi-shell-') === 0 && key !== CACHE_NAME;
            var isOldAudio = key.indexOf('ayyi-audio-') === 0 && key !== AUDIO_CACHE_NAME;
            if (isOldShell || isOldAudio) return caches.delete(key);
            return undefined;
          }),
        );
      })
      .then(function () {
        return self.clients.claim();
      }),
  );
});

self.addEventListener('message', function (event) {
  var data = event.data;
  if (data && data.type === 'AYYI_DOWNLOAD_AUDIO' && data.id && data.audioUrl && data.cacheKey) {
    event.waitUntil(handleAudioDownload(data, event.source));
  }
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url;
  try {
    url = new URL(request.url);
  } catch (err) {
    return;
  }

  // Downloaded audio: serve from the audio cache (Range-aware) so playback
  // and seeking work offline. Matches the Dropbox URL by pathname, ignoring
  // its signature query. A cache miss falls through to the network.
  var isVirtualAudio =
    url.origin === self.location.origin && url.pathname.indexOf(AUDIO_PATH_PREFIX) === 0;
  var isCrossOriginAudio = url.origin !== self.location.origin && isMp3Path(url.pathname);
  if (isVirtualAudio || isCrossOriginAudio) {
    var key = audioCacheKey(url);
    event.respondWith(
      caches
        .open(AUDIO_CACHE_NAME)
        .then(function (cache) {
          return cache.match(key);
        })
        .then(function (cached) {
          if (cached) return serveCachedAudio(request, cached);
          return fetch(request);
        })
        .catch(function () {
          return fetch(request);
        }),
    );
    return;
  }

  var range = request.headers.get('range');
  if (range) return;

  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(function (response) {
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put('/index.html', copy);
          });
          return response;
        })
        .catch(function () {
          return caches.match('/index.html');
        }),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(function (cached) {
      var network = fetch(request)
        .then(function (response) {
          if (response.ok) {
            var copy = response.clone();
            caches.open(CACHE_NAME).then(function (cache) {
              cache.put(request, copy);
            });
          }
          return response;
        })
        .catch(function () {
          return cached;
        });
      return cached || network;
    }),
  );
});

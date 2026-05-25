function sendVisibility() {
  chrome.runtime
    .sendMessage({
      type: 'visibility',
      visibility: document.visibilityState,
      ts: Date.now()
    })
    .catch(() => {});
}

function watchMedia() {
  const attach = (el) => {
    el.addEventListener('play', () => {
      chrome.runtime.sendMessage({ type: 'media', playing: true }).catch(() => {});
    });
    el.addEventListener('pause', () => {
      chrome.runtime.sendMessage({ type: 'media', playing: false }).catch(() => {});
    });
  };

  document.querySelectorAll('video, audio').forEach(attach);

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      m.addedNodes.forEach((node) => {
        if (node.nodeName === 'VIDEO' || node.nodeName === 'AUDIO') attach(node);
        if (node.querySelectorAll) {
          node.querySelectorAll('video, audio').forEach(attach);
        }
      });
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
}

sendVisibility();
watchMedia();
document.addEventListener('visibilitychange', sendVisibility);

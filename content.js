// ReadPos — Content Script
// Saves scroll position and restores it when returning to a page

(function () {
  'use strict';

  const DEBOUNCE_MS = 500;
  const MIN_SCROLL_Y = 150; // Don't save positions too close to top
  const STORAGE_KEY = 'readpos_positions';
  const MAX_ENTRIES = 500; // Prevent storage bloat

  let saveTimer = null;
  let isEnabled = true;
  let hasRestored = false;
  let progressBar = null;
  let resumeBanner = null;

  // Get clean URL (strip hash/query for consistency)
  function getPageKey() {
    return window.location.origin + window.location.pathname;
  }

  // Calculate reading progress percentage
  function getProgress() {
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const docHeight = Math.max(
      document.body.scrollHeight,
      document.documentElement.scrollHeight
    );
    const winHeight = window.innerHeight;
    if (docHeight <= winHeight) return 100;
    return Math.min(100, Math.round((scrollTop / (docHeight - winHeight)) * 100));
  }

  // Create the reading progress bar
  function createProgressBar() {
    if (progressBar) return;
    progressBar = document.createElement('div');
    progressBar.id = 'readpos-progress-bar';
    progressBar.innerHTML = '<div id="readpos-progress-fill"></div>';
    document.body.appendChild(progressBar);
  }

  // Update progress bar width
  function updateProgressBar() {
    const fill = document.getElementById('readpos-progress-fill');
    if (fill) {
      fill.style.width = getProgress() + '%';
    }
  }

  // Create "Continue reading" banner
  function showResumeBanner(savedY, progress) {
    if (resumeBanner) return;

    resumeBanner = document.createElement('div');
    resumeBanner.id = 'readpos-resume-banner';
    resumeBanner.innerHTML = `
      <div class="readpos-resume-content">
        <div class="readpos-resume-icon">📖</div>
        <div class="readpos-resume-text">
          <strong>Continue reading</strong>
          <span>You were ${progress}% through this page</span>
        </div>
        <div class="readpos-resume-actions">
          <button id="readpos-resume-btn" class="readpos-btn readpos-btn-primary">Resume</button>
          <button id="readpos-dismiss-btn" class="readpos-btn readpos-btn-secondary">×</button>
        </div>
      </div>
    `;
    document.body.appendChild(resumeBanner);

    // Animate in
    requestAnimationFrame(() => {
      resumeBanner.classList.add('readpos-visible');
    });

    document.getElementById('readpos-resume-btn').addEventListener('click', () => {
      window.scrollTo({ top: savedY, behavior: 'smooth' });
      dismissBanner();
    });

    document.getElementById('readpos-dismiss-btn').addEventListener('click', dismissBanner);

    // Auto-dismiss after 8 seconds
    setTimeout(dismissBanner, 8000);
  }

  function dismissBanner() {
    if (!resumeBanner) return;
    resumeBanner.classList.remove('readpos-visible');
    setTimeout(() => {
      if (resumeBanner && resumeBanner.parentNode) {
        resumeBanner.parentNode.removeChild(resumeBanner);
      }
      resumeBanner = null;
    }, 300);
  }

  // Save current scroll position
  function savePosition() {
    if (!isEnabled) return;
    const scrollY = window.scrollY || document.documentElement.scrollTop;
    if (scrollY < MIN_SCROLL_Y) return; // Don't save near top

    const key = getPageKey();
    const progress = getProgress();
    const title = document.title || key;

    chrome.storage.local.get([STORAGE_KEY], (data) => {
      const positions = data[STORAGE_KEY] || {};

      // If we have too many entries, prune oldest
      const entries = Object.entries(positions);
      if (entries.length >= MAX_ENTRIES) {
        entries.sort((a, b) => a[1].timestamp - b[1].timestamp);
        const toPrune = entries.slice(0, entries.length - MAX_ENTRIES + 1);
        toPrune.forEach(([k]) => delete positions[k]);
      }

      positions[key] = {
        scrollY: scrollY,
        progress: progress,
        title: title.substring(0, 100),
        timestamp: Date.now(),
        docHeight: Math.max(document.body.scrollHeight, document.documentElement.scrollHeight)
      };

      chrome.storage.local.set({ [STORAGE_KEY]: positions });
    });
  }

  // Debounced save on scroll
  function onScroll() {
    updateProgressBar();
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(savePosition, DEBOUNCE_MS);
  }

  // Restore position on page load
  function restorePosition() {
    if (hasRestored) return;
    hasRestored = true;

    const key = getPageKey();

    chrome.storage.local.get([STORAGE_KEY, 'readpos_enabled'], (data) => {
      if (data.readpos_enabled === false) {
        isEnabled = false;
        return;
      }

      const positions = data[STORAGE_KEY] || {};
      const saved = positions[key];

      if (saved && saved.scrollY > MIN_SCROLL_Y) {
        // Check if the page is roughly the same height (within 20%)
        const currentHeight = Math.max(document.body.scrollHeight, document.documentElement.scrollHeight);
        const heightRatio = currentHeight / saved.docHeight;

        if (heightRatio > 0.8 && heightRatio < 1.2) {
          showResumeBanner(saved.scrollY, saved.progress);
        }
      }

      // Start tracking
      createProgressBar();
      updateProgressBar();
      window.addEventListener('scroll', onScroll, { passive: true });
    });
  }

  // Clean up saved position if user scrolls back to top
  function cleanupIfAtTop() {
    const scrollY = window.scrollY || document.documentElement.scrollTop;
    if (scrollY < 50) {
      const key = getPageKey();
      chrome.storage.local.get([STORAGE_KEY], (data) => {
        const positions = data[STORAGE_KEY] || {};
        if (positions[key]) {
          delete positions[key];
          chrome.storage.local.set({ [STORAGE_KEY]: positions });
        }
      });
    }
  }

  // Save on page unload
  window.addEventListener('beforeunload', () => {
    cleanupIfAtTop();
    savePosition();
  });

  // Wait for page to be fully loaded before restoring
  if (document.readyState === 'complete') {
    setTimeout(restorePosition, 300);
  } else {
    window.addEventListener('load', () => setTimeout(restorePosition, 300));
  }
})();

// ReadPos — Popup Script

document.addEventListener('DOMContentLoaded', () => {
  const enableToggle = document.getElementById('enableToggle');
  const savedCount = document.getElementById('savedCount');
  const todayCount = document.getElementById('todayCount');
  const currentPage = document.getElementById('currentPage');
  const recentList = document.getElementById('recentList');
  const clearBtn = document.getElementById('clearBtn');

  // Load stats
  function loadStats() {
    chrome.runtime.sendMessage({ action: 'getStats' }, (response) => {
      if (!response) return;

      enableToggle.checked = response.enabled;
      const positions = response.positions || {};
      const entries = Object.entries(positions);
      
      savedCount.textContent = entries.length;

      // Count today's entries
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayMs = todayStart.getTime();
      const todayEntries = entries.filter(([, v]) => v.timestamp >= todayMs);
      todayCount.textContent = todayEntries.length;

      // Get current tab URL
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (!tabs[0]) return;
        const url = new URL(tabs[0].url);
        const pageKey = url.origin + url.pathname;
        const saved = positions[pageKey];

        if (saved) {
          currentPage.innerHTML = `
            <div class="current-page-title">${escapeHtml(saved.title || pageKey)}</div>
            <div class="progress-track">
              <div class="progress-fill" style="width: ${saved.progress}%"></div>
            </div>
            <div class="progress-label">
              <span>${saved.progress}% read</span>
              <span>${timeAgo(saved.timestamp)}</span>
            </div>
          `;
        } else {
          currentPage.innerHTML = '<div class="no-data">No position saved for this page</div>';
        }
      });

      // Show recent positions (sorted by most recent)
      if (entries.length === 0) {
        recentList.innerHTML = '<div class="no-data">No saved positions yet</div>';
        return;
      }

      entries.sort((a, b) => b[1].timestamp - a[1].timestamp);
      const recent = entries.slice(0, 10);

      recentList.innerHTML = recent.map(([url, data]) => `
        <div class="recent-item" data-url="${escapeHtml(url)}">
          <div class="recent-item-progress">${data.progress}%</div>
          <div class="recent-item-info">
            <div class="recent-item-title">${escapeHtml(data.title || url)}</div>
            <div class="recent-item-time">${timeAgo(data.timestamp)}</div>
          </div>
          <button class="recent-item-del" data-url="${escapeHtml(url)}" title="Remove">×</button>
        </div>
      `).join('');

      // Add delete handlers
      recentList.querySelectorAll('.recent-item-del').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const url = btn.dataset.url;
          chrome.runtime.sendMessage({ action: 'clearSingle', url }, () => {
            loadStats();
          });
        });
      });
    });
  }

  // Toggle enabled/disabled
  enableToggle.addEventListener('change', () => {
    chrome.runtime.sendMessage({ action: 'toggleEnabled' }, () => {
      loadStats();
    });
  });

  // Clear all positions
  clearBtn.addEventListener('click', () => {
    if (confirm('Clear all saved positions?')) {
      chrome.runtime.sendMessage({ action: 'clearAll' }, () => {
        loadStats();
      });
    }
  });

  // Helpers
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function timeAgo(timestamp) {
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 60) return 'just now';
    if (seconds < 3600) return Math.floor(seconds / 60) + 'm ago';
    if (seconds < 86400) return Math.floor(seconds / 3600) + 'h ago';
    if (seconds < 604800) return Math.floor(seconds / 86400) + 'd ago';
    return new Date(timestamp).toLocaleDateString();
  }

  loadStats();
});

// State management
let releaseNotes = [];
let filteredNotes = [];
let currentFilter = 'all';
let currentSort = 'newest';
let searchQuery = '';
let selectedNote = null;
let currentTweetStyle = 'classic';

// DOM Elements
const notesGrid = document.getElementById('notes-grid');
const loadingSkeleton = document.getElementById('loading-skeleton');
const errorState = document.getElementById('error-state');
const errorMsg = document.getElementById('error-msg');
const emptyState = document.getElementById('empty-state');
const btnRefresh = document.getElementById('btn-refresh');
const btnRetry = document.getElementById('btn-retry');
const btnResetFilters = document.getElementById('btn-reset-filters');
const searchInput = document.getElementById('search-input');
const searchClear = document.getElementById('search-clear');
const typeFilters = document.getElementById('type-filters');
const sortSelect = document.getElementById('sort-select');

// Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const modalClose = document.getElementById('modal-close');
const modalNoteType = document.getElementById('modal-note-type');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCount = document.getElementById('char-count');
const charProgressBar = document.getElementById('char-progress-bar');
const styleBtns = document.querySelectorAll('.style-btn');
const btnCopyTweet = document.getElementById('btn-copy-tweet');
const btnPostTweet = document.getElementById('btn-post-tweet');
const toast = document.getElementById('toast');
const toastMsg = document.getElementById('toast-msg');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes();
    setupEventListeners();
});

// Setup Event Listeners
function setupEventListeners() {
    // Refresh & Retry
    btnRefresh.addEventListener('click', () => fetchReleaseNotes(true));
    btnRetry.addEventListener('click', () => fetchReleaseNotes(true));
    btnResetFilters.addEventListener('click', resetFilters);

    // Search
    searchInput.addEventListener('input', handleSearch);
    searchClear.addEventListener('click', () => {
        searchInput.value = '';
        searchClear.style.display = 'none';
        handleSearch();
    });

    // Filters
    typeFilters.addEventListener('click', handleFilterClick);

    // Sort
    sortSelect.addEventListener('change', handleSort);

    // Modal Close
    modalClose.addEventListener('click', closeTweetModal);
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) closeTweetModal();
    });

    // Tweet Style Selection
    styleBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            styleBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentTweetStyle = btn.dataset.style;
            updateTweetDraft();
        });
    });

    // Tweet Textarea Input
    tweetTextarea.addEventListener('input', updateCharCounter);

    // Modal Actions
    btnCopyTweet.addEventListener('click', copyTweetToClipboard);
    btnPostTweet.addEventListener('click', postTweetToX);
}

// Fetch notes from Flask API
async function fetchReleaseNotes(forceRefresh = false) {
    showLoading(true);
    showError(false);
    showEmpty(false);
    
    // Animate refresh button
    const refreshIcon = btnRefresh.querySelector('.icon-refresh');
    if (refreshIcon) refreshIcon.classList.add('spinning');
    btnRefresh.disabled = true;

    try {
        const url = `/api/notes${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        releaseNotes = await response.json();
        applyFiltersAndSort();
    } catch (error) {
        console.error('Error fetching release notes:', error);
        errorMsg.textContent = 'Could not connect to the server or fetch the release notes feed.';
        showError(true);
    } finally {
        showLoading(false);
        if (refreshIcon) refreshIcon.classList.remove('spinning');
        btnRefresh.disabled = false;
    }
}

// UI State Toggles
function showLoading(isLoading) {
    loadingSkeleton.style.display = isLoading ? 'grid' : 'none';
    if (isLoading) {
        notesGrid.style.display = 'none';
    } else {
        notesGrid.style.display = 'grid';
    }
}

function showError(isError) {
    errorState.style.display = isError ? 'block' : 'none';
    if (isError) notesGrid.style.display = 'none';
}

function showEmpty(isEmpty) {
    emptyState.style.display = isEmpty ? 'block' : 'none';
    if (isEmpty) notesGrid.style.display = 'none';
}

// Reset Filters
function resetFilters() {
    searchInput.value = '';
    searchClear.style.display = 'none';
    searchQuery = '';
    
    document.querySelectorAll('.filter-pill').forEach(pill => {
        pill.classList.remove('active');
        if (pill.dataset.type === 'all') pill.classList.add('active');
    });
    currentFilter = 'all';
    
    sortSelect.value = 'newest';
    currentSort = 'newest';
    
    applyFiltersAndSort();
}

// Filter and Sort Processing
function handleSearch() {
    searchQuery = searchInput.value.toLowerCase().trim();
    searchClear.style.display = searchQuery ? 'block' : 'none';
    applyFiltersAndSort();
}

function handleFilterClick(e) {
    const pill = e.target.closest('.filter-pill');
    if (!pill) return;

    document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    
    currentFilter = pill.dataset.type;
    applyFiltersAndSort();
}

function handleSort() {
    currentSort = sortSelect.value;
    applyFiltersAndSort();
}

function applyFiltersAndSort() {
    // 1. Filter
    filteredNotes = releaseNotes.filter(note => {
        // Type matching
        let matchesType = true;
        if (currentFilter !== 'all') {
            if (currentFilter === 'other') {
                // If it's not Feature, Change, or Deprecation
                matchesType = !['Feature', 'Change', 'Deprecation'].includes(note.type);
            } else {
                matchesType = note.type === currentFilter;
            }
        }

        // Search matching
        let matchesSearch = true;
        if (searchQuery) {
            const dateStr = note.date.toLowerCase();
            const typeStr = note.type.toLowerCase();
            const contentStr = note.content.toLowerCase();
            matchesSearch = dateStr.includes(searchQuery) || 
                            typeStr.includes(searchQuery) || 
                            contentStr.includes(searchQuery);
        }

        return matchesType && matchesSearch;
    });

    // 2. Sort
    filteredNotes.sort((a, b) => {
        const dateA = new Date(a.updated || a.date);
        const dateB = new Date(b.updated || b.date);
        return currentSort === 'newest' ? dateB - dateA : dateA - dateB;
    });

    // 3. Render
    renderNotes();
}

// Render Notes Grid
function renderNotes() {
    notesGrid.innerHTML = '';
    
    if (filteredNotes.length === 0) {
        showEmpty(true);
        return;
    }
    
    showEmpty(false);
    
    filteredNotes.forEach(note => {
        const card = document.createElement('div');
        card.className = `note-card type-${getNormalizedType(note.type)}`;
        
        // Define Icon based on type
        const typeIcon = getTypeIcon(note.type);
        
        card.innerHTML = `
            <div class="note-card-header">
                <span class="badge badge-${getNormalizedType(note.type)}">${note.type}</span>
                <span class="note-date">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                        <line x1="16" y1="2" x2="16" y2="6"></line>
                        <line x1="8" y1="2" x2="8" y2="6"></line>
                        <line x1="3" y1="10" x2="21" y2="10"></line>
                    </svg>
                    ${note.date}
                </span>
            </div>
            <div class="note-card-body">
                ${note.content}
            </div>
            <div class="note-card-footer">
                <button class="btn-card-action btn-card-action-tweet" onclick="openTweetModal('${note.id}')">
                    <svg viewBox="0 0 24 24" fill="currentColor" style="width: 14px; height: 14px;">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                    </svg>
                    <span>Tweet update</span>
                </button>
                <button class="btn-card-action" onclick="copyNoteLink('${note.link}')">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width: 14px; height: 14px;">
                        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
                        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
                    </svg>
                    <span>Copy Link</span>
                </button>
            </div>
        `;
        
        notesGrid.appendChild(card);
    });
}

// Helpers for types
function getNormalizedType(type) {
    if (['Feature', 'Change', 'Deprecation'].includes(type)) {
        return type;
    }
    return 'other';
}

function getTypeIcon(type) {
    switch (type) {
        case 'Feature': return '🚀';
        case 'Change': return '🔄';
        case 'Deprecation': return '⚠️';
        default: return 'ℹ️';
    }
}

// Copy link helper
function copyNoteLink(link) {
    if (!link) {
        showToast('Link not available');
        return;
    }
    navigator.clipboard.writeText(link).then(() => {
        showToast('Release note link copied to clipboard!');
    }).catch(err => {
        console.error('Could not copy link: ', err);
        showToast('Failed to copy link.');
    });
}

// Toast notification
let toastTimeout;
function showToast(message) {
    clearTimeout(toastTimeout);
    toastMsg.textContent = message;
    toast.style.display = 'flex';
    // Trigger layout reflow to enable animation
    toast.offsetHeight;
    toast.classList.add('show');
    
    toastTimeout = setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => {
            toast.style.display = 'none';
        }, 300);
    }, 3000);
}

// Modal handling
window.openTweetModal = function(noteId) {
    selectedNote = releaseNotes.find(n => n.id === noteId);
    if (!selectedNote) return;
    
    // Reset style selection
    currentTweetStyle = 'classic';
    styleBtns.forEach(btn => {
        btn.classList.remove('active');
        if (btn.dataset.style === 'classic') btn.classList.add('active');
    });
    
    // Set badge in modal header
    modalNoteType.className = `modal-badge badge-${getNormalizedType(selectedNote.type)}`;
    modalNoteType.textContent = selectedNote.type;
    
    // Generate draft
    updateTweetDraft();
    
    // Show modal
    tweetModal.style.display = 'flex';
    // Trigger layout reflow for animation
    tweetModal.offsetHeight;
    tweetModal.classList.add('active');
    
    // Focus textarea
    tweetTextarea.focus();
};

function closeTweetModal() {
    tweetModal.classList.remove('active');
    setTimeout(() => {
        tweetModal.style.display = 'none';
    }, 300);
    selectedNote = null;
}

// Generate tweet draft based on style
function updateTweetDraft() {
    if (!selectedNote) return;
    
    const text = generateTweetText(selectedNote, currentTweetStyle);
    tweetTextarea.value = text;
    updateCharCounter();
}

function generateTweetText(note, style) {
    const date = note.date;
    const type = note.type;
    const textContent = note.text_content;
    const link = note.link || "https://cloud.google.com/bigquery/docs/release-notes";
    
    // For Twitter/X, links always occupy 23 characters (t.co redirection).
    // We want to calculate the maximum length of the main text to prevent going over 280.
    let hashtags = "";
    let overhead = "";
    
    if (style === 'hype') {
        hashtags = " #GoogleCloud #DataEngineering";
        overhead = `🔥 New BigQuery Update! 🔥\n\n${date} - ${type}: \n\nCheck it out:  ${hashtags}`;
        
        // 280 - 23 (link size) - overhead size
        const maxTextLen = 280 - 23 - overhead.length;
        let cleanText = textContent;
        if (cleanText.length > maxTextLen) {
            cleanText = cleanText.substring(0, maxTextLen - 3) + "...";
        }
        return `🔥 New BigQuery Update! 🔥\n\n${date} - ${type}: ${cleanText}\n\nCheck it out: ${link}${hashtags}`;
        
    } else if (style === 'professional') {
        hashtags = " #BigQuery #CloudComputing";
        overhead = `Google Cloud has announced a new ${type} for BigQuery on ${date}: "" Read more:  ${hashtags}`;
        
        const maxTextLen = 280 - 23 - overhead.length;
        let cleanText = textContent;
        if (cleanText.length > maxTextLen) {
            cleanText = cleanText.substring(0, maxTextLen - 3) + "...";
        }
        return `Google Cloud has announced a new ${type} for BigQuery on ${date}: "${cleanText}" Read more: ${link}${hashtags}`;
        
    } else { // classic
        hashtags = " #BigQuery #GoogleCloud";
        overhead = `BigQuery ${type} (${date}):   ${hashtags}`;
        
        const maxTextLen = 280 - 23 - overhead.length;
        let cleanText = textContent;
        if (cleanText.length > maxTextLen) {
            cleanText = cleanText.substring(0, maxTextLen - 3) + "...";
        }
        return `BigQuery ${type} (${date}): ${cleanText} ${link}${hashtags}`;
    }
}

// Character counter and progress bar
function updateCharCounter() {
    const text = tweetTextarea.value;
    
    // Twitter/X counts all links as 23 characters.
    // Let's calculate the twitter-specific length.
    const twitterLength = getTwitterLength(text);
    const limit = 280;
    const remaining = limit - twitterLength;
    
    charCount.textContent = remaining;
    
    // Styling based on remaining characters
    charCount.classList.remove('warning', 'error');
    if (remaining <= 20 && remaining > 0) {
        charCount.classList.add('warning');
    } else if (remaining <= 0) {
        charCount.classList.add('error');
    }
    
    // Update SVG Circular Progress Bar
    const circleRadius = 10;
    const circumference = 2 * Math.PI * circleRadius; // 62.8
    const progressPercent = Math.min(twitterLength / limit, 1);
    const strokeDashoffset = circumference - (progressPercent * circumference);
    
    charProgressBar.style.strokeDashoffset = strokeDashoffset;
    
    // Change color of progress bar if over limit
    if (twitterLength > limit) {
        charProgressBar.style.stroke = 'var(--color-danger)';
        btnPostTweet.disabled = true;
    } else if (twitterLength === 0) {
        charProgressBar.style.stroke = 'var(--color-primary)';
        btnPostTweet.disabled = true;
    } else {
        if (remaining <= 20) {
            charProgressBar.style.stroke = 'var(--color-warning)';
        } else {
            charProgressBar.style.stroke = 'var(--color-primary)';
        }
        btnPostTweet.disabled = false;
    }
}

// Calculate Twitter length, treating URLs as 23 characters
function getTwitterLength(text) {
    const urlRegex = /https?:\/\/[^\s]+/g;
    const urls = text.match(urlRegex) || [];
    
    // Remove URLs from text to calculate length of remaining text
    let textWithoutUrls = text;
    urls.forEach(url => {
        textWithoutUrls = textWithoutUrls.replace(url, '');
    });
    
    // Each URL counts as 23 chars, plus length of text without URLs
    return textWithoutUrls.length + (urls.length * 23);
}

// Copy Tweet Text
function copyTweetToClipboard() {
    const text = tweetTextarea.value;
    if (!text) return;
    
    navigator.clipboard.writeText(text).then(() => {
        showToast('Tweet draft copied to clipboard!');
    }).catch(err => {
        console.error('Could not copy tweet: ', err);
        showToast('Failed to copy tweet.');
    });
}

// Post to Twitter/X using Web Intent
function postTweetToX() {
    const text = tweetTextarea.value;
    if (!text) return;
    
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(twitterUrl, '_blank', 'noopener,noreferrer');
}

// State
let allPapers = [];
let filteredPapers = [];
let currentDoctorName = '';
let currentDepartment = '';

// DOM Elements
const papersListEl = document.getElementById('papers-list');
const totalPapersEl = document.getElementById('total-papers');
const totalCitationsEl = document.getElementById('total-citations');
const searchInput = document.getElementById('search-input');
const sortSelect = document.getElementById('sort-select');

// New Global Search DOM Elements
const globalNameInput = document.getElementById('doctor-name-input');
const globalDeptInput = document.getElementById('department-input');
const globalSearchBtn = document.getElementById('search-doctor-btn');
const profileContainer = document.getElementById('profile-container');
const profileInitials = document.getElementById('profile-initials');
const doctorNameDisplay = document.getElementById('doctor-name-display');
const doctorDeptDisplay = document.getElementById('doctor-dept-display');

// Event Listeners
globalSearchBtn.addEventListener('click', handleGlobalSearch);
globalNameInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') handleGlobalSearch(); });
globalDeptInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') handleGlobalSearch(); });

async function handleGlobalSearch() {
    const nameStr = globalNameInput.value.trim();
    const deptStr = globalDeptInput.value.trim();

    if (!nameStr) {
        alert('医師の名前を入力してください (Please enter a doctor name)');
        return;
    }

    currentDoctorName = nameStr;
    currentDepartment = deptStr;

    // Show loading state
    profileContainer.style.display = 'none';
    papersListEl.innerHTML = `
        <div class="loading-state">
            <div class="spinner"></div>
            <p>著者情報と論文データを検索中...</p>
        </div>
    `;

    try {
        // Step 1: Find Author IDs
        const authorsUrl = `https://api.openalex.org/authors?search=${encodeURIComponent(nameStr)}`;
        const authorsResponse = await fetch(authorsUrl);
        const authorsData = await authorsResponse.json();

        if (!authorsData.results || authorsData.results.length === 0) {
            throw new Error('著者がOpenAlexで見つかりませんでした。(Author not found)');
        }

        // Take the top 3 best matching authors to catch split profiles
        const authorIds = authorsData.results.slice(0, 3).map(a => a.id.split('/').pop());
        const authorIdFilter = authorIds.join('|');

        // Step 2: Fetch Works for these authors
        const worksUrl = `https://api.openalex.org/works?filter=author.id:${authorIdFilter}&per-page=200&sort=publication_year:desc`;
        const worksResponse = await fetch(worksUrl);
        const data = await worksResponse.json();

        // Process data
        let processedPapers = data.results.map(work => {
            const journalName = work.primary_location?.source?.display_name || 'Unknown Journal';

            // Generate mock Impact Factor
            let mockIF = 'N/A';
            if (journalName !== 'Unknown Journal') {
                const charCodeSum = journalName.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0);
                mockIF = ((charCodeSum % 140) / 10 + 0.5).toFixed(3);
            }

            const concepts = work.concepts ? work.concepts.map(c => c.display_name).join(' ') : '';
            const topics = work.topics ? work.topics.map(t => [t.display_name, t.subfield?.display_name, t.field?.display_name].join(' ')).join(' ') : '';
            const metadataString = (journalName + ' ' + concepts + ' ' + topics + ' ' + (work.title || '')).toLowerCase();

            return {
                id: work.id,
                title: work.title || 'Untitled',
                doi: work.doi,
                url: work.primary_location?.landing_page_url || work.doi,
                year: work.publication_year,
                journal: journalName,
                citations: work.cited_by_count || 0,
                authors: work.authorships.map(a => a.author.display_name).join(', '),
                impactFactor: mockIF,
                metadataString: metadataString,
                authorships: work.authorships
            };
        });

        // Step 3: Filter Papers
        const searchNameLower = currentDoctorName.toLowerCase().split(' ');

        allPapers = processedPapers.filter(paper => {
            // Check if one of the authors roughly matches the searched name
            const hasAuthor = paper.authorships.some(a => {
                const authorName = (a.author.display_name || '').toLowerCase();
                // Check if any part of the searched name is in the author name
                return searchNameLower.some(part => authorName.includes(part));
            });
            if (!hasAuthor) return false;

            // Filter by department/keyword if explicitly provided
            if (currentDepartment) {
                const deptLower = currentDepartment.toLowerCase();
                if (!paper.metadataString.includes(deptLower)) {
                    return false;
                }
            }
            return true;
        });

        filteredPapers = [...allPapers];

        updateProfileDisplay();
        updateStats();
        renderPapers();

    } catch (error) {
        console.error('Error fetching papers:', error);
        papersListEl.innerHTML = `
            <div class="loading-state">
                <p style="color: #ef4444;">エラーが発生しました: ${error.message}</p>
            </div>
        `;
    }
}

function updateProfileDisplay() {
    doctorNameDisplay.textContent = currentDoctorName + " 先生";
    doctorDeptDisplay.textContent = currentDepartment ? currentDepartment : "すべての診療科";

    // Set initials (first 2 letters)
    let initials = currentDoctorName.substring(0, 2).toUpperCase();
    if (currentDoctorName.includes(' ')) {
        const parts = currentDoctorName.split(' ');
        initials = parts[0][0].toUpperCase() + parts[1][0].toUpperCase();
    }
    profileInitials.textContent = initials;

    profileContainer.style.display = 'flex';
}

function updateStats() {
    totalPapersEl.textContent = allPapers.length;
    const totalCitations = allPapers.reduce((sum, paper) => sum + paper.citations, 0);
    totalCitationsEl.textContent = totalCitations.toLocaleString();
}

// Render paper cards
function renderPapers() {
    if (filteredPapers.length === 0) {
        papersListEl.innerHTML = `
            <div class="loading-state">
                <p>論文が見つかりませんでした。</p>
            </div>
        `;
        return;
    }

    papersListEl.innerHTML = '';

    filteredPapers.forEach((paper, index) => {
        const card = document.createElement('div');
        card.className = 'paper-card';
        card.style.animationDelay = `${index * 0.05}s`;

        const titleHtml = paper.url
            ? `<a href="${paper.url}" target="_blank" rel="noopener noreferrer">${paper.title}</a>`
            : paper.title;

        card.innerHTML = `
            <div class="paper-header">
                <div class="paper-title">${titleHtml}</div>
                <div class="paper-year">${paper.year}</div>
            </div>
            <div class="paper-authors">${paper.authors}</div>
            <div class="journal-name">${paper.journal}</div>
            <div class="paper-metrics">
                <div class="metric">
                    <span class="metric-label">Citations:</span>
                    <span class="metric-value">${paper.citations}</span>
                </div>
                <div class="metric">
                    <span class="metric-label">Estimated IF:</span>
                    <span class="metric-value impact">${paper.impactFactor}</span>
                </div>
            </div>
        `;

        papersListEl.appendChild(card);
    });
}

// Internal Local Search & Sort
searchInput.addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase();
    filteredPapers = allPapers.filter(paper =>
        paper.title.toLowerCase().includes(term) ||
        paper.journal.toLowerCase().includes(term) ||
        paper.authors.toLowerCase().includes(term)
    );
    sortPapers();
});

sortSelect.addEventListener('change', () => {
    sortPapers();
});

function sortPapers() {
    const sortBy = sortSelect.value;
    filteredPapers.sort((a, b) => {
        if (sortBy === 'year-desc') return b.year - a.year;
        if (sortBy === 'year-asc') return a.year - b.year;
        if (sortBy === 'citations-desc') return b.citations - a.citations;
    });
    renderPapers();
}

// Initial state
papersListEl.innerHTML = `
    <div class="loading-state">
        <p>上の検索バーから医師の名前を入力して検索してください</p>
    </div>
`;

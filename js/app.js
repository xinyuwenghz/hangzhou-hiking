// 应用状态
const state = {
    currentTab: 'all',
    searchQuery: '',
    filters: {
        region: '',
        difficulty: '',
        distance: '',
        elevation: ''
    },
    sortBy: 'rating',
    favorites: new Set(),
    compare: new Set(),
    checkins: new Set(),
    checkinDistance: 0,
    isLoggedIn: false,
    recommendSelections: {
        regions: new Set(),
        levels: new Set(),
        distances: new Set(),
        preferences: new Set(),
        audiences: new Set()
    }
};

// 初始化
function init() {
    loadState();
    renderRegions();
    renderRecommendPanel();
    updateStats();
    updateNavCounts();
    applyFilters();

    // 搜索框实时搜索
    const searchInput = document.getElementById('searchInput');
    searchInput.addEventListener('input', debounce(handleSearch, 300));
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleSearch();
    });

    // 排序
    document.getElementById('sortBy').value = state.sortBy;
}

// 防抖
function debounce(fn, delay) {
    let timer = null;
    return function(...args) {
        clearTimeout(timer);
        timer = setTimeout(() => fn.apply(this, args), delay);
    };
}

// LocalStorage
function loadState() {
    try {
        const stored = localStorage.getItem('hangzhouHikingState');
        if (stored) {
            const parsed = JSON.parse(stored);
            state.favorites = new Set(parsed.favorites || []);
            state.compare = new Set(parsed.compare || []);
            state.checkins = new Set(parsed.checkins || []);
            state.checkinDistance = parsed.checkinDistance || 0;
            state.isLoggedIn = parsed.isLoggedIn || false;
        }
    } catch (e) {
        console.error('加载状态失败', e);
    }
}

function saveState() {
    try {
        localStorage.setItem('hangzhouHikingState', JSON.stringify({
            favorites: Array.from(state.favorites),
            compare: Array.from(state.compare),
            checkins: Array.from(state.checkins),
            checkinDistance: state.checkinDistance,
            isLoggedIn: state.isLoggedIn
        }));
    } catch (e) {
        console.error('保存状态失败', e);
    }
}

// 统计
function updateStats() {
    const totalRoutes = hikingRoutes.length;
    const totalElevation = hikingRoutes.reduce((sum, r) => sum + r.elevation, 0);
    const uniqueRegions = new Set(hikingRoutes.map(r => r.location)).size;
    const levels = 5;

    animateNumber('statRoutes', totalRoutes);
    animateNumber('statElevation', totalElevation);
    animateNumber('statRegions', uniqueRegions);
    animateNumber('statLevels', levels);
}

function animateNumber(id, target) {
    const el = document.getElementById(id);
    if (!el) return;

    // 先显示最终数值，避免页面在后台或动画未执行时显示为 0
    el.textContent = target.toLocaleString();

    const duration = 1000;
    const startTime = performance.now();

    function update(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const ease = 1 - Math.pow(1 - progress, 3);
        const current = Math.floor(target * ease);
        el.textContent = current.toLocaleString();
        if (progress < 1) {
            requestAnimationFrame(update);
        }
    }

    // 页面可见时才执行动画
    if (!document.hidden) {
        requestAnimationFrame(update);
    }
}

// 区域下拉
function renderRegions() {
    const select = document.getElementById('filterRegion');
    const optionSet = new Set(regions);
    hikingRoutes.forEach(r => optionSet.add(r.location));
    const sortedRegions = Array.from(optionSet).sort();

    select.innerHTML = '<option value="">全部区域</option>' +
        sortedRegions.map(r => `<option value="${r}">${r}</option>`).join('');
}

// 智能推荐面板
function renderRecommendPanel() {
    const createChips = (items, key) => items.map(item => {
        const selected = state.recommendSelections[key].has(item) ? 'selected' : '';
        return `<button class="rec-chip ${selected}" onclick="toggleRecChip('${key}', '${item}')">${item}</button>`;
    }).join('');

    document.getElementById('recRegions').innerHTML = createChips(recommendOptions.regions, 'regions');
    document.getElementById('recLevels').innerHTML = createChips(recommendOptions.levels, 'levels');
    document.getElementById('recDistances').innerHTML = createChips(recommendOptions.distances, 'distances');
    document.getElementById('recPreferences').innerHTML = createChips(recommendOptions.preferences, 'preferences');
    document.getElementById('recAudiences').innerHTML = createChips(recommendOptions.audiences, 'audiences');
}

function toggleRecChip(key, value) {
    const set = state.recommendSelections[key];
    if (set.has(value)) {
        set.delete(value);
    } else {
        set.add(value);
    }
    renderRecommendPanel();
}

function generateRecommendations() {
    switchTab('recommend');
    applyFilters();
}

// 搜索
function handleSearch() {
    state.searchQuery = document.getElementById('searchInput').value.trim().toLowerCase();
    applyFilters();
}

// 筛选
function setDifficulty(value) {
    state.filters.difficulty = value;
    updateFilterButtons('filterDifficulty', value);
    applyFilters();
}

function setDistance(value) {
    state.filters.distance = value;
    updateFilterButtons('filterDistance', value);
    applyFilters();
}

function setElevation(value) {
    state.filters.elevation = value;
    updateFilterButtons('filterElevation', value);
    applyFilters();
}

function updateFilterButtons(groupId, value) {
    document.querySelectorAll(`#${groupId} .filter-btn`).forEach(btn => {
        btn.classList.toggle('active', btn.dataset.value === value);
    });
}

function clearAllFilters() {
    state.searchQuery = '';
    state.filters = { region: '', difficulty: '', distance: '', elevation: '' };
    state.sortBy = 'rating';

    document.getElementById('searchInput').value = '';
    document.getElementById('filterRegion').value = '';
    document.getElementById('sortBy').value = 'rating';

    ['filterDifficulty', 'filterDistance', 'filterElevation'].forEach(id => {
        updateFilterButtons(id, '');
    });

    if (state.currentTab !== 'all') {
        switchTab('all');
    } else {
        applyFilters();
    }
}

// 应用筛选和排序
function applyFilters() {
    let routes = getFilteredRoutes();

    // 标签页过滤
    if (state.currentTab === 'favorites') {
        routes = routes.filter(r => state.favorites.has(r.id));
    } else if (state.currentTab === 'checked') {
        routes = routes.filter(r => state.checkins.has(r.id));
    } else if (state.currentTab === 'seasonal') {
        routes = getSeasonalRoutes(routes);
    } else if (state.currentTab === 'recommend') {
        routes = getRecommendRoutes(routes);
    }

    // 排序
    state.sortBy = document.getElementById('sortBy').value;
    routes = sortRoutes(routes, state.sortBy);

    renderRoutes(routes);
    updateResultsHeader(routes.length);
    renderCheckinStats();
}

function getFilteredRoutes() {
    const query = state.searchQuery;
    const { region, difficulty, distance, elevation } = state.filters;

    return hikingRoutes.filter(route => {
        if (query && !route.name.toLowerCase().includes(query) &&
            !route.location.includes(query) &&
            !route.district.includes(query)) {
            return false;
        }
        if (region && route.location !== region) return false;
        if (difficulty && route.difficulty !== parseInt(difficulty)) return false;

        if (distance) {
            if (distance === 'short' && route.distance > 5) return false;
            if (distance === 'medium' && (route.distance <= 5 || route.distance > 10)) return false;
            if (distance === 'long' && route.distance <= 10) return false;
        }

        if (elevation) {
            if (elevation === 'low' && route.elevation > 300) return false;
            if (elevation === 'medium' && (route.elevation <= 300 || route.elevation > 600)) return false;
            if (elevation === 'high' && route.elevation <= 600) return false;
        }

        return true;
    });
}

function getSeasonalRoutes(routes) {
    const month = new Date().getMonth() + 1;
    let season = '';
    if (month >= 3 && month <= 5) season = '春季';
    else if (month >= 6 && month <= 8) season = '夏季';
    else if (month >= 9 && month <= 11) season = '秋季';
    else season = '冬季';

    return routes.filter(r => r.seasonTags.includes(season) || r.bestSeason.includes(season));
}

function getRecommendRoutes(routes) {
    const { regions, levels, distances, preferences, audiences } = state.recommendSelections;

    if (regions.size === 0 && levels.size === 0 && distances.size === 0 &&
        preferences.size === 0 && audiences.size === 0) {
        return routes.sort((a, b) => b.rating - a.rating).slice(0, 6);
    }

    return routes.filter(route => {
        if (regions.size > 0 && !regions.has(route.location)) return false;

        if (levels.size > 0) {
            const levelMap = {
                '新手入门': [1, 2],
                '有一定基础': [2, 3],
                '户外老手': [4, 5]
            };
            const allowed = new Set();
            levels.forEach(l => levelMap[l]?.forEach(v => allowed.add(v)));
            if (allowed.size > 0 && !allowed.has(route.difficulty)) return false;
        }

        if (distances.size > 0) {
            let match = false;
            if (distances.has('5km以内') && route.distance <= 5) match = true;
            if (distances.has('5-10km') && route.distance > 5 && route.distance <= 10) match = true;
            if (distances.has('10km以上') && route.distance > 10) match = true;
            if (!match) return false;
        }

        if (preferences.size > 0) {
            const text = (route.description + ' ' + route.scenery.join(' ') + ' ' + route.audience.join(' ')).toLowerCase();
            let match = false;
            if (preferences.has('风景优先') && (text.includes('风景') || text.includes('观') || text.includes('湖') || text.includes('海') || text.includes('云'))) match = true;
            if (preferences.has('挑战自我') && route.difficulty >= 4) match = true;
            if (preferences.has('亲子休闲') && (route.difficulty <= 2 || text.includes('亲子'))) match = true;
            if (preferences.has('人文古迹') && (text.includes('寺') || text.includes('古') || text.includes('遗址') || text.includes('村'))) match = true;
            if (!match) return false;
        }

        if (audiences.size > 0) {
            const text = route.audience.join(' ');
            let match = false;
            if (audiences.has('亲子家庭') && text.includes('亲子')) match = true;
            if (audiences.has('情侣出游') && (text.includes('情侣') || text.includes('摄影'))) match = true;
            if (audiences.has('独自训练') && (route.difficulty >= 3 || text.includes('独自'))) match = true;
            if (audiences.has('团队出行') && (text.includes('团队') || route.difficulty >= 3)) match = true;
            if (!match) return false;
        }

        return true;
    });
}

function sortRoutes(routes, sortBy) {
    const sorted = [...routes];
    switch (sortBy) {
        case 'rating':
            sorted.sort((a, b) => b.rating - a.rating);
            break;
        case 'distance-asc':
            sorted.sort((a, b) => a.distance - b.distance);
            break;
        case 'distance-desc':
            sorted.sort((a, b) => b.distance - a.distance);
            break;
        case 'difficulty-asc':
            sorted.sort((a, b) => a.difficulty - b.difficulty);
            break;
        case 'difficulty-desc':
            sorted.sort((a, b) => b.difficulty - a.difficulty);
            break;
        case 'elevation-desc':
            sorted.sort((a, b) => b.elevation - a.elevation);
            break;
    }
    return sorted;
}

function updateResultsHeader(count) {
    document.getElementById('resultCount').textContent = count;

    const activeFilters = [];
    if (state.searchQuery) activeFilters.push(`搜索：${state.searchQuery}`);
    if (state.filters.region) activeFilters.push(state.filters.region);
    if (state.filters.difficulty) activeFilters.push(difficultyLabels[state.filters.difficulty]);
    if (state.filters.distance) {
        const map = { short: '5km内', medium: '5-10km', long: '10km+' };
        activeFilters.push(map[state.filters.distance]);
    }
    if (state.filters.elevation) {
        const map = { low: '300m内', medium: '300-600m', high: '600m+' };
        activeFilters.push(map[state.filters.elevation]);
    }

    const container = document.getElementById('activeFilters');
    if (activeFilters.length > 0) {
        container.innerHTML = activeFilters.map(f => `<span class="filter-tag">${f}</span>`).join('');
        document.getElementById('clearFilters').style.display = 'inline-block';
    } else {
        container.innerHTML = '';
        document.getElementById('clearFilters').style.display = 'none';
    }
}

// 渲染路线网格
function renderRoutes(routes) {
    const grid = document.getElementById('routesGrid');
    const empty = document.getElementById('emptyState');

    if (routes.length === 0) {
        grid.innerHTML = '';
        empty.style.display = 'block';
        return;
    }

    empty.style.display = 'none';
    grid.innerHTML = routes.map(route => createRouteCard(route)).join('');
}

function createRouteCard(route) {
    const isFav = state.favorites.has(route.id);
    const isCompare = state.compare.has(route.id);
    const isChecked = state.checkins.has(route.id);

    return `
        <article class="route-card" onclick="openDetail(${route.id})">
            <div class="route-card-header" style="background: ${route.gradient}">
                <span class="route-difficulty">${route.diffLabel}</span>
                <div class="route-emoji">${route.emoji}</div>
                <div>
                    <h3 class="route-title">${route.name}</h3>
                    <div class="route-location">📍 ${route.location} · ${route.district}</div>
                </div>
            </div>
            <div class="route-card-body">
                <p class="route-desc">${route.description}</p>
                <div class="route-metrics">
                    <div class="metric">
                        <div class="metric-value">${route.distance}</div>
                        <div class="metric-label">距离(km)</div>
                    </div>
                    <div class="metric">
                        <div class="metric-value">${route.elevation}</div>
                        <div class="metric-label">爬升(m)</div>
                    </div>
                    <div class="metric">
                        <div class="metric-value">${route.estimatedTime}</div>
                        <div class="metric-label">用时</div>
                    </div>
                </div>
                <div class="route-tags">
                    ${route.audience.slice(0, 3).map(a => `<span class="tag">${a}</span>`).join('')}
                </div>
                <div class="route-footer">
                    <div class="route-rating">
                        <span class="stars">${starRatingHTML(route.rating)}</span>
                        <span class="rating-score">${route.rating}</span>
                        
                    </div>
                    <div class="route-actions" onclick="event.stopPropagation()">
                        <button class="icon-btn ${isFav ? 'active' : ''}" onclick="toggleFavorite(${route.id})" title="收藏">
                            ${isFav ? '❤️' : '🤍'}
                        </button>
                        <button class="icon-btn ${isCompare ? 'compare-active' : ''}" onclick="toggleCompare(${route.id})" title="加入对比">
                            PK
                        </button>
                    </div>
                </div>
            </div>
        </article>
    `;
}

function starRatingHTML(rating) {
    const full = Math.floor(rating);
    const half = rating % 1 >= 0.5 ? 1 : 0;
    const empty = 5 - full - half;
    return '★'.repeat(full) + (half ? '½' : '') + '☆'.repeat(empty);
}

// 收藏
function toggleFavorite(id) {
    if (state.favorites.has(id)) {
        state.favorites.delete(id);
    } else {
        state.favorites.add(id);
    }
    saveState();
    updateNavCounts();
    applyFilters();
}

// 对比
function toggleCompare(id) {
    if (state.compare.has(id)) {
        state.compare.delete(id);
    } else {
        if (state.compare.size >= 3) {
            alert('最多可同时对比 3 条路线');
            return;
        }
        state.compare.add(id);
    }
    saveState();
    updateNavCounts();
    applyFilters();
}

// 打卡
function toggleCheckin(id) {
    const route = hikingRoutes.find(r => r.id === id);
    if (!route) return;

    if (state.checkins.has(id)) {
        state.checkins.delete(id);
        state.checkinDistance -= route.distance;
    } else {
        state.checkins.add(id);
        state.checkinDistance += route.distance;
    }
    saveState();
    updateNavCounts();
    applyFilters();
    openDetail(id);
}

// 导航栏计数
function updateNavCounts() {
    document.getElementById('favCount').textContent = state.favorites.size;
    document.getElementById('compareCount').textContent = state.compare.size;
}

// 打卡统计
function renderCheckinStats() {
    if (state.currentTab !== 'checked') return;

    const grid = document.getElementById('routesGrid');
    const statsHTML = `
        <div class="checkin-stats" style="grid-column: 1 / -1;">
            <h3>我的爬山打卡</h3>
            <div class="checkin-numbers">
                <div>
                    <div class="checkin-number">${state.checkins.size}</div>
                    <div class="checkin-label">已打卡路线</div>
                </div>
                <div>
                    <div class="checkin-number">${Math.round(state.checkinDistance)}</div>
                    <div class="checkin-label">累计徒步(km)</div>
                </div>
            </div>
        </div>
    `;

    if (!grid.innerHTML.startsWith('<div class="checkin-stats"')) {
        grid.insertAdjacentHTML('afterbegin', statsHTML);
    }
}

// 登录
function toggleLogin() {
    state.isLoggedIn = !state.isLoggedIn;
    document.getElementById('loginLabel').textContent = state.isLoggedIn ? '退出' : '登录';
    saveState();
}

// 详情弹窗
function openDetail(id) {
    const route = hikingRoutes.find(r => r.id === id);
    if (!route) return;

    const modal = document.getElementById('detailModal');
    const body = document.getElementById('modalBody');
    body.innerHTML = renderDetail(route);
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
}

function closeDetailModal() {
    document.getElementById('detailModal').classList.remove('active');
    document.body.style.overflow = '';
}

function closeModal(event) {
    if (event.target.classList.contains('modal-overlay')) {
        if (event.target.id === 'detailModal') closeDetailModal();
        if (event.target.id === 'compareModal') closeCompareModal();
    }
}

function renderDetail(route) {
    const isFav = state.favorites.has(route.id);
    const isChecked = state.checkins.has(route.id);
    const amapUrl = getAmapUrl(route);

    return `
        <div class="detail-header" style="background: ${route.gradient}">
            <div class="detail-emoji">${route.emoji}</div>
            <h2 class="detail-title">${route.name}</h2>
            <div class="detail-meta">
                <span>📍 ${route.location} · ${route.district}</span>
                <span>⭐ ${route.rating}</span>
                <span>📊 难度：${route.diffLabel}</span>
            </div>
        </div>
        <div class="detail-content">
            <div class="detail-stats">
                <div class="detail-stat">
                    <div class="detail-stat-value">${route.distance}km</div>
                    <div class="detail-stat-label">路线距离</div>
                </div>
                <div class="detail-stat">
                    <div class="detail-stat-value">${route.elevation}m</div>
                    <div class="detail-stat-label">累计爬升</div>
                </div>
                <div class="detail-stat">
                    <div class="detail-stat-value">${route.maxAltitude}m</div>
                    <div class="detail-stat-label">最高海拔</div>
                </div>
                <div class="detail-stat">
                    <div class="detail-stat-value">${route.estimatedTime}</div>
                    <div class="detail-stat-label">预计用时</div>
                </div>
            </div>

            <div class="detail-section">
                <h4>📝 路线介绍</h4>
                <p>${route.description}</p>
            </div>

            <div class="detail-section">
                <h4>👥 适合人群</h4>
                <div class="detail-list">
                    ${route.audience.map(a => `<span>${a}</span>`).join('')}
                </div>
            </div>

            <div class="detail-section">
                <h4>🌄 沿途风景</h4>
                <div class="detail-list">
                    ${route.scenery.map(s => `<span>${s}</span>`).join('')}
                </div>
            </div>

            <div class="detail-section">
                <h4>🌸 最佳季节</h4>
                <p>${route.bestSeason}</p>
            </div>

            <div class="detail-section">
                <h4>⚠️ 注意事项</h4>
                <p>${route.tips}</p>
            </div>

            <div class="detail-section">
                <h4>🗺️ 途经点</h4>
                <div class="waypoint-list">
                    ${route.waypoints.map((w, i) => `
                        <div class="waypoint-item">
                            <span class="waypoint-dot"></span>
                            <span>${i + 1}. ${w}</span>
                        </div>
                    `).join('')}
                </div>
            </div>

            <div class="detail-actions">
                <button class="btn-checkin ${isChecked ? 'checked' : ''}" onclick="toggleCheckin(${route.id})">
                    ${isChecked ? '✅ 已打卡' : '✓ 打卡'}
                </button>
                <a class="btn-nav" href="${amapUrl}" target="_blank" rel="noopener">🧭 高德导航（仅供参考）</a>
                <button class="btn-fav-detail ${isFav ? 'active' : ''}" onclick="toggleFavorite(${route.id})">
                    ${isFav ? '❤️ 已收藏' : '🤍 收藏'}
                </button>
            </div>


        </div>
    `;
}


// 高德导航链接
function getAmapUrl(route) {
    const start = route.startCoord.join(',');
    const end = route.endCoord.join(',');
    const startName = encodeURIComponent(route.waypoints[0] || '起点');
    const endName = encodeURIComponent(route.waypoints[route.waypoints.length - 1] || route.name);

    return `https://uri.amap.com/navigation?from=${start},${startName}&to=${end},${endName}&mode=walk&policy=1&callnative=1`;
}

// 对比弹窗
function openCompareModal() {
    const modal = document.getElementById('compareModal');
    const body = document.getElementById('compareBody');
    body.innerHTML = renderCompare();
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
}

function closeCompareModal() {
    document.getElementById('compareModal').classList.remove('active');
    document.body.style.overflow = '';
}

function renderCompare() {
    const routes = Array.from(state.compare).map(id => hikingRoutes.find(r => r.id === id)).filter(Boolean);

    if (routes.length === 0) {
        return `
            <div class="detail-content" style="text-align: center; padding: 40px;">
                <div class="empty-icon">PK</div>
                <h3>还没有选择对比路线</h3>
                <p>在路线卡片上点击 PK 按钮加入对比</p>
            </div>
        `;
    }

    const rows = [
        { label: '路线名称', key: 'name', format: v => `<div class="compare-route-name">${v}</div>` },
        { label: '区域', key: 'location' },
        { label: '难度', key: 'diffLabel' },
        { label: '距离', key: 'distance', format: v => `${v} km`, higher: false },
        { label: '爬升', key: 'elevation', format: v => `${v} m`, higher: false },
        { label: '最高海拔', key: 'maxAltitude', format: v => `${v} m`, higher: true },
        { label: '预计用时', key: 'estimatedTime' },
        { label: '评分', key: 'rating', format: v => `${v} ⭐`, higher: true }
    ];

    let html = `
        <div class="detail-content">
            <h2 style="margin-bottom: 20px;">路线对比</h2>
            <div style="overflow-x: auto;">
                <table class="compare-table">
                    <thead>
                        <tr>
                            <th>对比项</th>
                            ${routes.map(r => `<th>${r.emoji} ${r.name}</th>`).join('')}
                        </tr>
                    </thead>
                    <tbody>
    `;

    rows.forEach(row => {
        const values = routes.map(r => r[row.key]);
        let winnerIdx = -1;
        if (row.higher !== undefined && typeof values[0] === 'number') {
            const nums = values.map(v => parseFloat(v));
            const target = row.higher ? Math.max(...nums) : Math.min(...nums);
            winnerIdx = nums.indexOf(target);
        }

        html += `
            <tr>
                <td>${row.label}</td>
                ${values.map((v, i) => {
                    const display = row.format ? row.format(v) : v;
                    const cls = i === winnerIdx ? 'compare-winner' : '';
                    return `<td class="${cls}">${display}</td>`;
                }).join('')}
            </tr>
        `;
    });

    html += `
                    </tbody>
                </table>
            </div>
            <div style="margin-top: 20px; display: flex; gap: 12px; flex-wrap: wrap;">
                ${routes.map(r => `<button class="btn-primary" onclick="toggleCompare(${r.id}); renderCompareBody();">移除 ${r.name}</button>`).join('')}
            </div>
        </div>
    `;

    return html;
}

function renderCompareBody() {
    document.getElementById('compareBody').innerHTML = renderCompare();
}

// 监听对比按钮打开弹窗
function switchTab(tab) {
    if (tab === 'compare') {
        openCompareModal();
        return;
    }

    state.currentTab = tab;

    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tab);
    });

    const recommendPanel = document.getElementById('recommendPanel');
    const filterBar = document.getElementById('filterBar');

    if (tab === 'recommend') {
        recommendPanel.style.display = 'block';
        filterBar.style.display = 'flex';
    } else if (tab === 'favorites' || tab === 'checked') {
        recommendPanel.style.display = 'none';
        filterBar.style.display = 'none';
    } else {
        recommendPanel.style.display = 'none';
        filterBar.style.display = 'flex';
    }

    applyFilters();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// 启动
document.addEventListener('DOMContentLoaded', init);

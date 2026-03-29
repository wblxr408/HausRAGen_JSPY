const CATEGORY_LABELS = {
    door_lock: '门锁安防',
    energy: '能源管理',
    climate: '温湿度控制',
    morning: '晨起 Routine',
    motion: '运动检测',
    night: '夜间模式',
    presence: '存在检测',
    romantic: '浪漫场景',
    temperature: '温度自动调节',
    cleaning: '清洁调度',
    scene: '场景联动',
    device_control: '设备控制',
    alert: '告警通知'
};

const SAMPLE_TAP_CODE = `alias: 夜间走廊感应灯
description: 晚上检测到人体移动时打开走廊灯
trigger:
  - platform: state
    entity_id: binary_sensor.motion_hallway
    to: "on"
condition:
  - condition: time
    after: "22:00:00"
    before: "06:00:00"
action:
  - service: light.turn_on
    data:
      entity_id: light.hallway
      brightness: 120
mode: single`;

const state = {
    currentTab: 'search',
    tapRules: [],
    config: {
        keywordWeight: 0.3,
        semanticWeight: 0.4,
        deviceWeight: 0.3,
        useAPIAnchors: true,
        useKeywordFiltering: true,
        useDeviceContext: true
    }
};

// Inject emoji icons — script loads at end of body so DOM is ready
(function () {
    const iconMap = {
        showStatsBtn: '📊',
        showConfigBtn: '⚙️',
        jumpRulesBtn: '📖',
        fillCompressSampleBtn: '🔬'
    };
    Object.entries(iconMap).forEach(function (entry) {
        var id = entry[0], emoji = entry[1];
        var btn = document.getElementById(id);
        if (btn) {
            var iconEl = btn.querySelector('.action-icon');
            if (iconEl) iconEl.textContent = emoji;
        }
    });
})();

// Auto-discover the server base URL by probing common ports
let _serverBase = null;
async function findServerBase() {
    if (_serverBase !== null) return _serverBase;

    const ports = [3000, 3001, 3002, 3003, 3004];
    const currentOrigin = window.location.origin;

    for (const port of ports) {
        try {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 1500);
            const res = await fetch(`http://localhost:${port}/health`, { signal: controller.signal });
            clearTimeout(timeout);
            if (res.ok) {
                _serverBase = `http://localhost:${port}`;
                console.log(`[HausRAGen] Server discovered at ${_serverBase}`);
                return _serverBase;
            }
        } catch (_) { /* try next port */ }
    }

    // If page is already served from a server, try current origin
    if (currentOrigin.startsWith('http')) {
        try {
            const res = await fetch(`${currentOrigin}/health`);
            if (res.ok) {
                _serverBase = currentOrigin;
                console.log(`[HausRAGen] Using current origin as server: ${_serverBase}`);
                return _serverBase;
            }
        } catch (_) { /* fall through */ }
    }

    _serverBase = 'http://localhost:3003';
    return _serverBase;
}

document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    updateWeightDisplay();
    initializePage();
});

async function initializePage() {
    await Promise.allSettled([
        refreshSystemStatus(),
        loadTAPRules()
    ]);

    window.setInterval(refreshSystemStatus, 30000);
}

function bindEvents() {
    document.querySelectorAll('[data-tab]').forEach((button) => {
        button.addEventListener('click', () => setActiveTab(button.dataset.tab));
    });

    document.querySelectorAll('[data-example-target]').forEach((button) => {
        button.addEventListener('click', () => applyExample(button.dataset.exampleTarget, button.dataset.exampleValue));
    });

    document.querySelectorAll('[data-close-modal]').forEach((button) => {
        button.addEventListener('click', () => closeModal(button.dataset.closeModal));
    });

    document.querySelectorAll('.modal').forEach((modal) => {
        modal.addEventListener('click', (event) => {
            if (event.target === modal) {
                closeModal(modal.id);
            }
        });
    });

    document.getElementById('refreshStatusBtn').addEventListener('click', refreshSystemStatus);
    document.getElementById('showStatsBtn').addEventListener('click', showEnhancedStats);
    document.getElementById('showConfigBtn').addEventListener('click', () => openModal('configModal'));
    document.getElementById('jumpRulesBtn').addEventListener('click', () => setActiveTab('rules'));
    document.getElementById('fillCompressSampleBtn').addEventListener('click', () => fillCompressSample());

    document.getElementById('runSearchBtn').addEventListener('click', () => {
        setSearchActionActive('search');
        handleSearch();
    });
    document.getElementById('runAnalyzeBtn').addEventListener('click', () => {
        setSearchActionActive('analyze');
        handleAnalyzeQuery();
    });
    document.getElementById('fillSearchSampleBtn').addEventListener('click', () => {
        applyExample('search', '早上7点打开卧室灯和空调');
    });

    document.getElementById('checkCodeBtn').addEventListener('click', handleCheckCode);
    document.getElementById('fillCheckSampleBtn').addEventListener('click', fillCheckSample);
    document.getElementById('clearCodeBtn').addEventListener('click', () => {
        document.getElementById('codeInput').value = '';
        setPlaceholder('checkResults', '检查结果已清空。');
    });

    document.getElementById('generateCodeBtn').addEventListener('click', handleGenerate);
    document.getElementById('fillGenerateSampleBtn').addEventListener('click', () => {
        applyExample('generate', '检测到门打开时，打开玄关灯并发送通知');
    });

    document.getElementById('compressCodeBtn').addEventListener('click', handleCompress);
    document.getElementById('buildPromptBtn').addEventListener('click', handleBuildPrompt);
    document.getElementById('clearCompressBtn').addEventListener('click', () => {
        document.getElementById('compressInput').value = '';
        setPlaceholder('compressResults', '压缩结果已清空。');
        document.getElementById('compressionStats').innerHTML = '';
    });

    document.getElementById('refreshRulesBtn').addEventListener('click', loadTAPRules);
    document.getElementById('ruleCategory').addEventListener('change', renderRules);
    document.getElementById('ruleKeyword').addEventListener('input', renderRules);

    ['keywordWeight', 'semanticWeight', 'deviceWeight'].forEach((id) => {
        document.getElementById(id).addEventListener('input', updateWeightDisplay);
    });

    document.getElementById('saveConfigBtn').addEventListener('click', saveConfig);
}

function setActiveTab(tabName) {
    state.currentTab = tabName;

    document.querySelectorAll('[data-tab]').forEach((button) => {
        button.classList.toggle('active', button.dataset.tab === tabName);
    });

    document.querySelectorAll('[data-tab-panel]').forEach((panel) => {
        panel.classList.toggle('is-active', panel.dataset.tabPanel === tabName);
    });
}

function setSearchActionActive(mode) {
    const searchBtn = document.getElementById('runSearchBtn');
    const analyzeBtn = document.getElementById('runAnalyzeBtn');
    if (!searchBtn || !analyzeBtn) return;
    searchBtn.classList.toggle('active', mode === 'search');
    analyzeBtn.classList.toggle('active', mode === 'analyze');
}

function applyExample(target, value) {
    if (target === 'search') {
        document.getElementById('searchQuery').value = value || '';
        setActiveTab('search');
        return;
    }

    if (target === 'generate') {
        document.getElementById('scenarioInput').value = value || '';
        setActiveTab('generate');
    }
}

async function refreshSystemStatus() {
    try {
        const data = await requestJson('/api/system-status');
        updateStatusUI(data.modules || {});
    } catch (error) {
        updateStatusBanner('系统状态获取失败，请检查服务端是否启动', 'error');
        updateStatusMetric('ragModuleStatus', '离线');
        updateStatusMetric('checkerModuleStatus', '离线');
        updateStatusMetric('generatorModuleStatus', '离线');
        updateStatusMetric('compressorModuleStatus', '离线');
        updateStatusMetric('rulesMetric', '-');
        document.getElementById('heroReadyMetric').textContent = '不可用';
        updateConnectionStatus('disconnected', '● 未连接');
    }
}

function updateStatusUI(modules) {
    const ragModule = modules.enhancedRAG || modules.rag;
    const checkerModule = modules.codeChecker;
    const generatorModule = modules.codeGenerator;
    const compressorModule = modules.compressedAugmenter;

    const readyCount = [ragModule, checkerModule, generatorModule, compressorModule].filter(Boolean).length;
    const bannerState = readyCount >= 3 ? 'ready' : readyCount > 0 ? 'pending' : 'error';
    const bannerText = readyCount >= 3 ? '核心模块已就绪' : readyCount > 0 ? '部分模块已加载' : '模块未就绪';

    updateStatusBanner(bannerText, bannerState);
    updateStatusMetric('ragModuleStatus', ragModule ? '在线' : '离线');
    updateStatusMetric('checkerModuleStatus', checkerModule ? '在线' : '离线');
    updateStatusMetric('generatorModuleStatus', generatorModule ? '在线' : '离线');
    updateStatusMetric('compressorModuleStatus', compressorModule ? '在线' : '离线');

    const rulesCount = generatorModule?.ruleCount || state.tapRules.length || '-';
    updateStatusMetric('rulesMetric', rulesCount);

    document.getElementById('heroReadyMetric').textContent = bannerState === 'ready' ? 'Ready' : bannerState === 'pending' ? 'Partial' : 'Offline';
    document.getElementById('heroRulesMetric').textContent = String(rulesCount);
    document.getElementById('heroCompressorMetric').textContent = compressorModule ? '在线' : '离线';

    if (bannerState === 'ready') {
        updateConnectionStatus('connected', '● Connected');
    } else if (bannerState === 'error') {
        updateConnectionStatus('disconnected', '● Disconnected');
    } else {
        updateConnectionStatus('pending', '● 部分就绪');
    }
}

function updateConnectionStatus(state, text) {
    const el = document.getElementById('connectionStatus');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('status-connected', 'status-disconnected', 'status-pending');
    if (state === 'connected') el.classList.add('status-connected');
    else if (state === 'disconnected') el.classList.add('status-disconnected');
    else el.classList.add('status-pending');
}

function updateStatusBanner(text, status) {
    const banner = document.getElementById('statusBanner');
    const textNode = banner.querySelector('.status-text');
    banner.classList.remove('is-ready', 'is-pending', 'is-error');
    banner.classList.add(status === 'ready' ? 'is-ready' : status === 'error' ? 'is-error' : 'is-pending');
    textNode.textContent = text;
}

function updateStatusMetric(id, value) {
    const node = document.getElementById(id);
    if (node) {
        node.textContent = value;
    }
}

async function handleSearch() {
    const query = document.getElementById('searchQuery').value.trim();
    const topK = Number.parseInt(document.getElementById('searchTopK').value, 10) || 3;
    const minSimilarityValue = Number.parseFloat(document.getElementById('searchMinSimilarity').value);
    const minSimilarity = Number.isFinite(minSimilarityValue) ? minSimilarityValue : 0.3;

    if (!query) {
        showToast('请输入查询内容', 'warning');
        return;
    }

    setPlaceholder('searchResults', '正在执行增强检索...');

    try {
        const response = await requestJson('/api/retrieve-taps', {
            method: 'POST',
            body: JSON.stringify({
                query,
                topK,
                minSimilarity,
                enhanced: true
            })
        });

        const batchResult = Array.isArray(response.results) ? response.results[0] : null;
        renderSearchResults(batchResult || { results: [], metadata: {} });
    } catch (error) {
        setPlaceholder('searchResults', `检索失败：${error.message}`);
        showToast(error.message || '检索失败', 'error');
    }
}

function renderSearchResults(resultSet) {
    const container = document.getElementById('searchResults');
    const results = Array.isArray(resultSet.results) ? resultSet.results : [];
    const metadata = resultSet.metadata || {};

    if (results.length === 0) {
        container.innerHTML = `<div class="placeholder-box">没有找到结果，可以尝试修改查询表述或降低阈值。</div>`;
        return;
    }

    const metaTags = [];
    if (Array.isArray(metadata.queryKeywords) && metadata.queryKeywords.length > 0) {
        metaTags.push(`<span class="tag">关键词：${escapeHtml(metadata.queryKeywords.slice(0, 6).join(' / '))}</span>`);
    }
    if (Array.isArray(metadata.deviceTypes) && metadata.deviceTypes.length > 0) {
        const deviceText = metadata.deviceTypes.map((item) => item.type || item).join(' / ');
        metaTags.push(`<span class="tag">设备：${escapeHtml(deviceText)}</span>`);
    }
    if (typeof metadata.latencyMs === 'number') {
        metaTags.push(`<span class="tag">耗时：${metadata.latencyMs}ms</span>`);
    }

    const html = [
        metaTags.length > 0 ? `<div class="tag-row">${metaTags.join('')}</div>` : '',
        '<div class="search-result-list">',
        ...results.map((item, index) => {
            const score = item.finalScore ?? item.similarity ?? 0;
            const alias = item.metadata?.alias || item.metadata?.title || item.metadata?.name || `结果 ${index + 1}`;
            const description = item.metadata?.description || item.metadata?.scenario || '未提供描述';
            const devices = Array.isArray(item.metadata?.devices) ? item.metadata.devices : [];
            const codePreview = truncateText(item.document || item.metadata?.code || '', 420);

            const breakdown = item.scoreBreakdown
                ? `<div class="tag-row">
                        ${item.scoreBreakdown.semantic !== undefined ? `<span class="tag">语义 ${(item.scoreBreakdown.semantic * 100).toFixed(0)}%</span>` : ''}
                        ${item.scoreBreakdown.api !== undefined ? `<span class="tag">API ${(item.scoreBreakdown.api * 100).toFixed(0)}%</span>` : ''}
                        ${item.scoreBreakdown.device !== undefined ? `<span class="tag">设备 ${(item.scoreBreakdown.device * 100).toFixed(0)}%</span>` : ''}
                        ${item.scoreBreakdown.keyword !== undefined ? `<span class="tag">关键词 ${(item.scoreBreakdown.keyword * 100).toFixed(0)}%</span>` : ''}
                    </div>`
                : '';

            return `<article class="search-result-card">
                <div class="result-topline">
                    <div class="result-badge">#${index + 1}</div>
                    <div class="mini-badge score-chip">综合得分 ${(score * 100).toFixed(1)}%</div>
                </div>
                <h4>${escapeHtml(alias)}</h4>
                <p>${escapeHtml(description)}</p>
                <div class="meta-row">
                    ${item.metadata?.trigger_type ? `<span class="tag">触发器 ${escapeHtml(item.metadata.trigger_type)}</span>` : ''}
                    ${devices.slice(0, 4).map((device) => `<span class="tag">${escapeHtml(device)}</span>`).join('')}
                </div>
                ${breakdown}
                ${codePreview ? `<pre class="code-block">${escapeHtml(codePreview)}</pre>` : ''}
            </article>`;
        }),
        '</div>'
    ].join('');

    container.innerHTML = html;
}

async function handleAnalyzeQuery() {
    const query = document.getElementById('searchQuery').value.trim();

    if (!query) {
        showToast('请输入要分析的查询', 'warning');
        return;
    }

    setPlaceholder('analysisPanel', '正在分析查询...');

    try {
        const data = await requestJson('/api/rag/analyze', {
            method: 'POST',
            body: JSON.stringify({ query })
        });

        renderQueryAnalysis(data.analysis || {});
    } catch (error) {
        setPlaceholder('analysisPanel', `分析失败：${error.message}`);
        showToast(error.message || '查询分析失败', 'error');
    }
}

function renderQueryAnalysis(analysis) {
    const container = document.getElementById('analysisPanel');
    const sections = [];

    if (Array.isArray(analysis.keywords) && analysis.keywords.length > 0) {
        sections.push(renderAnalysisSection('关键词', analysis.keywords.map((item) => String(item))));
    }

    if (Array.isArray(analysis.deviceTypes) && analysis.deviceTypes.length > 0) {
        const devices = analysis.deviceTypes.map((item) =>
            `${item.type || item}${item.confidence ? ` ${(item.confidence * 100).toFixed(0)}%` : ''}`
        );
        sections.push(renderAnalysisSection('设备类型', devices));
    }

    if (Array.isArray(analysis.deviceKeywords) && analysis.deviceKeywords.length > 0) {
        sections.push(renderAnalysisSection('设备关键词', analysis.deviceKeywords));
    }

    if (Array.isArray(analysis.apiKeywords) && analysis.apiKeywords.length > 0) {
        sections.push(renderAnalysisSection('API 提示', analysis.apiKeywords));
    }

    if (!sections.length) {
        container.innerHTML = '<div class="placeholder-box">当前查询没有提取到明显的关键词或设备提示。</div>';
        return;
    }

    container.innerHTML = `<div class="search-result-list">${sections.join('')}</div>`;
}

function renderAnalysisSection(title, items) {
    return `<article class="analysis-card">
        <div class="result-topline">
            <strong>${escapeHtml(title)}</strong>
        </div>
        <div class="tag-row">
            ${items.map((item) => `<span class="tag">${escapeHtml(item)}</span>`).join('')}
        </div>
    </article>`;
}

async function handleCheckCode() {
    const code = document.getElementById('codeInput').value.trim();

    if (!code) {
        showToast('请先输入要检查的代码', 'warning');
        return;
    }

    setPlaceholder('checkResults', '正在执行代码检查...');

    try {
        const data = await requestJson('/api/check-code', {
            method: 'POST',
            body: JSON.stringify({ code, autoFix: true })
        });

        renderCheckResults(data.validation, data.correctedCode, data.report);
    } catch (error) {
        setPlaceholder('checkResults', `检查失败：${error.message}`);
        showToast(error.message || '代码检查失败', 'error');
    }
}

function renderCheckResults(validation, correctedCode, report) {
    const container = document.getElementById('checkResults');

    if (!validation) {
        container.innerHTML = '<div class="placeholder-box">没有返回有效的检查结果。</div>';
        return;
    }

    const errors = Array.isArray(validation.errors) ? validation.errors : [];
    const warnings = Array.isArray(validation.warnings) ? validation.warnings : [];
    const stats = validation.statistics || {};

    const html = `<div class="search-result-list">
        <article class="report-card">
            <div class="result-topline">
                <div class="result-badge">${validation.valid ? '通过' : '未通过'}</div>
                <div class="mini-badge score-chip">耗时 ${validation.latencyMs || 0}ms</div>
            </div>
            <div class="tag-row">
                <span class="tag">错误 ${errors.length}</span>
                <span class="tag">警告 ${warnings.length}</span>
                <span class="tag">自动修复 ${validation.autoFixed ? `已执行 ${validation.fixIterations || 0} 次` : '未执行'}</span>
            </div>
            <div class="tag-row">
                ${stats.schemaErrors !== undefined ? `<span class="tag">Schema ${stats.schemaErrors}</span>` : ''}
                ${stats.deviceErrors !== undefined ? `<span class="tag">设备 ${stats.deviceErrors}</span>` : ''}
                ${stats.parameterErrors !== undefined ? `<span class="tag">参数 ${stats.parameterErrors}</span>` : ''}
            </div>
        </article>
        ${errors.length > 0 ? `<article class="output-card">
            <strong>错误详情</strong>
            <pre class="code-block">${escapeHtml(JSON.stringify(errors, null, 2))}</pre>
        </article>` : ''}
        ${warnings.length > 0 ? `<article class="output-card">
            <strong>警告详情</strong>
            <pre class="code-block">${escapeHtml(JSON.stringify(warnings, null, 2))}</pre>
        </article>` : ''}
        ${correctedCode ? `<article class="output-card">
            <strong>修正后的代码</strong>
            <pre class="code-block">${escapeHtml(correctedCode)}</pre>
        </article>` : ''}
        ${report ? `<article class="output-card">
            <strong>检查报告</strong>
            <pre class="code-block">${escapeHtml(String(report))}</pre>
        </article>` : ''}
    </div>`;

    container.innerHTML = html;
}

async function handleGenerate() {
    const scenario = document.getElementById('scenarioInput').value.trim();

    if (!scenario) {
        showToast('请输入场景描述', 'warning');
        return;
    }

    setPlaceholder('generateResults', '正在根据规则生成代码...');

    try {
        const data = await requestJson('/api/generate-from-rules', {
            method: 'POST',
            body: JSON.stringify({ scenario })
        });

        renderGenerateResults(data.result || null);
    } catch (error) {
        setPlaceholder('generateResults', `生成失败：${error.message}`);
        showToast(error.message || '场景生成失败', 'error');
    }
}

function renderGenerateResults(result) {
    const container = document.getElementById('generateResults');

    if (!result) {
        container.innerHTML = '<div class="placeholder-box">没有拿到生成结果。</div>';
        return;
    }

    if (!result.success) {
        container.innerHTML = `<div class="placeholder-box">${escapeHtml(result.error || '生成失败')}</div>`;
        return;
    }

    const matchedRules = Array.isArray(result.matchedRules) ? result.matchedRules : [];

    container.innerHTML = `<div class="search-result-list">
        <article class="report-card">
            <div class="result-topline">
                <div class="result-badge">${escapeHtml(result.rule?.name || '已匹配规则')}</div>
                <div class="mini-badge score-chip">置信度 ${((result.confidence || 0) * 100).toFixed(1)}%</div>
            </div>
            <div class="tag-row">
                ${result.rule?.id ? `<span class="tag">${escapeHtml(result.rule.id)}</span>` : ''}
                ${result.rule?.category ? `<span class="tag">${escapeHtml(formatCategory(result.rule.category))}</span>` : ''}
                ${matchedRules.map((item) => `<span class="tag">${escapeHtml(item.name || item.id)}</span>`).join('')}
            </div>
        </article>
        ${result.code ? `<article class="output-card">
            <strong>生成代码</strong>
            <pre class="code-block">${escapeHtml(result.code)}</pre>
        </article>` : ''}
    </div>`;
}

async function handleCompress() {
    const code = document.getElementById('compressInput').value.trim();

    if (!code) {
        showToast('请先输入要压缩的代码', 'warning');
        return;
    }

    setPlaceholder('compressResults', '正在压缩代码...');
    document.getElementById('compressionStats').innerHTML = '';

    try {
        const data = await requestJson('/api/compress-code', {
            method: 'POST',
            body: JSON.stringify({
                code,
                options: {
                    aggressive: document.getElementById('aggressiveMode').checked,
                    protectIdentifiers: document.getElementById('protectIdentifiers').checked
                }
            })
        });

        renderCompressionResult(data.compressedCode, data.report);
    } catch (error) {
        setPlaceholder('compressResults', `压缩失败：${error.message}`);
        showToast(error.message || '代码压缩失败', 'error');
    }
}

function renderCompressionResult(compressedCode, report) {
    const container = document.getElementById('compressResults');
    const statsContainer = document.getElementById('compressionStats');

    container.innerHTML = compressedCode
        ? `<article class="output-card"><strong>压缩后的代码</strong><pre class="code-block">${escapeHtml(compressedCode)}</pre></article>`
        : '<div class="placeholder-box">压缩结果为空。</div>';

    if (!report) {
        statsContainer.innerHTML = '';
        return;
    }

    const pairs = Object.entries(report)
        .map(([key, value]) => `<div class="metric-row"><span>${escapeHtml(key)}</span><strong>${escapeHtml(formatStatValue(value))}</strong></div>`)
        .join('');

    statsContainer.innerHTML = pairs;
}

async function handleBuildPrompt() {
    const code = document.getElementById('compressInput').value.trim();
    const query = document.getElementById('searchQuery').value.trim();

    if (!code) {
        showToast('请先输入 TAP 代码，再构建提示词', 'warning');
        return;
    }

    setPlaceholder('compressResults', '正在构建增强提示词...');

    try {
        const data = await requestJson('/api/build-prompt', {
            method: 'POST',
            body: JSON.stringify({
                code,
                query,
                mode: 'generate'
            })
        });

        document.getElementById('compressResults').innerHTML = `<article class="output-card">
            <strong>增强提示词</strong>
            <pre class="code-block">${escapeHtml(data.prompt || '')}</pre>
        </article>`;

        document.getElementById('compressionStats').innerHTML = `<div class="metric-row"><span>提示词长度</span><strong>${data.promptLength || 0}</strong></div>`;
    } catch (error) {
        setPlaceholder('compressResults', `构建提示词失败：${error.message}`);
        showToast(error.message || '构建提示词失败', 'error');
    }
}

async function loadTAPRules() {
    try {
        const data = await requestJson('/api/tap-rules');
        state.tapRules = Array.isArray(data.rules) ? data.rules : [];
        populateRuleCategories();
        renderRules();

        const count = data.count || state.tapRules.length;
        document.getElementById('rulesMetric').textContent = String(count);
        document.getElementById('heroRulesMetric').textContent = String(count);
    } catch (error) {
        document.getElementById('rulesList').innerHTML = `<div class="placeholder-box">规则加载失败：${escapeHtml(error.message)}</div>`;
        showToast(error.message || '获取规则失败', 'error');
    }
}

function populateRuleCategories() {
    const select = document.getElementById('ruleCategory');
    const currentValue = select.value;
    const categories = Array.from(new Set(state.tapRules.map((rule) => rule.category).filter(Boolean))).sort();

    select.innerHTML = ['<option value="">全部</option>', ...categories.map((category) => (
        `<option value="${escapeHtml(category)}">${escapeHtml(formatCategory(category))}</option>`
    ))].join('');

    if (categories.includes(currentValue)) {
        select.value = currentValue;
    }
}

function renderRules() {
    const container = document.getElementById('rulesList');
    const category = document.getElementById('ruleCategory').value.trim();
    const keyword = document.getElementById('ruleKeyword').value.trim().toLowerCase();

    const filtered = state.tapRules.filter((rule) => {
        const categoryMatch = !category || rule.category === category;
        const text = `${rule.name || ''} ${rule.description || ''} ${(rule.triggerKeywords || []).join(' ')}`.toLowerCase();
        const keywordMatch = !keyword || text.includes(keyword);
        return categoryMatch && keywordMatch;
    });

    if (filtered.length === 0) {
        container.innerHTML = '<div class="placeholder-box">没有符合筛选条件的规则。</div>';
        return;
    }

    container.innerHTML = filtered.map((rule) => {
        const trigger = rule.trigger?.platform || 'unknown';
        const actions = Array.isArray(rule.action) ? rule.action : [rule.action].filter(Boolean);
        const services = actions.map((action) => action?.service).filter(Boolean);

        return `<article class="rule-card">
            <div class="rule-topline">
                <div class="result-badge">${escapeHtml(rule.id || 'RULE')}</div>
                <div class="mini-badge score-chip">${escapeHtml(formatCategory(rule.category))}</div>
            </div>
            <h4>${escapeHtml(rule.name || '未命名规则')}</h4>
            <p>${escapeHtml(rule.description || '未提供描述')}</p>
            <div class="tag-row">
                <span class="tag">触发器 ${escapeHtml(trigger)}</span>
                ${services.slice(0, 4).map((service) => `<span class="tag">${escapeHtml(service)}</span>`).join('')}
            </div>
        </article>`;
    }).join('');
}

async function showEnhancedStats() {
    openModal('statsModal');
    document.getElementById('statsModalContent').textContent = '正在加载统计数据...';

    try {
        const [ragStats, compressionStats] = await Promise.allSettled([
            requestJson('/api/rag/stats/enhanced'),
            requestJson('/api/compression-stats')
        ]);

        const blocks = [];
        if (ragStats.status === 'fulfilled') {
            blocks.push(renderStatsCard('增强检索统计', ragStats.value.stats || {}));
        } else {
            blocks.push(renderStatsCard('增强检索统计', { error: ragStats.reason?.message || '获取失败' }));
        }

        if (compressionStats.status === 'fulfilled') {
            blocks.push(renderStatsCard('压缩增强统计', compressionStats.value.stats || {}));
        } else {
            blocks.push(renderStatsCard('压缩增强统计', { error: compressionStats.reason?.message || '获取失败' }));
        }

        document.getElementById('statsModalContent').innerHTML = `<div class="stats-grid">${blocks.join('')}</div>`;
    } catch (error) {
        document.getElementById('statsModalContent').textContent = `加载失败：${error.message}`;
    }
}

function renderStatsCard(title, stats) {
    return `<article class="stats-card">
        <h4>${escapeHtml(title)}</h4>
        <pre>${escapeHtml(JSON.stringify(stats, null, 2))}</pre>
    </article>`;
}

function updateWeightDisplay() {
    const keywordWeight = Number.parseFloat(document.getElementById('keywordWeight').value) || 0;
    const semanticWeight = Number.parseFloat(document.getElementById('semanticWeight').value) || 0;
    const deviceWeight = Number.parseFloat(document.getElementById('deviceWeight').value) || 0;
    const total = keywordWeight + semanticWeight + deviceWeight;

    document.getElementById('keywordWeightValue').textContent = keywordWeight.toFixed(1);
    document.getElementById('semanticWeightValue').textContent = semanticWeight.toFixed(1);
    document.getElementById('deviceWeightValue').textContent = deviceWeight.toFixed(1);
    document.getElementById('totalWeight').textContent = total.toFixed(1);
}

async function saveConfig() {
    const config = {
        keywordWeight: Number.parseFloat(document.getElementById('keywordWeight').value) || 0,
        semanticWeight: Number.parseFloat(document.getElementById('semanticWeight').value) || 0,
        deviceWeight: Number.parseFloat(document.getElementById('deviceWeight').value) || 0,
        useAPIAnchors: document.getElementById('useAPIAnchors').checked,
        useKeywordFiltering: document.getElementById('useKeywordFiltering').checked,
        useDeviceContext: document.getElementById('useDeviceContext').checked
    };

    state.config = config;

    try {
        await requestJson('/api/rag/config', {
            method: 'POST',
            body: JSON.stringify({ config })
        });

        closeModal('configModal');
        showToast('增强检索配置已保存', 'success');
    } catch (error) {
        showToast(error.message || '保存配置失败', 'error');
    }
}

function fillCheckSample() {
    document.getElementById('codeInput').value = SAMPLE_TAP_CODE;
    setActiveTab('check');
}

function fillCompressSample() {
    document.getElementById('compressInput').value = SAMPLE_TAP_CODE;
    setActiveTab('compress');
}

function openModal(id) {
    const modal = document.getElementById(id);
    if (modal) {
        modal.hidden = false;
        modal.setAttribute('aria-hidden', 'false');
    }
}

function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) {
        modal.hidden = true;
        modal.setAttribute('aria-hidden', 'true');
    }
}

function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast is-${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    window.setTimeout(() => {
        toast.remove();
    }, 3200);
}

function setPlaceholder(id, text) {
    const node = document.getElementById(id);
    if (node) {
        node.innerHTML = `<div class="placeholder-box">${escapeHtml(text)}</div>`;
    }
}

async function requestJson(url, options = {}) {
    if (url.startsWith('/')) {
        await findServerBase();
        url = _serverBase + url;
    }

    let data = {};
    let response;

    try {
        response = await fetch(url, {
            headers: {
                'Content-Type': 'application/json',
                ...(options.headers || {})
            },
            ...options
        });
    } catch (networkError) {
        const msg = networkError.message || '';
        if (msg.includes('Failed to fetch') || msg.includes('NetworkError') ||
            msg.includes('Network request failed') || response === undefined) {
            throw new Error('后端服务不可用。请确认服务器已在运行（运行 `node src/server-v2.js`），然后刷新页面重试。');
        }
        throw new Error(`网络请求失败：${msg}`);
    }

    try {
        data = await response.json();
    } catch (error) {
        data = {};
    }

    if (!response.ok) {
        throw new Error(data.message || data.error || `请求失败 (${response.status})`);
    }

    if (data && data.success === false) {
        throw new Error(data.message || data.error || '请求失败');
    }

    return data;
}

function truncateText(text, maxLength) {
    if (typeof text !== 'string') return '';
    if (text.length <= maxLength) return text;
    return `${text.slice(0, maxLength)}\n...`;
}

function formatCategory(category) {
    return CATEGORY_LABELS[category] || category || '未分类';
}

function formatStatValue(value) {
    if (typeof value === 'number') return String(value);
    if (typeof value === 'string') return value;
    return JSON.stringify(value);
}

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * HausRAGen Main Project — Benchmark Configuration
 * Ground truth: 30 annotated queries with relevant rule IDs
 * Metric targets mirror the v2 benchmark
 */

const METRICS_TARGETS = {
    retrievalAccuracy:   '≥85%',
    retrievalLatency:   '≤100ms',
    codeValidation:     '≥99%',
    autoFixRate:        '≥80%',
    sceneGeneration:     '≥80%',
    clusteringImprovement: '≥25%',
    compressionRate:    '≥65%',
    codebleu:           '≥70%',
};

const CONFIG = {
    retrieval: {
        topK: [1, 3, 5, 10],
        defaultTopK: 5,
        minSimilarity: 0.3,
        retries: 1,
        retryDelayMs: 1000,
    },
    latency: {
        warmupRuns: 3,
        measureRuns: 10,
        percentiles: [50, 90, 95, 99],
    },
    global: {
        baseURL: process.env.TEST_BASE_URL || 'http://localhost:3003',
        mlServiceURL: process.env.ML_SERVICE_URL || 'http://localhost:5001',
        httpTimeoutMs: 30000,
        consoleOutput: true,
        saveReports: true,
        rulesPath: 'D:/HausRAGen-main/HausRAGen/dataSet/enhanced TAP/Enhanced TAP.txt',
    },
};

module.exports = { METRICS_TARGETS, CONFIG };

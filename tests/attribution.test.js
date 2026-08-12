'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const config = require('../config/default.json');
const { shapleyDecompose, analyzeRow, groupCauses } = require('../src/attribution');

const BASE_ROW = {
    商品编码: '100000000001', 商品名称: '测试SKU', 本期GMV: 6000, 上期GMV: 10000,
    本期流量: 1000, 上期流量: 1000, 本期转化率: 0.06, 上期转化率: 0.1,
    本期客单价: 100, 上期客单价: 100, 本期CPO: 500, 上期CPO: 250,
    本期商详平均停留时长: 95, 上期商详平均停留时长: 45,
};

describe('shapleyDecompose', () => {
    it('贡献额严格加总到乘法模型变动', () => {
        const result = shapleyDecompose({ traffic: 1000, cvr: 0.1, aov: 100 }, { traffic: 800, cvr: 0.08, aov: 90 });
        assert.ok(Math.abs(result.traffic + result.cvr + result.aov - result.modelDelta) < 1e-9);
        assert.equal(result.previousModelGMV, 10000);
        assert.equal(result.currentModelGMV, 5760);
    });

    it('只有流量变化时全部贡献归于流量', () => {
        const result = shapleyDecompose({ traffic: 1000, cvr: 0.1, aov: 100 }, { traffic: 700, cvr: 0.1, aov: 100 });
        assert.equal(result.traffic, -3000);
        assert.equal(result.cvr, 0);
        assert.equal(result.aov, 0);
    });
});

describe('analyzeRow', () => {
    it('识别CVR主因和商详信息混乱', () => {
        const result = analyzeRow(BASE_ROW, config);
        assert.equal(result.primaryFactor, '转化率');
        assert.equal(result.topCause.label, '商详信息混乱');
        assert.equal(result.severity, '严重');
        assert.ok(Math.abs(result.reconciliationError) < 1e-9);
    });

    it('单独显示报表口径残差', () => {
        const result = analyzeRow({ ...BASE_ROW, 本期GMV: 7000 }, config);
        assert.equal(result.residual, 1000);
        assert.ok(result.qualityFlags.some(flag => flag.includes('口径不一致')));
        assert.ok(Math.abs(result.trafficContribution + result.cvrContribution + result.aovContribution + result.residual - result.gmvDelta) < 1e-9);
    });

    it('缺少因子时标记不可判定', () => {
        const result = analyzeRow({ 商品编码: '1', 商品名称: '缺字段' }, config);
        assert.equal(result.valid, false);
        assert.equal(result.severity, '不可判定');
    });
});

describe('groupCauses', () => {
    it('只汇总严重与预警SKU并按损失排序', () => {
        const results = [analyzeRow(BASE_ROW, config), analyzeRow({ ...BASE_ROW, 商品编码: '2', 本期GMV: 11000, 本期转化率: 0.11 }, config)];
        const groups = groupCauses(results);
        assert.equal(groups.length, 1);
        assert.equal(groups[0].label, '商详信息混乱');
    });
});

'use strict';

const ExcelJS = require('exceljs');
const path = require('path');

const HEADERS = [
    '商品编码', '商品名称', '本期GMV', '上期GMV',
    '本期搜索曝光UV', '上期搜索曝光UV', '本期推荐曝光UV', '上期推荐曝光UV',
    '本期转化率', '上期转化率', '本期客单价', '上期客单价',
    '本期CPO', '上期CPO', '本期QCR', '上期QCR', '本期前台差评率', '上期前台差评率',
    '本期商详平均停留时长', '上期商详平均停留时长', '本期价格星级', '上期价格星级',
    '本期商品信息分', '上期商品信息分', '本期广告费率', '上期广告费率',
    '本期可用库存', '上期可用库存', '上下柜状态', '采销负责人',
];

function record(sku, name, previous, current, extra = {}) {
    const gmvPrev = extra.gmvPrev ?? (previous.search + previous.recommend) * previous.cvr * previous.aov;
    const gmv = extra.gmv ?? (current.search + current.recommend) * current.cvr * current.aov;
    return {
        商品编码: sku, 商品名称: name, 本期GMV: gmv, 上期GMV: gmvPrev,
        本期搜索曝光UV: current.search, 上期搜索曝光UV: previous.search,
        本期推荐曝光UV: current.recommend, 上期推荐曝光UV: previous.recommend,
        本期转化率: current.cvr, 上期转化率: previous.cvr,
        本期客单价: current.aov, 上期客单价: previous.aov,
        本期CPO: extra.cpo ?? 200, 上期CPO: extra.cpoPrev ?? 200,
        本期QCR: extra.qcr ?? 0, 上期QCR: extra.qcrPrev ?? 0,
        本期前台差评率: extra.badReview ?? 0.01, 上期前台差评率: extra.badReviewPrev ?? 0.01,
        本期商详平均停留时长: extra.dwell ?? 45, 上期商详平均停留时长: extra.dwellPrev ?? 45,
        本期价格星级: extra.priceStar ?? 5, 上期价格星级: extra.priceStarPrev ?? 5,
        本期商品信息分: extra.infoScore ?? 100, 上期商品信息分: extra.infoScorePrev ?? 100,
        本期广告费率: extra.adRate ?? 0.04, 上期广告费率: extra.adRatePrev ?? 0.04,
        本期可用库存: extra.inventory ?? 200, 上期可用库存: extra.inventoryPrev ?? 200,
        上下柜状态: extra.shelfStatus ?? '上柜', 采销负责人: extra.owner ?? 'Demo Owner',
    };
}

const BASE = { search: 600, recommend: 400, cvr: 0.10, aov: 100 };
const ROWS = [
    record('100000000001', '搜索流量下滑样例', BASE, { search: 250, recommend: 400, cvr: 0.10, aov: 100 }),
    record('100000000002', '推荐流量与投放缩减样例', BASE, { search: 600, recommend: 80, cvr: 0.10, aov: 100 }, { adRate: 0.01, adRatePrev: 0.04 }),
    record('100000000003', '商详信息混乱样例', BASE, { ...BASE, cvr: 0.06 }, { cpo: 520, cpoPrev: 240, dwell: 96 }),
    record('100000000004', '差评与价格力样例', BASE, { ...BASE, cvr: 0.07 }, { badReview: 0.12, priceStar: 3.5 }),
    record('100000000005', '客单价下降样例', { ...BASE, aov: 120 }, { ...BASE, aov: 85 }),
    record('100000000006', '多因素下滑样例', BASE, { search: 420, recommend: 380, cvr: 0.08, aov: 100 }, { cpo: 450, cpoPrev: 250, dwell: 55 }),
    record('100000000007', '低库存供给样例', BASE, { search: 430, recommend: 270, cvr: 0.10, aov: 100 }, { inventory: 10 }),
    record('100000000008', '下柜样例', BASE, { search: 400, recommend: 300, cvr: 0.10, aov: 100 }, { shelfStatus: '已下柜' }),
    record('100000000009', '稳定对照样例', BASE, { search: 610, recommend: 400, cvr: 0.10, aov: 100 }),
    record('100000000010', '增长对照样例', BASE, { search: 800, recommend: 500, cvr: 0.11, aov: 105 }),
    record('100000000011', '口径残差告警样例', BASE, { search: 500, recommend: 300, cvr: 0.10, aov: 100 }, { gmv: 9000 }),
    record('100000000012', '商品信息不足样例', BASE, { ...BASE, cvr: 0.075 }, { infoScore: 75, dwell: 18 }),
];

async function generate() {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Sheet1', { views: [{ state: 'frozen', ySplit: 1 }] });
    sheet.addRow(HEADERS);
    for (const item of ROWS) sheet.addRow(HEADERS.map(header => item[header]));
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2F5496' } };
    sheet.columns.forEach((column, index) => { column.width = index < 2 ? 24 : 16; });
    const output = path.join(__dirname, 'input.xlsx');
    await workbook.xlsx.writeFile(output);
    console.log(`已生成${ROWS.length}行完全虚构的GMV归因样例: ${output}`);
}

generate().catch(error => { console.error(error); process.exit(1); });

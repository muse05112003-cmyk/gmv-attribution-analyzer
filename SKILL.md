---
name: gmv-attribution-analyzer
description: Diagnose SKU-level ecommerce GMV movements from Excel workbooks by reconciling GMV with traffic × conversion rate × average order value, applying exact Shapley attribution, identifying observable traffic, conversion, price, content, advertising, quality, and inventory signals, and generating prioritized actions. Use when a user asks why GMV changed, which SKUs drove a decline, or what commercial actions to take from SKU performance data.
---

# GMV Attribution Analyzer

## Workflow

1. Confirm the `.xlsx` input contains SKU, current/prior GMV, current/prior AOV, and either total traffic or search/recommendation UV for both periods.
2. Run data and schema validation before diagnosing drivers:

   ```bash
   node src/cli.js --input "<input.xlsx>" --dry-run
   ```

3. Treat `GMV = traffic × CVR × AOV` as the decomposition model. Use provided CVR when available; otherwise estimate `CVR = GMV / AOV / traffic` and disclose that choice.
4. Use exact Shapley contributions to allocate model-GMV movement across traffic, CVR, and AOV. Keep report-GMV versus model-GMV difference as `口径残差`.
5. Use observable indicators only to suggest root-cause hypotheses. Prioritize critical supply constraints, then signals aligned with the primary contribution dimension.
6. Generate the complete workbook:

   ```bash
   node src/cli.js --input "<input.xlsx>" --output "<output.xlsx>"
   ```

7. Review `执行摘要`, then inspect representative rows in `SKU归因明细`, `全指标诊断矩阵`, and `根因行动汇总`.
8. Read [docs/methodology.md](docs/methodology.md) when explaining formulas, thresholds, residuals, or interview methodology.

## Guardrails

- Preserve complete SKU IDs as text; never abbreviate or truncate them.
- Do not claim causality from observational rule signals. Say “优先排查” or “可能相关” unless stronger evidence exists.
- Treat rows with quality flags or large residuals as review-required before taking action.
- Do not silently replace missing metrics with zero.
- Use growth and stable SKUs as a reasonableness comparison where available.
- Redact configured owner/person fields in published output.

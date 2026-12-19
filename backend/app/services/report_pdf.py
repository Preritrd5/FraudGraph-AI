"""Server-side enterprise PDF Investigation Report generator backed by ReportLab & Supabase Storage."""

from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import io
import logging
from typing import Any

from reportlab.graphics.charts.barcharts import HorizontalBarChart
from reportlab.graphics.shapes import Drawing, String
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

logger = logging.getLogger(__name__)

BRAND_DARK = colors.HexColor("#302D3B")
BRAND_NAVY = colors.HexColor("#59398F")
BRAND_ACCENT = colors.HexColor("#7656B5")
BRAND_TEAL = colors.HexColor("#64748B")
BRAND_BORDER = colors.HexColor("#E3DFEB")
BRAND_SURFACE = colors.HexColor("#F4F3F8")
TEXT_PRIMARY = colors.HexColor("#302D3B")
TEXT_MUTED = colors.HexColor("#71697F")
STATUS_DANGER = colors.HexColor("#B91C1C")
STATUS_WARN = colors.HexColor("#92400E")


def _safe_str(val: Any, fallback: str = "—") -> str:
    if val is None or val == "":
        return fallback
    return str(val).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _build_horizontal_bar_drawing(
    title: str,
    labels: list[str],
    values: list[float],
    positive_color: Any = BRAND_ACCENT,
    negative_color: Any = BRAND_TEAL,
) -> Drawing:
    """Create a clean vector horizontal bar visual for statistical deviations or model sensitivity."""
    d = Drawing(460, max(120, 26 * len(labels) + 42))
    d.add(String(0, d.height - 14, title, fontName="Helvetica-Bold", fontSize=9.5, fillColor=TEXT_PRIMARY))
    if not labels or not values:
        d.add(String(0, d.height - 34, "No numeric factors available.", fontSize=8, fillColor=TEXT_MUTED))
        return d

    bc = HorizontalBarChart()
    bc.x = 165
    bc.y = 14
    bc.height = d.height - 38
    bc.width = 275
    bc.data = [values]
    bc.categoryAxis.categoryNames = [lbl[:26] for lbl in labels]
    bc.categoryAxis.labels.fontSize = 7.5
    bc.categoryAxis.labels.fillColor = TEXT_PRIMARY
    bc.valueAxis.labels.fontSize = 7.5
    bc.valueAxis.labels.fillColor = TEXT_MUTED
    bc.valueAxis.valueMin = min(0.0, min(values) * 1.15)
    bc.valueAxis.valueMax = max(0.0, max(values) * 1.15) or 1.0
    bc.bars[0].fillColor = positive_color
    for idx, val in enumerate(values):
        bc.bars[(0, idx)].fillColor = positive_color if val >= 0 else negative_color
    d.add(bc)
    return d


def render_investigation_pdf_bytes(dossier: dict[str, Any]) -> tuple[bytes, str]:
    """Render complete, non-fabricated PDF dossier bytes and return (pdf_bytes, sha256_hex)."""
    buf = io.BytesIO()
    report_meta = dossier["report_meta"]
    case = dossier["case"]
    generated_at = report_meta["generated_at"]

    def _draw_chrome(canvas: Any, doc: Any) -> None:
        canvas.saveState()
        # Top rule & header
        canvas.setFillColor(BRAND_DARK)
        canvas.rect(0, letter[1] - 34, letter[0], 34, fill=1, stroke=0)
        canvas.setFillColor(colors.white)
        canvas.setFont("Helvetica-Bold", 9.5)
        canvas.drawString(0.65 * inch, letter[1] - 22, "FRAUDGRAPH AI | FINANCIAL INTELLIGENCE INVESTIGATION REPORT")
        canvas.setFont("Helvetica", 8)
        canvas.drawRightString(
            letter[0] - 0.65 * inch,
            letter[1] - 22,
            f"Case {case['case_number']}  |  Report v{report_meta['report_version']}",
        )
        # Footer + page numbering
        canvas.setStrokeColor(BRAND_BORDER)
        canvas.line(0.65 * inch, 0.55 * inch, letter[0] - 0.65 * inch, 0.55 * inch)
        canvas.setFillColor(TEXT_MUTED)
        canvas.setFont("Helvetica", 7.5)
        canvas.drawString(
            0.65 * inch,
            0.38 * inch,
            f"Report ID: {report_meta['report_id']}  |  Generated: {generated_at}  |  Indicators require human verification, not proof of crime.",
        )
        canvas.drawRightString(letter[0] - 0.65 * inch, 0.38 * inch, f"Page {doc.page}")
        canvas.restoreState()

    doc = SimpleDocTemplate(
        buf,
        pagesize=letter,
        leftMargin=0.65 * inch,
        rightMargin=0.65 * inch,
        topMargin=0.75 * inch,
        bottomMargin=0.75 * inch,
        title=f"FraudGraph AI Report {case['case_number']}",
        author="FraudGraph AI Investigation Workspace",
    )

    styles = getSampleStyleSheet()
    h1 = ParagraphStyle("FG_H1", parent=styles["Heading1"], fontSize=15, textColor=TEXT_PRIMARY, spaceAfter=6)
    h2 = ParagraphStyle(
        "FG_H2",
        parent=styles["Heading2"],
        fontSize=11,
        textColor=BRAND_NAVY,
        spaceBefore=12,
        spaceAfter=5,
    )
    body = ParagraphStyle("FG_Body", parent=styles["Normal"], fontSize=9, leading=13, textColor=TEXT_PRIMARY)
    small = ParagraphStyle("FG_Small", parent=styles["Normal"], fontSize=8, leading=11, textColor=TEXT_MUTED)
    callout = ParagraphStyle(
        "FG_Callout",
        parent=styles["Normal"],
        fontSize=8.5,
        leading=12,
        textColor=TEXT_PRIMARY,
        backColor=BRAND_SURFACE,
        borderColor=BRAND_BORDER,
        borderWidth=0.6,
        borderPadding=6,
    )

    story: list[Any] = []

    # 1–6. Identity, Summary, Objective, Status/Priority, Dataset/Model Versions, Scope
    story.append(Paragraph(f"Case Dossier: {_safe_str(case['case_number'])} — {_safe_str(case['title'])}", h1))
    story.append(
        Paragraph(
            f"<b>Status:</b> {_safe_str(case['status'])} &nbsp;&nbsp;|&nbsp;&nbsp; "
            f"<b>Priority:</b> {_safe_str(case['priority'])} &nbsp;&nbsp;|&nbsp;&nbsp; "
            f"<b>Report Version:</b> v{report_meta['report_version']} &nbsp;&nbsp;|&nbsp;&nbsp; "
            f"<b>Requested By:</b> {_safe_str(report_meta['generated_by_email'])}",
            small,
        )
    )
    story.append(Spacer(1, 8))
    story.append(
        Paragraph(
            "<b>Analytical Disclaimer:</b> Algorithmic anomaly scores, risk indices, and structural graph connections "
            "documented in this report represent statistical indicators flagged for investigator triage. They are "
            "<b>not calibrated probabilities</b> and do <b>not establish proof of fraud or criminal conduct</b>.",
            callout,
        )
    )

    story.append(Paragraph("1. Investigation Scope, Objective & Case Metadata", h2))
    summary_rows = [
        ["Case Identifier", _safe_str(case["id"]), "Case Number", _safe_str(case["case_number"])],
        ["Status / Priority", f"{_safe_str(case['status'])} / {_safe_str(case['priority'])}", "Created At", _safe_str(case["created_at"])],
        ["Dataset Version", _safe_str(dossier["scope"]["dataset_name"]), "Active / Explained Model", _safe_str(dossier["scope"]["model_versions"])],
        ["Primary Account", _safe_str(case.get("primary_account_canonical")), "Linked Counts", f"{len(dossier['alerts'])} Alerts | {len(dossier['accounts'])} Accts | {len(dossier['transactions'])} Tx"],
    ]
    tbl_meta = Table(summary_rows, colWidths=[1.25 * inch, 2.35 * inch, 1.35 * inch, 2.25 * inch])
    tbl_meta.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
                ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
                ("BACKGROUND", (0, 0), (0, -1), BRAND_SURFACE),
                ("BACKGROUND", (2, 0), (2, -1), BRAND_SURFACE),
                ("GRID", (0, 0), (-1, -1), 0.4, BRAND_BORDER),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(tbl_meta)
    story.append(Spacer(1, 6))
    story.append(Paragraph(f"<b>Objective:</b> {_safe_str(case.get('objective'), 'Investigate linked suspicious financial activity and document evidence.')}", body))
    story.append(Paragraph(f"<b>Case Description:</b> {_safe_str(case.get('description'), 'No extended case narrative recorded.')}", body))

    # 7–9. Flagged Transactions, Related Accounts & Anomaly/Risk Info
    story.append(Paragraph("2. Linked Transactions, Accounts & Model Scoring", h2))
    if dossier["transactions"]:
        tx_rows = [["Timestamp (UTC)", "From Account", "To Account", "Paid Amount", "Format", "Anomaly", "Risk Tier"]]
        for tx in dossier["transactions"][:20]:
            tx_rows.append(
                [
                    _safe_str(tx.get("tx_timestamp"))[:19],
                    _safe_str(tx.get("canonical_from"))[:18],
                    _safe_str(tx.get("canonical_to"))[:18],
                    f"{tx.get('amount_paid', 0):,.2f} {_safe_str(tx.get('payment_currency'))}",
                    _safe_str(tx.get("payment_format")),
                    f"{tx.get('raw_anomaly_score', 0):.4f}" if tx.get("raw_anomaly_score") is not None else "—",
                    f"{tx.get('composite_risk_score', 0):.1f}/100" if tx.get("composite_risk_score") is not None else "—",
                ]
            )
        t_tx = Table(tx_rows, colWidths=[1.15 * inch, 1.1 * inch, 1.1 * inch, 1.25 * inch, 0.75 * inch, 0.75 * inch, 0.8 * inch], repeatRows=1)
        t_tx.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), BRAND_NAVY),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 7.5),
                    ("GRID", (0, 0), (-1, -1), 0.35, BRAND_BORDER),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, BRAND_SURFACE]),
                    ("PADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(t_tx)
    else:
        story.append(Paragraph("No transactions linked directly to this case yet.", small))

    if dossier["accounts"]:
        story.append(Spacer(1, 6))
        acc_rows = [["Canonical Account", "Bank", "Risk Index", "Tier", "Flagged Tx", "Total Volume (USD)"]]
        for a in dossier["accounts"][:15]:
            acc_rows.append(
                [
                    _safe_str(a.get("canonical_account_id")),
                    _safe_str(a.get("bank_code")),
                    f"{float(a.get('account_risk_score', 0)):.1f}/100",
                    _safe_str(a.get("risk_tier")),
                    str(a.get("flagged_tx_count", 0)),
                    f"${float(a.get('total_amount_usd', 0)):,.2f}",
                ]
            )
        t_acc = Table(acc_rows, colWidths=[1.6 * inch, 0.7 * inch, 0.9 * inch, 0.8 * inch, 0.85 * inch, 1.35 * inch], repeatRows=1)
        t_acc.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), BRAND_NAVY),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 7.5),
                    ("GRID", (0, 0), (-1, -1), 0.35, BRAND_BORDER),
                    ("PADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(t_acc)

    # 10–12. XAI Layers: Statistical Deviations, Model Sensitivity, Graph Network Evidence
    story.append(Paragraph("3. Explainable AI & Graph Supporting Evidence", h2))
    expls = dossier.get("explanations", [])
    if expls:
        primary_expl = expls[0]
        stat_top = (primary_expl.get("statistical_evidence") or {}).get("top_deviations", [])[:6]
        sens_top = (primary_expl.get("model_sensitivity_evidence") or {}).get("top_contributions", [])[:6]
        if stat_top:
            story.append(
                _build_horizontal_bar_drawing(
                    "Layer 1: Top Statistical Z-Score Deviations (vs Train Normal Baseline)",
                    [d["feature"] for d in stat_top],
                    [float(d["z_score"]) for d in stat_top],
                    positive_color=STATUS_WARN,
                    negative_color=BRAND_TEAL,
                )
            )
        if sens_top:
            story.append(Spacer(1, 6))
            story.append(
                _build_horizontal_bar_drawing(
                    "Layer 2: One-Class SVM Local Perturbation Deltas (Signed Score Impact)",
                    [c["feature"] for c in sens_top],
                    [float(c["anomaly_delta_vs_median"]) for c in sens_top],
                    positive_color=STATUS_DANGER,
                    negative_color=BRAND_ACCENT,
                )
            )
        graph_ev = primary_expl.get("graph_evidence") or {}
        if graph_ev:
            story.append(Spacer(1, 4))
            story.append(
                Paragraph(
                    f"<b>Layer 3 — Graph Scope:</b> {_safe_str(graph_ev.get('graph_scope'))} "
                    f"(Snapshot: {_safe_str(graph_ev.get('historical_snapshot_timestamp'))}, "
                    f"Nodes: {graph_ev.get('visible_nodes', 0)}, Edges: {graph_ev.get('visible_edges', 0)}, "
                    f"Truncated: {graph_ev.get('truncated', False)}). "
                    f"{_safe_str(graph_ev.get('limitations'))}",
                    small,
                )
            )
    else:
        story.append(Paragraph("No versioned ML explanations attached or linked to this case's transactions.", small))

    # 13–15. Human Reviews, Evidence References, Notes, Audit History Timeline
    story.append(PageBreak())
    story.append(Paragraph("4. Human Verification Outcomes & Attached Evidence", h2))
    if dossier["reviews"]:
        rev_rows = [["Timestamp", "Verdict / Status", "Alert Ref", "Rationale"]]
        for rv in dossier["reviews"][:15]:
            rev_rows.append(
                [
                    _safe_str(rv.get("created_at"))[:19],
                    _safe_str(rv.get("verdict")),
                    _safe_str(rv.get("alert_id"))[:8],
                    _safe_str(rv.get("rationale")),
                ]
            )
        t_rev = Table(rev_rows, colWidths=[1.25 * inch, 1.45 * inch, 0.85 * inch, 3.65 * inch], repeatRows=1)
        t_rev.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), BRAND_NAVY),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 7.5),
                    ("GRID", (0, 0), (-1, -1), 0.35, BRAND_BORDER),
                    ("PADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(t_rev)
    else:
        story.append(Paragraph("No formal human review verdicts linked yet.", small))

    story.append(Spacer(1, 8))
    if dossier["evidence"]:
        ev_rows = [["Evidence ID", "Type", "Reference", "Model / Dataset", "Caption"]]
        for ev in dossier["evidence"][:25]:
            ev_rows.append(
                [
                    _safe_str(ev.get("id"))[:8],
                    _safe_str(ev.get("evidence_type")),
                    _safe_str(ev.get("reference_id"))[:14],
                    _safe_str(ev.get("model_version") or ev.get("dataset_version")),
                    _safe_str(ev.get("caption"))[:75],
                ]
            )
        t_ev = Table(ev_rows, colWidths=[0.85 * inch, 1.15 * inch, 1.15 * inch, 1.3 * inch, 2.75 * inch], repeatRows=1)
        t_ev.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), BRAND_NAVY),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 7.5),
                    ("GRID", (0, 0), (-1, -1), 0.35, BRAND_BORDER),
                    ("PADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(t_ev)
    else:
        story.append(Paragraph("No evidence items recorded on this dossier.", small))

    story.append(Paragraph("5. Investigator Notes", h2))
    if dossier["notes"]:
        for n in dossier["notes"][:20]:
            story.append(
                Paragraph(
                    f"<b>[{_safe_str(n.get('created_at'))[:19]}]</b> {_safe_str(n.get('content_markdown'))}",
                    body,
                )
            )
            story.append(Spacer(1, 4))
    else:
        story.append(Paragraph("No investigator notes authored.", small))

    story.append(Paragraph("6. Chronological Investigation Audit Timeline", h2))
    if dossier["timeline"]:
        tl_rows = [["Timestamp (UTC)", "Event Type", "Summary"]]
        for ev in dossier["timeline"][:30]:
            tl_rows.append([_safe_str(ev.get("created_at"))[:19], _safe_str(ev.get("event_type")), _safe_str(ev.get("summary"))])
        t_tl = Table(tl_rows, colWidths=[1.35 * inch, 1.55 * inch, 4.3 * inch], repeatRows=1)
        t_tl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), BRAND_NAVY),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 7.5),
                    ("GRID", (0, 0), (-1, -1), 0.35, BRAND_BORDER),
                    ("PADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(t_tl)
    else:
        story.append(Paragraph("No case history events logged.", small))

    story.append(Paragraph("7. Methodological Limitations & Governance Attestation", h2))
    story.append(
        Paragraph(
            "All predictions preserve their original dataset metrics and model versions without test-set tuning. "
            "Human review verdicts never mutate ground-truth dataset labels or original ML prediction records. "
            "This report is strictly an internal investigative artifact governed by authenticated user ownership.",
            small,
        )
    )

    doc.build(story, onFirstPage=_draw_chrome, onLaterPages=_draw_chrome)
    pdf_bytes = buf.getvalue()
    sha256_hex = hashlib.sha256(pdf_bytes).hexdigest()
    return pdf_bytes, sha256_hex

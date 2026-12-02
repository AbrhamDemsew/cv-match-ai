"""
ReportLab PDF generator for CVMatch AI compatibility reports.

Renders strictly in-memory via `io.BytesIO()` with zero temporary disk files.
Escapes all user-supplied and AI-extracted strings before constructing ReportLab
Platypus paragraphs so embedded XML/HTML tags or malformed control characters
cannot disrupt PDF rendering.
"""

from __future__ import annotations

import io
import re
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    HRFlowable,
    KeepTogether,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from cvmatch_core.exceptions import PDFProcessingError
from cvmatch_core.models.report import (
    PDFReportInput,
    ReportRecommendation,
    ReportRequirementMatch,
)
from cvmatch_core.reports.breakdown import CATEGORY_DISPLAY_NAMES, resolve_category

_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")

_BRAND_NAVY = colors.HexColor("#1E3A8A")
_BRAND_DARK = colors.HexColor("#0F172A")
_TEXT_MUTED = colors.HexColor("#475569")
_TEXT_BODY = colors.HexColor("#1E293B")
_BORDER_LIGHT = colors.HexColor("#CBD5E1")
_BG_SUBTLE = colors.HexColor("#F8FAFC")
_BG_HEADER = colors.HexColor("#EFF6FF")
_EMERALD = colors.HexColor("#047857")
_AMBER = colors.HexColor("#B45309")
_ROSE = colors.HexColor("#BE123C")
_SLATE = colors.HexColor("#334155")

_STATUS_LABELS: dict[str, str] = {
    "matched": "Matched",
    "partially_matched": "Partially Matched",
    "not_demonstrated": "Not Demonstrated",
    "explicitly_missing": "Explicitly Missing",
}

_STATUS_COLORS: dict[str, colors.Color] = {
    "matched": _EMERALD,
    "partially_matched": _AMBER,
    "not_demonstrated": _SLATE,
    "explicitly_missing": _ROSE,
}


def _safe_text(value: str | None, max_len: int = 2000, default: str = "—") -> str:
    """Sanitize, truncate, and XML-escape untrusted text for ReportLab Paragraphs."""
    if value is None:
        return default
    cleaned = _CONTROL_CHARS_RE.sub("", str(value)).strip()
    if not cleaned:
        return default
    if len(cleaned) > max_len:
        cleaned = f"{cleaned[: max_len - 3].rstrip()}..."
    escaped = escape(cleaned, {'"': "&quot;", "'": "&apos;"})
    return escaped.replace("\r\n", "\n").replace("\r", "\n").replace("\n", "<br/>")


def _ats_tier(ats_score: float) -> tuple[str, str, colors.Color]:
    if ats_score >= 80:
        return (
            "High",
            "Strong ATS readability and standard section structure.",
            _EMERALD,
        )
    if ats_score >= 60:
        return (
            "Moderate",
            "Acceptable ATS compatibility with minor structural or keyword gaps.",
            _AMBER,
        )
    return (
        "Needs Improvement",
        "Significant formatting, heading, or keyword gaps may hinder ATS parsing.",
        _ROSE,
    )


def _format_iso_display(raw: str | None) -> str:
    if not raw:
        return "—"
    return _safe_text(raw.replace("T", " ").replace("Z", " UTC"), max_len=40)


def _draw_page_chrome(canvas: object, doc: SimpleDocTemplate) -> None:
    """Draw consistent running header on subsequent pages and footer on all pages."""
    c = canvas
    c.saveState()
    width, height = A4

    if doc.page > 1:
        c.setStrokeColor(_BORDER_LIGHT)
        c.setLineWidth(0.5)
        c.line(
            doc.leftMargin,
            height - 13 * mm,
            width - doc.rightMargin,
            height - 13 * mm,
        )
        c.setFont("Helvetica", 8)
        c.setFillColor(_TEXT_MUTED)
        c.drawString(
            doc.leftMargin,
            height - 10.5 * mm,
            "CVMatch AI — Compatibility Analysis Report",
        )

    c.setStrokeColor(_BORDER_LIGHT)
    c.setLineWidth(0.5)
    c.line(doc.leftMargin, 14 * mm, width - doc.rightMargin, 14 * mm)
    c.setFont("Helvetica", 8)
    c.setFillColor(_TEXT_MUTED)
    c.drawString(
        doc.leftMargin,
        9.5 * mm,
        "CVMatch AI — Evidence-based evaluation "
        "(Compatibility score is not hiring probability)",
    )
    c.drawRightString(width - doc.rightMargin, 9.5 * mm, f"Page {doc.page}")
    c.restoreState()


def _build_styles() -> dict[str, ParagraphStyle]:
    base = getSampleStyleSheet()
    return {
        "title": ParagraphStyle(
            "CVMTitle",
            parent=base["Title"],
            fontName="Helvetica-Bold",
            fontSize=19,
            leading=23,
            textColor=colors.white,
            alignment=0,
            spaceAfter=2,
        ),
        "subtitle": ParagraphStyle(
            "CVMSubtitle",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.5,
            leading=13,
            textColor=colors.HexColor("#DBEAFE"),
        ),
        "section": ParagraphStyle(
            "CVMSection",
            parent=base["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=12.5,
            leading=16,
            textColor=_BRAND_NAVY,
            spaceBefore=12,
            spaceAfter=6,
        ),
        "body": ParagraphStyle(
            "CVMBody",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.2,
            leading=13,
            textColor=_TEXT_BODY,
        ),
        "small": ParagraphStyle(
            "CVMSmall",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.2,
            leading=11.5,
            textColor=_TEXT_MUTED,
        ),
        "label": ParagraphStyle(
            "CVMLabel",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=11.5,
            textColor=_TEXT_MUTED,
        ),
        "th": ParagraphStyle(
            "CVMTableHeader",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=11,
            textColor=colors.white,
        ),
        "td": ParagraphStyle(
            "CVMTableCell",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.5,
            leading=11.5,
            textColor=_TEXT_BODY,
        ),
        "td_bold": ParagraphStyle(
            "CVMTableCellBold",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=11.5,
            textColor=_BRAND_DARK,
        ),
        "quote": ParagraphStyle(
            "CVMQuote",
            parent=base["Normal"],
            fontName="Helvetica-Oblique",
            fontSize=8.5,
            leading=11.5,
            textColor=_SLATE,
        ),
        "note": ParagraphStyle(
            "CVMNote",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.5,
            leading=12,
            textColor=colors.HexColor("#92400E"),
        ),
    }


def _render_evidence_card(
    match: ReportRequirementMatch,
    styles: dict[str, ParagraphStyle],
    content_width: float,
) -> KeepTogether:
    status_label = _STATUS_LABELS.get(match.status, match.status)
    status_color = _STATUS_COLORS.get(match.status, _SLATE)
    cat_label = CATEGORY_DISPLAY_NAMES.get(
        resolve_category(match.category), match.category.replace("_", " ").title()
    )

    header_html = (
        f'<font color="{status_color.hexval()}">'
        f"<b>[{_safe_text(status_label)}]</b></font> "
        f"<b>{_safe_text(match.requirement_description, max_len=500)}</b>"
    )
    meta_parts = [
        f"Category: {_safe_text(cat_label)}",
        f"Importance: {_safe_text(match.importance.title())}",
        f"Weight: {match.weight:.1f}",
        f"Score: {match.match_score:.1f}",
    ]
    if match.source_section:
        meta_parts.append(f"Section: {_safe_text(match.source_section, max_len=120)}")
    if match.source_page is not None:
        meta_parts.append(f"Page: {match.source_page}")

    rows: list[list[Paragraph]] = [
        [Paragraph(header_html, styles["td_bold"])],
        [Paragraph(" &bull; ".join(meta_parts), styles["small"])],
    ]
    if match.evidence:
        ev_text = _safe_text(match.evidence, max_len=1200)
        rows.append(
            [Paragraph(f"<b>CV Evidence:</b> &ldquo;{ev_text}&rdquo;", styles["quote"])]
        )
    if match.explanation:
        exp_text = _safe_text(match.explanation, max_len=900)
        rows.append([Paragraph(f"<b>Assessment:</b> {exp_text}", styles["td"])])

    card = Table(rows, colWidths=[content_width])
    card.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), _BG_SUBTLE),
                ("BOX", (0, 0), (-1, -1), 0.6, _BORDER_LIGHT),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    return KeepTogether([card, Spacer(1, 5)])


def _render_recommendation_card(
    rec: ReportRecommendation,
    styles: dict[str, ParagraphStyle],
    content_width: float,
) -> KeepTogether:
    priority_color = (
        _ROSE if rec.priority <= 2 else _AMBER if rec.priority == 3 else _SLATE
    )
    cat_tag = _safe_text(rec.category.replace("_", " ").upper(), max_len=40)
    header_html = (
        f'<font color="{priority_color.hexval()}">'
        f"<b>[{rec.priority_label} Priority (Rank {rec.priority}/5)]</b></font> "
        f'<font color="#475569">[{cat_tag}]</font> '
        f"<b>{_safe_text(rec.title, max_len=200)}</b>"
    )
    rows: list[list[Paragraph]] = [
        [Paragraph(header_html, styles["td_bold"])],
        [Paragraph(_safe_text(rec.description, max_len=1600), styles["td"])],
    ]
    if rec.suggested_action and rec.suggested_action.strip():
        action_text = _safe_text(rec.suggested_action, max_len=900)
        rows.append(
            [Paragraph(f"<b>Suggested Action:</b> {action_text}", styles["td"])]
        )

    card = Table(rows, colWidths=[content_width])
    card.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.white),
                ("BOX", (0, 0), (-1, -1), 0.6, _BORDER_LIGHT),
                ("LINEBEFORE", (0, 0), (0, -1), 2.5, priority_color),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    return KeepTogether([card, Spacer(1, 5)])


def _append_header_and_summary(
    story: list[object],
    report_data: PDFReportInput,
    styles: dict[str, ParagraphStyle],
    width: float,
) -> None:
    generated_str = report_data.generated_at.strftime("%Y-%m-%d %H:%M UTC")
    subtitle = (
        f"Generated: {_safe_text(generated_str)} &bull; "
        f"Report ID: {_safe_text(report_data.report_id, max_len=40)} &bull; "
        f"Scoring v{_safe_text(report_data.scoring_version, max_len=20)}"
    )
    banner = Table(
        [
            [Paragraph("CVMatch AI — Compatibility Analysis Report", styles["title"])],
            [Paragraph(subtitle, styles["subtitle"])],
        ],
        colWidths=[width],
    )
    banner.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), _BRAND_NAVY),
                ("TOPPADDING", (0, 0), (-1, 0), 12),
                ("BOTTOMPADDING", (0, 1), (-1, 1), 10),
                ("LEFTPADDING", (0, 0), (-1, -1), 12),
                ("RIGHTPADDING", (0, 0), (-1, -1), 12),
            ]
        )
    )
    story.extend([banner, Spacer(1, 8)])

    story.append(
        Paragraph("1. Candidate CV &amp; Target Job Summary", styles["section"])
    )
    page_label = (
        f"{report_data.cv_page_count} page(s)"
        if report_data.cv_page_count is not None
        else "Unknown"
    )
    cv_summary = f"{_safe_text(report_data.cv_filename, max_len=200)} ({page_label})"
    meta_rows = [
        [
            Paragraph("Candidate", styles["label"]),
            Paragraph(
                _safe_text(report_data.candidate_label, max_len=128), styles["td"]
            ),
            Paragraph("Target Job", styles["label"]),
            Paragraph(_safe_text(report_data.job_title, max_len=200), styles["td"]),
        ],
        [
            Paragraph("CV Document", styles["label"]),
            Paragraph(cv_summary, styles["td"]),
            Paragraph("Company", styles["label"]),
            Paragraph(_safe_text(report_data.company_name, max_len=200), styles["td"]),
        ],
        [
            Paragraph("Analysis ID", styles["label"]),
            Paragraph(_safe_text(report_data.analysis_id, max_len=40), styles["td"]),
            Paragraph("Analysis Completed", styles["label"]),
            Paragraph(
                _format_iso_display(report_data.analysis_completed_at), styles["td"]
            ),
        ],
    ]
    meta_table = Table(
        meta_rows,
        colWidths=[width * 0.16, width * 0.34, width * 0.18, width * 0.32],
    )
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), _BG_SUBTLE),
                ("GRID", (0, 0), (-1, -1), 0.5, _BORDER_LIGHT),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.extend([meta_table, Spacer(1, 8)])


def _append_scores_and_ats(
    story: list[object],
    report_data: PDFReportInput,
    styles: dict[str, ParagraphStyle],
    width: float,
) -> None:
    story.append(Paragraph("2. Executive Evaluation Summary", styles["section"]))
    matched_cnt = sum(1 for m in report_data.matches if m.status == "matched")
    partial_cnt = sum(1 for m in report_data.matches if m.status == "partially_matched")
    not_demo_cnt = sum(1 for m in report_data.matches if m.status == "not_demonstrated")
    missing_cnt = sum(
        1 for m in report_data.matches if m.status == "explicitly_missing"
    )
    ats_label, ats_desc, ats_color = _ats_tier(report_data.ats_score)
    coverage_pct = round(report_data.requirement_coverage * 100)

    compat_html = (
        f'<font size="16" color="{_BRAND_NAVY.hexval()}">'
        f"<b>{report_data.compatibility_score:.1f}%</b></font>"
    )
    ats_html = (
        f'<font size="16" color="{ats_color.hexval()}">'
        f"<b>{report_data.ats_score:.1f}% ({ats_label})</b></font>"
    )
    cov_html = (
        f'<font size="16" color="{_BRAND_DARK.hexval()}"><b>{coverage_pct}%</b></font>'
    )
    counts_line = (
        f"Matched: {matched_cnt} &bull; Partial: {partial_cnt} &bull; "
        f"Not Evidenced: {not_demo_cnt} &bull; Missing: {missing_cnt}"
    )

    score_cards = Table(
        [
            [
                Paragraph("CV–Job Compatibility", styles["label"]),
                Paragraph("ATS Readiness", styles["label"]),
                Paragraph("Requirement Coverage", styles["label"]),
            ],
            [
                Paragraph(compat_html, styles["td_bold"]),
                Paragraph(ats_html, styles["td_bold"]),
                Paragraph(cov_html, styles["td_bold"]),
            ],
            [
                Paragraph(
                    "Weighted evidence alignment (100-pt scale)", styles["small"]
                ),
                Paragraph(_safe_text(ats_desc, max_len=160), styles["small"]),
                Paragraph(counts_line, styles["small"]),
            ],
        ],
        colWidths=[width / 3.0, width / 3.0, width / 3.0],
    )
    score_cards.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), _BG_HEADER),
                ("GRID", (0, 0), (-1, -1), 0.6, _BORDER_LIGHT),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    story.extend([score_cards, Spacer(1, 6)])

    story.append(Paragraph("3. ATS Readiness Overview", styles["section"]))
    ats_recs = [
        r for r in report_data.recommendations if r.category.strip().lower() == "ats"
    ]
    ats_summary = (
        f"Persisted ATS Readiness Score: <b>{report_data.ats_score:.1f}% "
        f"({ats_label})</b>. {_safe_text(ats_desc)} Based on text extractability, "
        "standard headings, layout clarity, contact structure, date consistency, "
        "and job keyword alignment."
    )
    story.append(Paragraph(ats_summary, styles["body"]))
    if ats_recs:
        story.append(Spacer(1, 4))
        for rec in ats_recs:
            rec_line = (
                f"&bull; <b>{_safe_text(rec.title, max_len=180)}:</b> "
                f"{_safe_text(rec.description, max_len=400)}"
            )
            story.append(Paragraph(rec_line, styles["small"]))


def _append_category_breakdown(
    story: list[object],
    report_data: PDFReportInput,
    styles: dict[str, ParagraphStyle],
    width: float,
) -> None:
    story.append(Paragraph("4. Category Score Breakdown", styles["section"]))
    if report_data.is_sparse_job:
        sparse_msg = (
            "<b>Sparse Job Profile Notice:</b> Evaluable job requirements cover "
            f"{report_data.total_evaluable_weight:.1f} of 100.0 weight points. "
            "Absent categories remain 0.0 points to prevent score inflation."
        )
        story.append(Paragraph(sparse_msg, styles["note"]))
        story.append(Spacer(1, 4))

    if report_data.category_breakdown_note:
        note_text = _safe_text(report_data.category_breakdown_note, max_len=300)
        story.append(Paragraph(note_text, styles["note"]))
        story.append(Spacer(1, 4))

    cat_rows: list[list[Paragraph]] = [
        [
            Paragraph("Evaluation Category", styles["th"]),
            Paragraph("Base Weight", styles["th"]),
            Paragraph("Points Earned", styles["th"]),
            Paragraph("Category %", styles["th"]),
            Paragraph("Status", styles["th"]),
        ]
    ]
    for cat in report_data.category_scores:
        cat_rows.append(
            [
                Paragraph(_safe_text(cat.display_name), styles["td_bold"]),
                Paragraph(f"{cat.weight:.1f} pts", styles["td"]),
                Paragraph(f"{cat.achieved:.2f} / {cat.max_possible:.1f}", styles["td"]),
                Paragraph(f"{cat.percentage}%" if cat.is_active else "—", styles["td"]),
                Paragraph(
                    "Evaluated" if cat.is_active else "No requirements defined",
                    styles["small"],
                ),
            ]
        )

    col_widths = [width * 0.34, width * 0.14, width * 0.18, width * 0.14, width * 0.20]
    cat_table = Table(cat_rows, colWidths=col_widths, repeatRows=1)
    cat_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), _BRAND_NAVY),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, _BG_SUBTLE]),
                ("GRID", (0, 0), (-1, -1), 0.5, _BORDER_LIGHT),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.extend([cat_table, Spacer(1, 6)])


def _append_requirements_and_evidence(
    story: list[object],
    report_data: PDFReportInput,
    styles: dict[str, ParagraphStyle],
    width: float,
) -> None:
    story.append(Paragraph("5. Requirement Matching Results", styles["section"]))
    if not report_data.matches:
        story.append(
            Paragraph(
                "No structured requirement matches were persisted for this analysis.",
                styles["body"],
            )
        )
    else:
        match_rows: list[list[Paragraph]] = [
            [
                Paragraph("Requirement", styles["th"]),
                Paragraph("Category", styles["th"]),
                Paragraph("Wt", styles["th"]),
                Paragraph("Status", styles["th"]),
                Paragraph("Score", styles["th"]),
            ]
        ]
        for m in report_data.matches:
            status_text = _STATUS_LABELS.get(m.status, m.status)
            status_clr = _STATUS_COLORS.get(m.status, _SLATE)
            cat_disp = CATEGORY_DISPLAY_NAMES.get(
                resolve_category(m.category), m.category.replace("_", " ").title()
            )
            status_html = (
                f'<font color="{status_clr.hexval()}">'
                f"<b>{_safe_text(status_text)}</b></font>"
            )
            match_rows.append(
                [
                    Paragraph(
                        _safe_text(m.requirement_description, max_len=350), styles["td"]
                    ),
                    Paragraph(_safe_text(cat_disp, max_len=60), styles["small"]),
                    Paragraph(f"{m.weight:.1f}", styles["td"]),
                    Paragraph(status_html, styles["td_bold"]),
                    Paragraph(f"{m.match_score:.1f}", styles["td"]),
                ]
            )

        col_widths = [
            width * 0.44,
            width * 0.21,
            width * 0.08,
            width * 0.19,
            width * 0.08,
        ]
        match_table = Table(
            match_rows, colWidths=col_widths, repeatRows=1, splitByRow=1
        )
        match_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), _BRAND_NAVY),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, _BG_SUBTLE]),
                    ("GRID", (0, 0), (-1, -1), 0.5, _BORDER_LIGHT),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                    ("LEFTPADDING", (0, 0), (-1, -1), 5),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.extend([match_table, Spacer(1, 6)])

    evidence_matches = [
        m for m in report_data.matches if m.status in ("matched", "partially_matched")
    ]
    story.append(Paragraph("6. Supporting CV Evidence", styles["section"]))
    if not evidence_matches:
        story.append(
            Paragraph(
                "No matched or partially matched requirement evidence was recorded.",
                styles["body"],
            )
        )
    else:
        for match in evidence_matches:
            story.append(_render_evidence_card(match, styles, width))

    gap_matches = [
        m
        for m in report_data.matches
        if m.status in ("not_demonstrated", "explicitly_missing")
    ]
    story.append(
        Paragraph("7. Identified Gaps &amp; Missing Evidence", styles["section"])
    )
    if not gap_matches:
        story.append(
            Paragraph(
                "All evaluated requirements have full or partial supporting evidence "
                "in the CV.",
                styles["body"],
            )
        )
    else:
        for match in gap_matches:
            story.append(_render_evidence_card(match, styles, width))


def _append_recommendations_and_methodology(
    story: list[object],
    report_data: PDFReportInput,
    styles: dict[str, ParagraphStyle],
    width: float,
) -> None:
    story.append(
        Paragraph("8. Prioritized CV Tailoring Recommendations", styles["section"])
    )
    sorted_recs = sorted(report_data.recommendations, key=lambda r: r.priority)
    if not sorted_recs:
        story.append(
            Paragraph(
                "No additional recommendations were generated for this analysis.",
                styles["body"],
            )
        )
    else:
        for rec in sorted_recs:
            story.append(_render_recommendation_card(rec, styles, width))

    story.append(
        HRFlowable(width="100%", thickness=0.6, color=_BORDER_LIGHT, spaceBefore=8)
    )
    story.append(
        Paragraph("9. Scoring Methodology &amp; Limitations", styles["section"])
    )
    methodology_points = [
        (
            "<b>Fixed Category Weights (100 Points Total):</b> Required Technical "
            "Skills (30), Relevant Experience (20), Education &amp; Qualifications "
            "(15), Relevant Projects (15), Responsibilities Alignment (10), and "
            "Preferred Skills (10). Missing job categories contribute 0.0 points "
            "and are never redistributed to avoid score inflation."
        ),
        (
            "<b>Deterministic Evidence Scale:</b> Matched = 1.0, Partially Matched = "
            "0.5, Not Demonstrated = 0.0, Explicitly Missing = 0.0. 'Not "
            "Demonstrated' indicates insufficient evidence in the CV rather than "
            "proven absence of skill."
        ),
        (
            "<b>Not Hiring Probability (Important Notice):</b> This compatibility "
            "score measures alignment between text present in the submitted CV and "
            "the defined job requirements. It does <b>not</b> estimate hiring "
            "probability, interview likelihood, or employer-specific criteria."
        ),
        (
            "<b>ATS Readiness Disclaimer:</b> ATS readiness evaluates general "
            "machine-readability signals and does not simulate any proprietary "
            "employer ATS product."
        ),
        (
            f"<b>Traceability:</b> Scoring Version "
            f"{_safe_text(report_data.scoring_version)} &bull; AI Model "
            f"{_safe_text(report_data.model_id)}. Generated strictly from persisted "
            "analysis results."
        ),
    ]
    for pt in methodology_points:
        story.append(Paragraph(f"&bull; {pt}", styles["small"]))
        story.append(Spacer(1, 2.5))


def generate_report_pdf(report_data: PDFReportInput) -> bytes:
    """
    Render a validated CVMatch AI analysis snapshot into PDF bytes using ReportLab.

    Returns raw PDF bytes starting with `%PDF-`. Raises PDFProcessingError if
    rendering fails without leaking filesystem paths or sensitive traces.
    """
    buf = io.BytesIO()
    try:
        doc = SimpleDocTemplate(
            buf,
            pagesize=A4,
            leftMargin=16 * mm,
            rightMargin=16 * mm,
            topMargin=18 * mm,
            bottomMargin=19 * mm,
            title=f"CVMatch AI Report - {report_data.job_title[:80]}",
            author="CVMatch AI",
        )
        styles = _build_styles()
        width = doc.width
        story: list[object] = []

        _append_header_and_summary(story, report_data, styles, width)
        _append_scores_and_ats(story, report_data, styles, width)
        _append_category_breakdown(story, report_data, styles, width)
        _append_requirements_and_evidence(story, report_data, styles, width)
        _append_recommendations_and_methodology(story, report_data, styles, width)

        doc.build(story, onFirstPage=_draw_page_chrome, onLaterPages=_draw_page_chrome)
        pdf_bytes = buf.getvalue()
        if not pdf_bytes.startswith(b"%PDF-"):
            raise PDFProcessingError(
                "Generated PDF output did not contain a valid PDF header."
            )
        return pdf_bytes
    except PDFProcessingError:
        raise
    except Exception as exc:
        raise PDFProcessingError(
            "Unable to render the PDF compatibility report.",
            detail=str(exc),
        ) from exc
    finally:
        buf.close()

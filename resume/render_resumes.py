from __future__ import annotations

import argparse
from dataclasses import dataclass, field
import os
from pathlib import Path
import re
from typing import Iterable, List
from xml.sax.saxutils import escape

from docx import Document
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_ALIGN_VERTICAL
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, StyleSheet1
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


ROOT = Path(__file__).resolve().parent
OUTPUT_DIR = ROOT / "output"
SHARE_DIR = (
    Path(os.environ["JOB_HUNT_SHARE_DIR"]).expanduser()
    if os.environ.get("JOB_HUNT_SHARE_DIR")
    else None
)

SIMHEI_PATH = Path(r"C:\Windows\Fonts\simhei.ttf")
MSYH_PATH = Path(r"C:\Windows\Fonts\msyh.ttc")
SIMSUN_PATH = Path(r"C:\Windows\Fonts\simsun.ttc")
ACCENT = RGBColor(15, 76, 92)
ACCENT_HEX = "#0F4C5C"
TEXT_HEX = "#111827"
MUTED_HEX = "#5B6470"
BODY_EAST_FONT = "宋体"
HEADING_EAST_FONT = "微软雅黑"
PDF_HEADING_FONT = "MSYH"
PDF_BODY_FONT = "SimSunTTC"
PDF_HEADING_FONT_EN = "Helvetica-Bold"
PDF_BODY_FONT_EN = "Helvetica"
WORD_JOINER = "\u2060"
BULLET_MARK = "•"
PROTECTED_PHRASES = (
    "AI-movie",
    "AIGC",
    "AI视频",
    "AI影视",
    "AI短剧",
    "AI漫剧",
    "工作流",
    "能力封装",
    "内容策划",
    "内容生产",
    "视频制作",
    "项目制片",
    "脚本拆解",
    "分镜",
    "镜头语言",
    "素材组织",
    "用户研究",
    "数据分析",
    "流程提效",
    "手机交付",
)


@dataclass
class Entry:
    title: str
    subtitle: str = ""
    date: str = ""
    bullets: List[str] = field(default_factory=list)


@dataclass
class Section:
    title: str
    paragraphs: List[str] = field(default_factory=list)
    bullets: List[str] = field(default_factory=list)
    entries: List[Entry] = field(default_factory=list)


@dataclass
class Resume:
    source_path: Path
    name: str
    headline: str
    contact: str
    sections: List[Section]

    @property
    def slug(self) -> str:
        if self.source_path.parent == ROOT:
            return self.source_path.stem
        parent = safe_filename(self.source_path.parent.name)
        return f"{parent}-{self.source_path.stem}"


def parse_markdown(path: Path) -> Resume:
    lines = path.read_text(encoding="utf-8").splitlines()
    if len(lines) < 3 or not lines[0].startswith("# "):
        raise ValueError(f"Unexpected resume format: {path}")

    name = lines[0][2:].strip()
    headline = lines[1].strip()
    contact = lines[2].strip()

    idx = 3
    sections: List[Section] = []
    current_section: Section | None = None
    current_entry: Entry | None = None

    while idx < len(lines):
        stripped = lines[idx].strip()
        idx += 1

        if not stripped:
            continue

        if stripped.startswith("## "):
            current_section = Section(title=stripped[3:].strip())
            sections.append(current_section)
            current_entry = None
            continue

        if current_section is None:
            continue

        if stripped.startswith("**") and stripped.endswith("**"):
            text = stripped[2:-2].strip()
            title, subtitle = split_entry_heading(text)
            current_entry = Entry(title=title, subtitle=subtitle)
            current_section.entries.append(current_entry)
            continue

        if current_entry and is_date_line(stripped):
            current_entry.date = stripped
            continue

        if stripped.startswith("- "):
            bullet = stripped[2:].strip()
            if current_entry:
                current_entry.bullets.append(bullet)
            else:
                current_section.bullets.append(bullet)
            continue

        current_entry = None
        current_section.paragraphs.append(stripped)

    return Resume(
        source_path=path,
        name=name,
        headline=headline,
        contact=contact,
        sections=sections,
    )


def split_entry_heading(text: str) -> tuple[str, str]:
    for separator in ("｜", " | ", "|"):
        if separator in text:
            left, right = text.split(separator, 1)
            return left.strip(), right.strip()
    return text, ""


def is_date_line(text: str) -> bool:
    patterns = (
        r"^\d{4}\.\d{2}-\d{4}\.\d{2}$",
        r"^\d{4}\.\d{2}$",
        r"^\d{4}-\d{4}$",
        r"^\d{4}\.\d{2}-至今$",
        r"^\d{4}-至今$",
    )
    return any(re.match(pattern, text) for pattern in patterns)


def safe_filename(text: str) -> str:
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "-", text).strip().strip(".")
    return cleaned or "resume"


def contains_cjk(text: str) -> bool:
    return any("\u4e00" <= char <= "\u9fff" for char in text)


def resume_prefers_cjk_pdf(resume: Resume) -> bool:
    parts = [resume.name, resume.headline, resume.contact]
    for section in resume.sections:
        parts.append(section.title)
        parts.extend(section.paragraphs)
        parts.extend(section.bullets)
        for entry in section.entries:
            parts.extend((entry.title, entry.subtitle, entry.date))
            parts.extend(entry.bullets)
    return contains_cjk(" ".join(part for part in parts if part))


def ensure_docx_styles(document: Document) -> None:
    normal = document.styles["Normal"]
    normal.font.name = "Calibri"
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), BODY_EAST_FONT)
    normal.font.size = Pt(10.2)

    if "Resume Section" not in document.styles:
        style = document.styles.add_style("Resume Section", WD_STYLE_TYPE.PARAGRAPH)
        style.base_style = document.styles["Normal"]
        style.font.name = "Calibri"
        style._element.rPr.rFonts.set(qn("w:eastAsia"), HEADING_EAST_FONT)
        style.font.bold = True
        style.font.size = Pt(11.0)


def apply_run_font(
    run,
    *,
    size: float,
    bold: bool = False,
    color: RGBColor | None = None,
    west_font: str = "Calibri",
    east_font: str = BODY_EAST_FONT,
) -> None:
    run.bold = bold
    run.font.size = Pt(size)
    run.font.name = west_font
    run._element.rPr.rFonts.set(qn("w:eastAsia"), east_font)
    if color:
        run.font.color.rgb = color


def clear_table_borders(table) -> None:
    for row in table.rows:
        for cell in row.cells:
            tc_pr = cell._tc.get_or_add_tcPr()
            borders = tc_pr.first_child_found_in("w:tcBorders")
            if borders is None:
                borders = OxmlElement("w:tcBorders")
                tc_pr.append(borders)
            for side in ("top", "left", "bottom", "right", "insideH", "insideV"):
                element = borders.find(qn(f"w:{side}"))
                if element is None:
                    element = OxmlElement(f"w:{side}")
                    borders.append(element)
                element.set(qn("w:val"), "nil")


def set_paragraph_bottom_border(paragraph, color: str = "0F4C5C") -> None:
    p_pr = paragraph._p.get_or_add_pPr()
    p_bdr = p_pr.first_child_found_in("w:pBdr")
    if p_bdr is None:
        p_bdr = OxmlElement("w:pBdr")
        p_pr.append(p_bdr)

    bottom = p_bdr.find(qn("w:bottom"))
    if bottom is None:
        bottom = OxmlElement("w:bottom")
        p_bdr.append(bottom)

    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "8")
    bottom.set(qn("w:space"), "1")
    bottom.set(qn("w:color"), color)


def add_labeled_paragraph(
    container,
    text: str,
    *,
    size: float = 10.3,
    color: RGBColor | None = None,
    bold_label: bool = True,
    align=WD_ALIGN_PARAGRAPH.LEFT,
    spacing_after: float = 3,
):
    paragraph = container.add_paragraph()
    paragraph.alignment = align
    paragraph.paragraph_format.space_after = Pt(spacing_after)
    paragraph.paragraph_format.line_spacing = 1.13
    paragraph.paragraph_format.keep_together = True

    label, body = split_label(text)
    if label and bold_label:
        run = paragraph.add_run(protect_compound_phrases(label))
        apply_run_font(run, size=size, bold=True, color=color or RGBColor(17, 24, 39))
        body_run = paragraph.add_run(protect_compound_phrases(body))
        apply_run_font(body_run, size=size, color=color)
    else:
        run = paragraph.add_run(protect_compound_phrases(text))
        apply_run_font(run, size=size, color=color)

    return paragraph


def add_bullet_paragraph(
    container,
    text: str,
    *,
    size: float = 10.0,
    color: RGBColor | None = None,
    spacing_after: float = 1.2,
):
    paragraph = container.add_paragraph()
    paragraph.paragraph_format.left_indent = Cm(0.34)
    paragraph.paragraph_format.first_line_indent = Cm(-0.18)
    paragraph.paragraph_format.space_after = Pt(spacing_after)
    paragraph.paragraph_format.line_spacing = 1.13
    paragraph.paragraph_format.keep_together = True

    bullet = paragraph.add_run(f"{BULLET_MARK} ")
    apply_run_font(bullet, size=size, bold=True, color=ACCENT)

    body = paragraph.add_run(protect_compound_phrases(text))
    apply_run_font(body, size=size, color=color)
    return paragraph


def split_label(text: str) -> tuple[str, str]:
    match = re.match(r"^([^：:]{1,14}[：:])\s*(.+)$", text)
    if not match:
        return "", text
    return match.group(1), match.group(2)


def split_contact_lines(contact: str) -> List[str]:
    return [part.strip() for part in contact.split("|") if part.strip()]


def protect_compound_phrases(text: str) -> str:
    protected = text
    for phrase in sorted(PROTECTED_PHRASES, key=len, reverse=True):
        protected = protected.replace(phrase, WORD_JOINER.join(phrase))
    return protected


def protect_pdf_fragment(text: str) -> str:
    safe = escape(text)
    for phrase in sorted(PROTECTED_PHRASES, key=len, reverse=True):
        escaped_phrase = escape(phrase)
        safe = safe.replace(escaped_phrase, f"<nobr>{escaped_phrase}</nobr>")
    return safe


def add_entry_header(document: Document, entry: Entry) -> None:
    header_p = document.add_paragraph()
    header_p.paragraph_format.space_after = Pt(0.4)
    header_p.paragraph_format.keep_with_next = True
    header_p.paragraph_format.tab_stops.add_tab_stop(Cm(18.05), WD_TAB_ALIGNMENT.RIGHT)

    title_run = header_p.add_run(protect_compound_phrases(entry.title))
    apply_run_font(
        title_run,
        size=10.8,
        bold=True,
        color=RGBColor(17, 24, 39),
        east_font=HEADING_EAST_FONT,
    )

    if entry.date:
        header_p.add_run("\t")
        date_run = header_p.add_run(entry.date)
        apply_run_font(date_run, size=9.0, color=RGBColor(91, 100, 112))

    if entry.subtitle:
        subtitle_p = document.add_paragraph()
        subtitle_p.paragraph_format.space_after = Pt(0.7)
        subtitle_p.paragraph_format.keep_with_next = True
        subtitle_run = subtitle_p.add_run(protect_compound_phrases(entry.subtitle))
        apply_run_font(subtitle_run, size=9.0, color=RGBColor(91, 100, 112))


def render_docx(resume: Resume, target: Path) -> None:
    document = Document()
    section = document.sections[0]
    section.page_width = Cm(21)
    section.page_height = Cm(29.7)
    section.top_margin = Cm(1.0)
    section.bottom_margin = Cm(1.0)
    section.left_margin = Cm(1.2)
    section.right_margin = Cm(1.2)
    ensure_docx_styles(document)

    header = document.add_table(rows=1, cols=2)
    header.autofit = False
    header.columns[0].width = Cm(12.8)
    header.columns[1].width = Cm(5.2)
    clear_table_borders(header)

    left, right = header.rows[0].cells
    left.vertical_alignment = WD_ALIGN_VERTICAL.TOP
    right.vertical_alignment = WD_ALIGN_VERTICAL.TOP

    name_p = left.paragraphs[0]
    name_p.paragraph_format.space_after = Pt(1)
    name_run = name_p.add_run(resume.name)
    apply_run_font(
        name_run,
        size=19.5,
        bold=True,
        color=RGBColor(17, 24, 39),
        east_font=HEADING_EAST_FONT,
    )

    headline_p = left.add_paragraph()
    headline_p.paragraph_format.space_after = Pt(0.2)
    headline_run = headline_p.add_run(protect_compound_phrases(resume.headline))
    apply_run_font(headline_run, size=10.6, color=ACCENT, east_font=HEADING_EAST_FONT)

    for index, line in enumerate(split_contact_lines(resume.contact)):
        contact_p = right.paragraphs[0] if index == 0 else right.add_paragraph()
        contact_p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        contact_p.paragraph_format.space_after = Pt(0.5)
        contact_run = contact_p.add_run(protect_compound_phrases(line))
        apply_run_font(contact_run, size=9.1, color=RGBColor(91, 100, 112))

    spacer = document.add_paragraph()
    spacer.paragraph_format.space_after = Pt(1)

    for section_data in resume.sections:
        section_p = document.add_paragraph(style="Resume Section")
        section_p.paragraph_format.space_before = Pt(4.2)
        section_p.paragraph_format.space_after = Pt(2.3)
        section_p.paragraph_format.keep_with_next = True
        set_paragraph_bottom_border(section_p, "0F4C5C")
        section_run = section_p.add_run(section_data.title)
        apply_run_font(
            section_run,
            size=10.7,
            bold=True,
            color=ACCENT,
            east_font=HEADING_EAST_FONT,
        )

        for para_text in section_data.paragraphs:
            add_labeled_paragraph(document, para_text, size=10.1, spacing_after=1.6)

        for bullet_text in section_data.bullets:
            add_bullet_paragraph(document, bullet_text, size=10.0, spacing_after=1.0)

        for entry in section_data.entries:
            add_entry_header(document, entry)

            for bullet in entry.bullets:
                add_bullet_paragraph(document, bullet, size=9.9, spacing_after=0.9)

            document.add_paragraph().paragraph_format.space_after = Pt(1.2)

    document.save(target)


def build_pdf_styles(resume: Resume) -> StyleSheet1:
    cjk_mode = resume_prefers_cjk_pdf(resume)
    if cjk_mode:
        pdfmetrics.registerFont(TTFont(PDF_HEADING_FONT, str(MSYH_PATH)))
        pdfmetrics.registerFont(TTFont(PDF_BODY_FONT, str(SIMSUN_PATH)))
        heading_font = PDF_HEADING_FONT
        body_font = PDF_BODY_FONT
        wrap_mode = "CJK"
    else:
        heading_font = PDF_HEADING_FONT_EN
        body_font = PDF_BODY_FONT_EN
        wrap_mode = "LTR"

    styles = StyleSheet1()
    styles.add(
        ParagraphStyle(
            name="Name",
            fontName=heading_font,
            fontSize=19.4,
            leading=23.2,
            alignment=TA_LEFT,
            textColor=colors.HexColor(TEXT_HEX),
            spaceAfter=1.4,
            wordWrap=wrap_mode,
        )
    )
    styles.add(
        ParagraphStyle(
            name="Headline",
            fontName=heading_font,
            fontSize=11.1,
            leading=13.8,
            alignment=TA_LEFT,
            textColor=colors.HexColor(ACCENT_HEX),
            spaceAfter=0.8,
            wordWrap=wrap_mode,
        )
    )
    styles.add(
        ParagraphStyle(
            name="Contact",
            fontName=body_font,
            fontSize=9.3,
            leading=11.6,
            alignment=TA_RIGHT,
            textColor=colors.HexColor(MUTED_HEX),
            spaceAfter=1.2,
            wordWrap=wrap_mode,
        )
    )
    styles.add(
        ParagraphStyle(
            name="Section",
            fontName=heading_font,
            fontSize=10.9,
            leading=13.3,
            alignment=TA_LEFT,
            textColor=colors.HexColor(ACCENT_HEX),
            spaceAfter=0.4,
            wordWrap=wrap_mode,
        )
    )
    styles.add(
        ParagraphStyle(
            name="Body",
            fontName=body_font,
            fontSize=10.0,
            leading=14.0,
            alignment=TA_LEFT,
            textColor=colors.HexColor(TEXT_HEX),
            spaceAfter=2.6,
            wordWrap=wrap_mode,
        )
    )
    styles.add(
        ParagraphStyle(
            name="BulletMark",
            fontName=heading_font,
            fontSize=9.0,
            leading=12.8,
            alignment=TA_LEFT,
            textColor=colors.HexColor(ACCENT_HEX),
        )
    )
    styles.add(
        ParagraphStyle(
            name="BulletText",
            fontName=body_font,
            fontSize=9.8,
            leading=13.6,
            textColor=colors.HexColor(TEXT_HEX),
            wordWrap=wrap_mode,
        )
    )
    styles.add(
        ParagraphStyle(
            name="EntryTitle",
            fontName=heading_font,
            fontSize=10.5,
            leading=12.9,
            alignment=TA_LEFT,
            textColor=colors.HexColor(TEXT_HEX),
            wordWrap=wrap_mode,
        )
    )
    styles.add(
        ParagraphStyle(
            name="EntrySubtitle",
            fontName=body_font,
            fontSize=9.2,
            leading=11.6,
            alignment=TA_LEFT,
            textColor=colors.HexColor(MUTED_HEX),
            spaceAfter=1.2,
            wordWrap=wrap_mode,
        )
    )
    styles.add(
        ParagraphStyle(
            name="Date",
            fontName=body_font,
            fontSize=9.1,
            leading=11.3,
            alignment=TA_RIGHT,
            textColor=colors.HexColor(MUTED_HEX),
            wordWrap=wrap_mode,
        )
    )
    return styles


def render_pdf(resume: Resume, target: Path) -> None:
    styles = build_pdf_styles(resume)
    doc = SimpleDocTemplate(
        str(target),
        pagesize=A4,
        leftMargin=13.5 * mm,
        rightMargin=13.5 * mm,
        topMargin=12 * mm,
        bottomMargin=12 * mm,
        title=f"{resume.name} - {resume.headline}",
    )

    flow = []
    right_col_width = 55 * mm
    left_col_width = doc.width - right_col_width

    header_table = Table(
        [[build_pdf_header_left(resume, styles), build_pdf_header_right(resume, styles)]],
        colWidths=[left_col_width, right_col_width],
    )
    header_table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                ("BOX", (0, 0), (-1, -1), 0, colors.white),
                ("INNERGRID", (0, 0), (-1, -1), 0, colors.white),
            ]
        )
    )
    flow.append(header_table)
    flow.append(Spacer(1, 5.5))

    for section_data in resume.sections:
        flow.append(build_pdf_section_title(section_data.title, styles, doc.width))
        flow.append(Spacer(1, 3.2))

        for para_text in section_data.paragraphs:
            flow.append(Paragraph(format_pdf_text(para_text), styles["Body"]))

        if section_data.bullets:
            flow.extend(build_pdf_bullets(section_data.bullets, styles, doc.width))
            flow.append(Spacer(1, 2.0))

        for entry in section_data.entries:
            flow.append(build_pdf_entry_header(entry, styles, doc.width))
            if entry.subtitle:
                flow.append(Paragraph(protect_pdf_fragment(entry.subtitle), styles["EntrySubtitle"]))
            if entry.bullets:
                flow.extend(build_pdf_bullets(entry.bullets, styles, doc.width))
            flow.append(Spacer(1, 4.2))

    doc.build(flow)


def build_pdf_header_left(resume: Resume, styles: StyleSheet1) -> List[Paragraph]:
    return [
        Paragraph(protect_pdf_fragment(resume.name), styles["Name"]),
        Paragraph(protect_pdf_fragment(resume.headline), styles["Headline"]),
    ]


def build_pdf_header_right(resume: Resume, styles: StyleSheet1) -> List[Paragraph]:
    return [
        Paragraph(protect_pdf_fragment(line), styles["Contact"])
        for line in split_contact_lines(resume.contact)
    ]


def build_pdf_section_title(title: str, styles: StyleSheet1, content_width: float) -> Table:
    table = Table([[Paragraph(protect_pdf_fragment(title), styles["Section"])]], colWidths=[content_width])
    table.setStyle(
        TableStyle(
            [
                ("LINEBELOW", (0, 0), (-1, -1), 1, colors.HexColor(ACCENT_HEX)),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 1.0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2.2),
                ("BOX", (0, 0), (-1, -1), 0, colors.white),
            ]
        )
    )
    return table


def build_pdf_entry_header(entry: Entry, styles: StyleSheet1, content_width: float) -> Table:
    date_width = 36 * mm
    table = Table(
        [[Paragraph(protect_pdf_fragment(entry.title), styles["EntryTitle"]), Paragraph(protect_pdf_fragment(entry.date), styles["Date"])]],
        colWidths=[content_width - date_width, date_width],
    )
    table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                ("BOX", (0, 0), (-1, -1), 0, colors.white),
                ("INNERGRID", (0, 0), (-1, -1), 0, colors.white),
            ]
        )
    )
    return table


def build_pdf_bullets(items: Iterable[str], styles: StyleSheet1, content_width: float) -> List:
    blocks: List = []
    bullet_width = 5 * mm
    for item in items:
        table = Table(
            [[Paragraph(BULLET_MARK, styles["BulletMark"]), Paragraph(format_pdf_text(item), styles["BulletText"])]],
            colWidths=[bullet_width, content_width - bullet_width],
        )
        table.setStyle(
            TableStyle(
                [
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 0),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                    ("TOPPADDING", (0, 0), (-1, -1), 0),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                    ("BOX", (0, 0), (-1, -1), 0, colors.white),
                    ("INNERGRID", (0, 0), (-1, -1), 0, colors.white),
                ]
            )
        )
        blocks.append(table)
        blocks.append(Spacer(1, 1.6))

    if blocks:
        blocks.pop()
    return blocks


def format_pdf_text(text: str) -> str:
    label, body = split_label(text)
    if label:
        return f"<b>{protect_pdf_fragment(label)}</b>{protect_pdf_fragment(body)}"
    return protect_pdf_fragment(text)


def export_resume(resume: Resume) -> List[Path]:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    outputs: List[Path] = []
    target_dirs = [OUTPUT_DIR]
    if SHARE_DIR is not None:
        SHARE_DIR.mkdir(parents=True, exist_ok=True)
        target_dirs.append(SHARE_DIR)

    for base_dir in target_dirs:
        docx_path = base_dir / f"{resume.slug}.docx"
        pdf_path = base_dir / f"{resume.slug}.pdf"
        render_docx(resume, docx_path)
        render_pdf(resume, pdf_path)
        outputs.extend([docx_path, pdf_path])
    return outputs


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Render resume markdown files to DOCX and PDF.")
    parser.add_argument("sources", nargs="*", help="Resume markdown files to render.")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    sources = (
        [Path(source).resolve() for source in args.sources]
        if args.sources
        else [
            ROOT / "resume-v1-content-ops-cn.md",
            ROOT / "resume-v2-ai-data-cn.md",
        ]
    )
    generated: List[Path] = []
    for source in sources:
        resume = parse_markdown(source)
        generated.extend(export_resume(resume))

    print("Generated files:")
    for path in generated:
        print(path)


if __name__ == "__main__":
    main()

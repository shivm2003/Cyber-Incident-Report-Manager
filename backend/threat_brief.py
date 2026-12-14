import os
import json
import re
import tempfile
from datetime import datetime
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls

from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT

# ============================================================================
# 1. SHORT CONCISE CHATGPT PROMPT
# ============================================================================

def build_chatgpt_prompt(incident_title: str, incident_description: str, crawled_content: str, source_link: str = "") -> str:
    """Builds a short, concise, and focused prompt for ChatGPT.
    Outputs the compact executive schema including Modus Operandi.
    """
    clean_desc = (incident_description or "").strip()
    clean_crawl = (crawled_content or "").strip()
    context = clean_crawl[:1400] if clean_crawl else clean_desc[:800]

    prompt = f"""You are a Principal Cyber Threat Intelligence Analyst. Analyze the incident below and output ONLY valid JSON.
STRICT RULES:
- Output ONLY valid JSON inside a ```json ... ``` codeblock. No commentary.
- Be concise, direct, and factual (1-2 sentences per field).
- MUST include the threat actor's Modus Operandi (tactics, tooling, intrusion path).

INCIDENT: {incident_title}
SOURCE LINK: {source_link or 'N/A'}
CONTEXT:
{context}

FILL THIS COMPACT JSON SCHEMA:
{{
  "incident_title": "{incident_title}",
  "target_entity": "Target organization name",
  "attack_type": "Data Breach | Ransomware | Phishing | Supply Chain | Exploit",
  "severity": "Critical | High | Medium | Low",
  "classification": "Internal: Confidential",
  "official_report": "Concise executive assessment of the breach scope and status.",
  "modus_operandi": "Detailed threat actor modus operandi: access vector, tooling, lateral movement, extraction and exfiltration tactics.",
  "root_cause": "Primary root cause vulnerability, exposed API, or credential compromise.",
  "technical_analysis": "Key forensic indicators, file types, schemas, and system components involved.",
  "breach_process": [
    "Step 1: Initial compromise or access vector",
    "Step 2: Unauthorized extraction or lateral action",
    "Step 3: Forum listing or public disclosure"
  ],
  "data_involved": "Specific data fields and document types exposed",
  "data_classification": "PII / Restricted / Financial / Internal",
  "affected_customers": "Number of records or customers affected",
  "impact_matrix": {{
    "business_impact": "Impact on business operations and brand reputation",
    "financial_impact": "Financial and regulatory compliance risk",
    "operational_impact": "Impact on internal infrastructure and partner systems"
  }},
  "recommended_actions": [
    {{"action": "Immediate mitigation action", "priority": "High"}},
    {{"action": "System hardening or credential reset", "priority": "High"}},
    {{"action": "Monitoring and threat watch", "priority": "Medium"}}
  ]
}}"""
    return prompt


# ============================================================================
# 2. PARSING & NORMALIZATION
# ============================================================================

def parse_and_validate_brief(raw_text: str) -> dict:
    """Extracts JSON from ChatGPT output and normalizes defaults."""
    if isinstance(raw_text, dict):
        return _normalize_brief(raw_text)

    text = raw_text.strip()
    
    # Try direct parse
    try:
        return _normalize_brief(json.loads(text))
    except Exception:
        pass

    # Extract ```json ... ``` block
    json_match = re.search(r'```(?:json)?\s*([\s\S]*?)\s*```', text)
    if json_match:
        try:
            return _normalize_brief(json.loads(json_match.group(1).strip()))
        except Exception:
            pass

    # Extract first { to last }
    first_brace = text.find('{')
    last_brace = text.rfind('}')
    if first_brace != -1 and last_brace > first_brace:
        try:
            return _normalize_brief(json.loads(text[first_brace:last_brace+1]))
        except Exception:
            pass

    raise ValueError("Could not parse valid JSON from ChatGPT response.")


def _normalize_brief(data: dict) -> dict:
    """Ensures all standard concise keys exist."""
    d = data.copy()
    
    # Handle legacy document_header if someone passes old structure
    title = d.get("incident_title") or d.get("document_header", {}).get("title", "Cyber Incident Brief")
    entity = d.get("target_entity") or d.get("incident_snapshot", {}).get("affected_entity", "Target Entity")
    
    matrix = d.get("impact_matrix", {})
    if not isinstance(matrix, dict): matrix = {}

    # Modus operandi extraction
    mo = d.get("modus_operandi") or d.get("breach_method")
    if not mo:
        # Check old attack_vector callout
        mo = d.get("attack_vector_and_modus_operandi", {}).get("callout", "Threat actor modus operandi under forensic investigation.")

    # Process extraction
    proc = d.get("breach_process", [])
    if isinstance(proc, str):
        try:
            proc = json.loads(proc)
        except Exception:
            proc = [proc]
    if not isinstance(proc, list) or len(proc) == 0:
        # Fallback to timeline
        tl = d.get("timeline", [])
        if tl and isinstance(tl, list):
            proc = [f"{t.get('date', '')}: {t.get('event', '')}" for t in tl if isinstance(t, dict)]
        else:
            proc = [
                "Initial intrusion vector detected.",
                "Data extraction under investigation.",
                "Containment and disclosure executed."
            ]

    # Actions extraction
    actions = d.get("recommended_actions", [])
    if not isinstance(actions, list) or len(actions) == 0:
        actions = [
            {"action": "Audit third-party access logs and revoke unverified API keys.", "priority": "High"},
            {"action": "Enforce MFA and monitor anomalous credential sign-ins.", "priority": "High"},
            {"action": "Activate dark-web monitoring for brand and domain mentions.", "priority": "Medium"}
        ]

    normalized = {
        "incident_title": title,
        "target_entity": entity,
        "attack_type": d.get("attack_type") or "Data Exposure / Unauthorized Access",
        "severity": (d.get("severity") or "High").upper(),
        "classification": d.get("classification") or "Internal: Confidential",
        "report_date": d.get("report_date") or datetime.now().strftime("%d %B %Y"),
        "official_report": d.get("official_report") or d.get("executive_summary", {}).get("bottom_line", "Incident assessment in progress."),
        "modus_operandi": mo,
        "root_cause": d.get("root_cause") or "Vulnerability exploitation or stolen credentials.",
        "technical_analysis": d.get("technical_analysis") or "Reviewing indicators of compromise and affected schemas.",
        "breach_process": proc,
        "data_involved": d.get("data_involved") or "Identity and customer records under assessment.",
        "data_classification": d.get("data_classification") or "PII / Restricted",
        "affected_customers": d.get("affected_customers") or d.get("incident_snapshot", {}).get("identified_so_far", "Assessment ongoing"),
        "impact_matrix": {
            "business_impact": matrix.get("business_impact") or "Operational continuity maintained; brand impact under review.",
            "financial_impact": matrix.get("financial_impact") or "Compliance and regulatory exposure under evaluation.",
            "operational_impact": matrix.get("operational_impact") or "System isolation and auditing in progress."
        },
        "recommended_actions": actions
    }
    return normalized


# ============================================================================
# 3. COMPACT EXECUTIVE WORD (.DOCX) GENERATOR (1-2 Pages)
# ============================================================================

def _set_cell_shading(cell, color_hex: str):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{color_hex}"/>')
    tcPr.append(shd)

def _set_cell_borders(cell, top="single", bottom="single", left="single", right="single", sz="4", color="D3D3D3"):
    tcPr = cell._tc.get_or_add_tcPr()
    borders = parse_xml(f'''
        <w:tcBorders {nsdecls("w")}>
            <w:top w:val="{top}" w:sz="{sz}" w:space="0" w:color="{color}"/>
            <w:left w:val="{left}" w:sz="{sz}" w:space="0" w:color="{color}"/>
            <w:bottom w:val="{bottom}" w:sz="{sz}" w:space="0" w:color="{color}"/>
            <w:right w:val="{right}" w:sz="{sz}" w:space="0" w:color="{color}"/>
        </w:tcBorders>
    ''')
    tcPr.append(borders)

def _set_cell_margins(cell, top=80, bottom=80, left=120, right=120):
    tcPr = cell._tc.get_or_add_tcPr()
    mar = parse_xml(f'''
        <w:tcMar {nsdecls("w")}>
            <w:top w:w="{top}" w:type="dxa"/>
            <w:bottom w:w="{bottom}" w:type="dxa"/>
            <w:left w:w="{left}" w:type="dxa"/>
            <w:right w:w="{right}" w:type="dxa"/>
        </w:tcMar>
    ''')
    tcPr.append(mar)


def generate_threat_intel_docx(brief_data: dict, output_path: str):
    """Generates a compact, executive 1-to-2 page Cyber Incident Threat Brief."""
    b = _normalize_brief(brief_data)
    doc = docx.Document()
    
    # Page Margins (0.65 in / 47pt for sleek executive brief)
    section = doc.sections[0]
    section.top_margin = Pt(45)
    section.bottom_margin = Pt(45)
    section.left_margin = Pt(50)
    section.right_margin = Pt(50)

    # Base Font
    style_normal = doc.styles['Normal']
    font_normal = style_normal.font
    font_normal.name = 'Calibri'
    font_normal.size = Pt(10)
    font_normal.color.rgb = RGBColor(0x33, 0x33, 0x33)

    NAVY = RGBColor(0x1F, 0x38, 0x64)
    GRAY = RGBColor(0x64, 0x74, 0x8B)
    WHITE = RGBColor(0xFF, 0xFF, 0xFF)
    HEX_NAVY = "1F3864"
    HEX_LIGHT_BLUE = "EEF2F8"
    HEX_CALLOUT = "F8FAFC"
    HEX_AMBER_CALLOUT = "FFFBEB"

    # Helpers
    def add_h1(text):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(10)
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.keep_with_next = True
        run = p.add_run(text)
        run.bold = True
        run.font.name = 'Calibri'
        run.font.size = Pt(11.5)
        run.font.color.rgb = NAVY
        return p

    # --- 1. HEADER SECTION ---
    p_label = doc.add_paragraph()
    p_label.paragraph_format.space_after = Pt(2)
    r_lbl = p_label.add_run("CYBER THREAT INTELLIGENCE BRIEF • EXECUTIVE SUMMARY")
    r_lbl.bold = True
    r_lbl.font.size = Pt(9)
    r_lbl.font.color.rgb = GRAY

    p_title = doc.add_paragraph()
    p_title.paragraph_format.space_before = Pt(0)
    p_title.paragraph_format.space_after = Pt(6)
    r_title = p_title.add_run(b["incident_title"])
    r_title.bold = True
    r_title.font.size = Pt(18)
    r_title.font.color.rgb = NAVY

    # Metadata Grid (2 rows x 4 cols)
    meta_tbl = doc.add_table(rows=2, cols=4)
    meta_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    widths = [Inches(1.2), Inches(2.3), Inches(1.2), Inches(2.3)]
    
    sev = b["severity"]
    meta_data = [
        [("Target Entity", b["target_entity"]), ("Severity", sev)],
        [("Attack Type", b["attack_type"]), ("Report Date", b["report_date"])]
    ]
    for r_idx, row_pairs in enumerate(meta_data):
        c_offset = 0
        for k, v in row_pairs:
            c_label = meta_tbl.cell(r_idx, c_offset)
            c_val = meta_tbl.cell(r_idx, c_offset + 1)
            c_label.width = widths[c_offset]
            c_val.width = widths[c_offset + 1]
            
            _set_cell_shading(c_label, HEX_LIGHT_BLUE)
            _set_cell_borders(c_label)
            _set_cell_borders(c_val)
            _set_cell_margins(c_label, top=60, bottom=60, left=80, right=80)
            _set_cell_margins(c_val, top=60, bottom=60, left=80, right=80)
            
            p_k = c_label.paragraphs[0]
            run_k = p_k.add_run(k)
            run_k.bold = True
            run_k.font.size = Pt(9)
            
            p_v = c_val.paragraphs[0]
            run_v = p_v.add_run(str(v))
            run_v.font.size = Pt(9.5)
            if k == "Severity":
                run_v.bold = True
                if sev in ["CRITICAL", "HIGH"]:
                    run_v.font.color.rgb = RGBColor(0xDC, 0x26, 0x26)
            c_offset += 2

    doc.add_paragraph().paragraph_format.space_after = Pt(2)

    # --- 2. EXECUTIVE ASSESSMENT ---
    add_h1("1. Executive Assessment")
    callout_tbl = doc.add_table(rows=1, cols=1)
    callout_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    c_exec = callout_tbl.cell(0, 0)
    c_exec.width = Inches(7.0)
    _set_cell_shading(c_exec, HEX_AMBER_CALLOUT)
    _set_cell_borders(c_exec, color="F59E0B", sz="6")
    _set_cell_margins(c_exec, top=100, bottom=100, left=140, right=140)
    p_ex = c_exec.paragraphs[0]
    p_ex.paragraph_format.line_spacing = 1.15
    r_ex_lead = p_ex.add_run("Bottom Line: ")
    r_ex_lead.bold = True
    r_ex_lead.font.color.rgb = RGBColor(0x92, 0x40, 0x0E)
    r_ex = p_ex.add_run(b["official_report"])
    r_ex.font.size = Pt(10)

    # --- 3. MODUS OPERANDI (ATTACK METHODOLOGY) ---
    add_h1("2. Modus Operandi & Threat Actor Tactics")
    mo_tbl = doc.add_table(rows=1, cols=1)
    mo_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    c_mo = mo_tbl.cell(0, 0)
    c_mo.width = Inches(7.0)
    _set_cell_shading(c_mo, HEX_LIGHT_BLUE)
    _set_cell_borders(c_mo, color="1F3864", sz="6")
    _set_cell_margins(c_mo, top=100, bottom=100, left=140, right=140)
    p_mo = c_mo.paragraphs[0]
    p_mo.paragraph_format.line_spacing = 1.15
    r_mo_lead = p_mo.add_run("Attacker Methodology: ")
    r_mo_lead.bold = True
    r_mo_lead.font.color.rgb = NAVY
    r_mo = p_mo.add_run(b["modus_operandi"])
    r_mo.font.size = Pt(10)

    # --- 4. ROOT CAUSE & TECHNICAL FORENSICS ---
    add_h1("3. Root Cause & Technical Forensic Analysis")
    tech_p = doc.add_paragraph()
    tech_p.paragraph_format.space_after = Pt(2)
    r_rc_lbl = tech_p.add_run("Root Cause Vulnerability: ")
    r_rc_lbl.bold = True
    tech_p.add_run(b["root_cause"])
    
    tech_p2 = doc.add_paragraph()
    tech_p2.paragraph_format.space_after = Pt(4)
    r_tech_lbl = tech_p2.add_run("Forensic Evidence: ")
    r_tech_lbl.bold = True
    tech_p2.add_run(b["technical_analysis"])

    # --- 5. CHRONOLOGICAL BREACH FLOW ---
    add_h1("4. Chronological Breach Flow")
    for idx, step in enumerate(b["breach_process"]):
        p_step = doc.add_paragraph(style='List Paragraph')
        p_step.paragraph_format.space_before = Pt(1)
        p_step.paragraph_format.space_after = Pt(2)
        r_num = p_step.add_run(f"Step {idx+1}: ")
        r_num.bold = True
        r_num.font.color.rgb = NAVY
        p_step.add_run(step.replace(f"Step {idx+1}:", "").strip())

    # --- 6. IMPACT & EXPOSURE SCOPE ---
    add_h1("5. C-Suite Impact & Exposure Scope")
    imp_tbl = doc.add_table(rows=2, cols=2)
    imp_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    imp_widths = [Inches(3.5), Inches(3.5)]
    im = b["impact_matrix"]
    imp_cells = [
        ("Business & Reputation Impact", im.get("business_impact", "")),
        ("Financial & Regulatory Risk", im.get("financial_impact", "")),
        ("Operational & Systems Impact", im.get("operational_impact", "")),
        ("Exfiltrated Data & Classification", f"{b['data_involved']} ({b['data_classification']})")
    ]
    for idx, (label, val) in enumerate(imp_cells):
        r_i = idx // 2
        c_i = idx % 2
        cell = imp_tbl.cell(r_i, c_i)
        cell.width = imp_widths[c_i]
        _set_cell_borders(cell)
        _set_cell_margins(cell, top=70, bottom=70, left=100, right=100)
        p = cell.paragraphs[0]
        p.paragraph_format.line_spacing = 1.1
        r_l = p.add_run(f"{label}\n")
        r_l.bold = True
        r_l.font.size = Pt(9)
        r_l.font.color.rgb = NAVY
        r_v = p.add_run(val)
        r_v.font.size = Pt(9.5)

    # --- 7. RECOMMENDED ACTIONS ---
    add_h1("6. Recommended Actions")
    act_tbl = doc.add_table(rows=len(b["recommended_actions"]) + 1, cols=3)
    act_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    act_widths = [Inches(0.5), Inches(5.5), Inches(1.0)]
    
    # Header
    for c_i, h in enumerate(["#", "Action Item", "Priority"]):
        c = act_tbl.cell(0, c_i)
        c.width = act_widths[c_i]
        _set_cell_shading(c, HEX_NAVY)
        _set_cell_borders(c, color="1F3864")
        _set_cell_margins(c, top=70, bottom=70, left=80, right=80)
        p = c.paragraphs[0]
        r = p.add_run(h)
        r.bold = True
        r.font.size = Pt(9)
        r.font.color.rgb = WHITE

    for idx, act in enumerate(b["recommended_actions"]):
        row = act_tbl.rows[idx + 1]
        for c_i, cell in enumerate(row.cells):
            cell.width = act_widths[c_i]
            _set_cell_borders(cell)
            _set_cell_margins(cell, top=60, bottom=60, left=80, right=80)
            p = cell.paragraphs[0]
            val = str(act.get("id", idx + 1) if c_i == 0 else (act.get("action", "") if c_i == 1 else act.get("priority", "Medium")))
            r = p.add_run(val)
            r.font.size = Pt(9.5)
            if c_i == 0:
                _set_cell_shading(cell, HEX_LIGHT_BLUE)
                r.bold = True
            elif c_i == 2:
                r.bold = True
                if val.lower() == 'high':
                    r.font.color.rgb = RGBColor(0xDC, 0x26, 0x26)

    # Footer
    footer = section.footer
    f_p = footer.paragraphs[0]
    f_p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    f_run = f_p.add_run(f"Confidential Cyber Brief • {b['target_entity']} • {datetime.now().strftime('%Y-%m-%d')}")
    f_run.font.size = Pt(8)
    f_run.font.color.rgb = GRAY

    doc.save(output_path)
    return output_path


# ============================================================================
# 4. COMPACT EXECUTIVE PDF GENERATOR
# ============================================================================

def generate_threat_intel_pdf(brief_data: dict, output_path: str):
    """Generates a compact, executive 1-to-2 page PDF Cyber Incident Threat Brief."""
    b = _normalize_brief(brief_data)
    
    doc = SimpleDocTemplate(
        output_path,
        pagesize=letter,
        rightMargin=40, leftMargin=40,
        topMargin=40, bottomMargin=40
    )

    styles = getSampleStyleSheet()
    
    NAVY = colors.HexColor("#1F3864")
    GRAY = colors.HexColor("#64748B")
    LIGHT_BLUE = colors.HexColor("#EEF2F8")
    CALLOUT_BG = colors.HexColor("#FFFBEB")
    CALLOUT_BORDER = colors.HexColor("#F59E0B")
    BORDER_COLOR = colors.HexColor("#D3D3D3")
    DARK_TEXT = colors.HexColor("#1E293B")

    # Typography
    top_label_style = ParagraphStyle('TopLabel', parent=styles['Normal'], fontName='Helvetica-Bold', fontSize=8.5, textColor=GRAY, spaceAfter=2)
    main_title_style = ParagraphStyle('MainTitle', parent=styles['Heading1'], fontName='Helvetica-Bold', fontSize=18, leading=22, textColor=NAVY, spaceAfter=8)
    
    h1_style = ParagraphStyle('H1', parent=styles['Heading1'], fontName='Helvetica-Bold', fontSize=11.5, leading=14, textColor=NAVY, spaceBefore=10, spaceAfter=4, keepWithNext=True)
    body_style = ParagraphStyle('Body', parent=styles['Normal'], fontName='Helvetica', fontSize=9.5, leading=13.5, textColor=DARK_TEXT, spaceAfter=3)
    bullet_style = ParagraphStyle('Bullet', parent=body_style, leftIndent=12, firstLineIndent=-12, spaceAfter=2)
    
    tbl_cell = ParagraphStyle('TblCell', parent=styles['Normal'], fontName='Helvetica', fontSize=8.5, leading=11.5, textColor=DARK_TEXT)
    tbl_cell_bold = ParagraphStyle('TblCellBold', parent=tbl_cell, fontName='Helvetica-Bold')
    tbl_hdr = ParagraphStyle('TblHdr', parent=styles['Normal'], fontName='Helvetica-Bold', fontSize=8.5, leading=11.5, textColor=colors.white)

    elements = []

    # Header
    elements.append(Paragraph("CYBER THREAT INTELLIGENCE BRIEF • EXECUTIVE SUMMARY", top_label_style))
    elements.append(Paragraph(b["incident_title"], main_title_style))

    # Meta Table (2x4)
    sev = b["severity"]
    sev_color = "#DC2626" if sev in ["CRITICAL", "HIGH"] else "#1F3864"
    meta_data = [
        [
            Paragraph("Target Entity", tbl_cell_bold), Paragraph(b["target_entity"], tbl_cell),
            Paragraph("Severity", tbl_cell_bold), Paragraph(f"<font color='{sev_color}'><b>{sev}</b></font>", tbl_cell)
        ],
        [
            Paragraph("Attack Type", tbl_cell_bold), Paragraph(b["attack_type"], tbl_cell),
            Paragraph("Report Date", tbl_cell_bold), Paragraph(b["report_date"], tbl_cell)
        ]
    ]
    meta_table = Table(meta_data, colWidths=[90, 175, 80, 185])
    meta_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (0, -1), LIGHT_BLUE),
        ('BACKGROUND', (2, 0), (2, -1), LIGHT_BLUE),
        ('GRID', (0, 0), (-1, -1), 0.5, BORDER_COLOR),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 4),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
    ]))
    elements.append(meta_table)
    elements.append(Spacer(1, 8))

    # 1. Executive Assessment Callout
    elements.append(Paragraph("1. Executive Assessment", h1_style))
    exec_text = f"<b>Bottom Line: </b>{b['official_report']}"
    callout_tbl = Table([[Paragraph(exec_text, body_style)]], colWidths=[530])
    callout_tbl.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), CALLOUT_BG),
        ('BOX', (0, 0), (-1, -1), 1, CALLOUT_BORDER),
        ('TOPPADDING', (0, 0), (-1, -1), 6),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
        ('LEFTPADDING', (0, 0), (-1, -1), 10),
        ('RIGHTPADDING', (0, 0), (-1, -1), 10),
    ]))
    elements.append(callout_tbl)
    elements.append(Spacer(1, 6))

    # 2. Modus Operandi (Attack Methodology)
    elements.append(Paragraph("2. Modus Operandi & Threat Actor Tactics", h1_style))
    mo_text = f"<b>Attacker Methodology: </b>{b['modus_operandi']}"
    mo_tbl = Table([[Paragraph(mo_text, body_style)]], colWidths=[530])
    mo_tbl.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), LIGHT_BLUE),
        ('BOX', (0, 0), (-1, -1), 1, NAVY),
        ('TOPPADDING', (0, 0), (-1, -1), 6),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
        ('LEFTPADDING', (0, 0), (-1, -1), 10),
        ('RIGHTPADDING', (0, 0), (-1, -1), 10),
    ]))
    elements.append(mo_tbl)
    elements.append(Spacer(1, 6))

    # 3. Root Cause & Technical Forensic Analysis
    elements.append(Paragraph("3. Root Cause & Technical Forensic Analysis", h1_style))
    elements.append(Paragraph(f"&bull; <b>Root Cause:</b> {b['root_cause']}", bullet_style))
    elements.append(Paragraph(f"&bull; <b>Forensic Evidence:</b> {b['technical_analysis']}", bullet_style))
    elements.append(Spacer(1, 4))

    # 4. Chronological Breach Flow
    elements.append(Paragraph("4. Chronological Breach Flow", h1_style))
    for idx, step in enumerate(b["breach_process"]):
        clean_step = step.replace(f"Step {idx+1}:", "").strip()
        elements.append(Paragraph(f"&bull; <b>Step {idx+1}:</b> {clean_step}", bullet_style))
    elements.append(Spacer(1, 4))

    # 5. C-Suite Impact Scope
    elements.append(Paragraph("5. C-Suite Impact & Exposure Scope", h1_style))
    im = b["impact_matrix"]
    imp_data = [
        [
            Paragraph(f"<b>Business & Reputation:</b><br/>{im.get('business_impact', '')}", tbl_cell),
            Paragraph(f"<b>Financial & Regulatory:</b><br/>{im.get('financial_impact', '')}", tbl_cell)
        ],
        [
            Paragraph(f"<b>Operational & Systems:</b><br/>{im.get('operational_impact', '')}", tbl_cell),
            Paragraph(f"<b>Data Scope ({b['data_classification']}):</b><br/>{b['data_involved']} ({b['affected_customers']})", tbl_cell)
        ]
    ]
    imp_table = Table(imp_data, colWidths=[265, 265])
    imp_table.setStyle(TableStyle([
        ('GRID', (0, 0), (-1, -1), 0.5, BORDER_COLOR),
        ('TOPPADDING', (0, 0), (-1, -1), 5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    elements.append(imp_table)
    elements.append(Spacer(1, 6))

    # 6. Recommended Actions
    elements.append(Paragraph("6. Recommended Actions", h1_style))
    act_data = [[Paragraph("#", tbl_hdr), Paragraph("Action Item", tbl_hdr), Paragraph("Priority", tbl_hdr)]]
    for idx, act in enumerate(b["recommended_actions"]):
        prio = str(act.get("priority", "Medium"))
        prio_color = "#DC2626" if prio.lower() == "high" else "#1F3864"
        prio_p = Paragraph(f"<font color='{prio_color}'><b>{prio}</b></font>", tbl_cell)
        act_data.append([
            Paragraph(str(idx + 1), tbl_cell_bold),
            Paragraph(str(act.get("action", "")), tbl_cell),
            prio_p
        ])
    act_table = Table(act_data, colWidths=[30, 420, 80])
    act_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), NAVY),
        ('BACKGROUND', (0, 1), (0, -1), LIGHT_BLUE),
        ('GRID', (0, 0), (-1, -1), 0.5, BORDER_COLOR),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('TOPPADDING', (0, 0), (-1, -1), 4),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
    ]))
    elements.append(act_table)

    doc.build(elements)
    return output_path

# build_docx.py —— 通用 Markdown → 带样式 docx 转换器（中文雅黑 + 电光蓝标题 + 表格/代码/引用）
# 用法：python3 build_docx.py <input.md> <output.docx>
import sys, re, os, docx
from docx.shared import Pt, RGBColor, Inches
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

SRC, OUT = sys.argv[1], sys.argv[2]
lines = open(SRC, encoding='utf-8').read().split('\n')

DOC = docx.Document()
for s in DOC.sections:
    s.top_margin = Inches(0.8); s.bottom_margin = Inches(0.8); s.left_margin = Inches(0.9); s.right_margin = Inches(0.9)
normal = DOC.styles['Normal']; normal.font.name = 'Microsoft YaHei'; normal.font.size = Pt(10.5)
rpr = normal.element.get_or_add_rPr(); rf = rpr.find(qn('w:rFonts'))
if rf is None: rf = OxmlElement('w:rFonts'); rpr.append(rf)
rf.set(qn('w:eastAsia'), 'Microsoft YaHei')

ELEC = RGBColor(0x00, 0x52, 0xFF); GREY = RGBColor(0x47, 0x55, 0x69)

def font(run, size=None, bold=None, italic=None, color=None, mono=False):
    name = 'Consolas' if mono else 'Microsoft YaHei'; run.font.name = name
    rPr = run._element.get_or_add_rPr(); rF = rPr.find(qn('w:rFonts'))
    if rF is None: rF = OxmlElement('w:rFonts'); rPr.append(rF)
    rF.set(qn('w:eastAsia'), 'Microsoft YaHei'); rF.set(qn('w:ascii'), name); rF.set(qn('w:hAnsi'), name)
    if size is not None: run.font.size = Pt(size)
    if bold is not None: run.bold = bold
    if italic is not None: run.italic = italic
    if color is not None: run.font.color.rgb = color

INLINE = re.compile(r'(\*\*.+?\*\*|`[^`]+`)')
def inline(p, text, size=None, bold=None, color=None, italic=None):
    for seg in INLINE.split(text):
        if not seg: continue
        if seg.startswith('**') and seg.endswith('**'): font(p.add_run(seg[2:-2]), size=size, bold=True, color=color, italic=italic)
        elif seg.startswith('`') and seg.endswith('`'): font(p.add_run(seg[1:-1]), size=size, mono=True, color=ELEC, italic=italic)
        else: font(p.add_run(seg), size=size, bold=bold, color=color, italic=italic)

def shade(p, fill):
    shd = OxmlElement('w:shd'); shd.set(qn('w:val'), 'clear'); shd.set(qn('w:fill'), fill); p._p.get_or_add_pPr().append(shd)
def hr(p):
    pPr = p._p.get_or_add_pPr(); b = OxmlElement('w:pBdr'); bot = OxmlElement('w:bottom')
    bot.set(qn('w:val'), 'single'); bot.set(qn('w:sz'), '6'); bot.set(qn('w:space'), '1'); bot.set(qn('w:color'), 'CBD5E1')
    b.append(bot); pPr.append(b)
def is_sep(r): return bool(r) and all(re.fullmatch(r'[-:]{2,}', (c or '').strip() or 'x') for c in r)

i = 0
while i < len(lines):
    s = lines[i].strip()
    if s.startswith('```'):
        i += 1; buf = []
        while i < len(lines) and not lines[i].strip().startswith('```'): buf.append(lines[i]); i += 1
        i += 1
        p = DOC.add_paragraph(); p.paragraph_format.left_indent = Pt(10); p.paragraph_format.space_before = Pt(4); p.paragraph_format.space_after = Pt(4)
        shade(p, 'F1F5F9'); font(p.add_run('\n'.join(buf)), size=9, mono=True); continue
    if s.startswith('|') and s.endswith('|'):
        buf = []
        while i < len(lines) and lines[i].strip().startswith('|'): buf.append(lines[i].strip()); i += 1
        rows = [[c.strip() for c in r.strip('|').split('|')] for r in buf]; rows = [r for r in rows if not is_sep(r)]
        if rows:
            nc = max(len(r) for r in rows); t = DOC.add_table(rows=len(rows), cols=nc); t.style = 'Table Grid'
            for ri, r in enumerate(rows):
                for ci in range(nc):
                    cp = t.cell(ri, ci).paragraphs[0]; inline(cp, r[ci] if ci < len(r) else '', size=9, bold=(ri == 0))
                    if ri == 0: shade(cp, 'EAF1FF')
        DOC.add_paragraph().paragraph_format.space_after = Pt(2); continue
    m = re.match(r'(#{1,6})\s+(.*)', s)
    if m:
        lvl = len(m.group(1)); txt = m.group(2); p = DOC.add_paragraph(); pf = p.paragraph_format
        if lvl == 1: font(p.add_run(txt), size=19, bold=True, color=ELEC); pf.space_before = Pt(4); pf.space_after = Pt(10)
        elif lvl == 2: font(p.add_run(txt), size=15, bold=True, color=ELEC); pf.space_before = Pt(14); pf.space_after = Pt(6); hr(p)
        elif lvl == 3: font(p.add_run(txt), size=12.5, bold=True); pf.space_before = Pt(9); pf.space_after = Pt(3)
        else: font(p.add_run(txt), size=11, bold=True); pf.space_before = Pt(6)
        i += 1; continue
    if s == '---': hr(DOC.add_paragraph()); i += 1; continue
    if s.startswith('>'):
        p = DOC.add_paragraph(); p.paragraph_format.left_indent = Pt(14); p.paragraph_format.space_before = Pt(2); p.paragraph_format.space_after = Pt(2)
        shade(p, 'F8FAFC'); inline(p, s[1:].strip(), size=9.5, italic=True, color=GREY); i += 1; continue
    mu = re.match(r'[-*]\s+(.*)', s); mo = re.match(r'(\d+)\.\s+(.*)', s)
    if mu: inline(DOC.add_paragraph(style='List Bullet'), mu.group(1), size=10.5); i += 1; continue
    if mo: inline(DOC.add_paragraph(style='List Number'), mo.group(2), size=10.5); i += 1; continue
    if not s: i += 1; continue
    inline(DOC.add_paragraph(), s, size=10.5); i += 1

DOC.save(OUT)
d2 = docx.Document(OUT)
print('saved:', OUT)
print('size:', round(os.path.getsize(OUT) / 1024, 1), 'KB | paragraphs:', len(d2.paragraphs), '| tables:', len(d2.tables))

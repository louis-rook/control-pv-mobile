"""Genera manual-control-pv.docx a partir de manual-control-pv.html, con las capturas DENTRO del archivo.

    python docs/manual/generar-word.py

El HTML es la fuente: se edita ahi y se vuelve a generar. Necesita python-docx.
"""
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from lxml import html

AQUI = Path(__file__).resolve().parent
ANCHO = 17.4  # cm utiles en A4 con margenes de 1,8
AZUL, MARINO, SUAVE = '0047BA', '0B2A6B', '53617D'
COLOR_MODO = {'aliado': '0B7A4B', 'qr': '6B3FC9'}

doc = Document()
s = doc.sections[0]
s.page_width, s.page_height = Cm(21), Cm(29.7)
s.left_margin = s.right_margin = Cm(1.8)
s.top_margin = s.bottom_margin = Cm(1.7)
fotos = 0


def fuente(estilo, tamano, color=None, negrita=None, antes=0, despues=6):
    e = doc.styles[estilo]
    e.font.name, e.font.size = 'Segoe UI', Pt(tamano)
    rf = e.element.get_or_add_rPr().get_or_add_rFonts()
    for a in list(rf.attrib):
        if 'Theme' in a:
            del rf.attrib[a]
    for a in ('w:ascii', 'w:hAnsi', 'w:eastAsia', 'w:cs'):
        rf.set(qn(a), 'Segoe UI')
    if color:
        e.font.color.rgb = RGBColor.from_string(color)
    if negrita is not None:
        e.font.bold = negrita
    e.paragraph_format.space_before, e.paragraph_format.space_after = Pt(antes), Pt(despues)


fuente('Normal', 11)
fuente('Heading 1', 20, MARINO, True, 16, 6)
fuente('Heading 2', 14, AZUL, True, 14, 4)
fuente('List Bullet', 11, despues=3)
fuente('List Number', 11, despues=3)
fuente('Caption', 9.5, SUAVE, False, 3, 8)
for n in ('Heading 1', 'Heading 2'):
    doc.styles[n].paragraph_format.keep_with_next = True
doc.styles['Caption'].font.italic = False
idioma = OxmlElement('w:lang')
idioma.set(qn('w:val'), 'es-CO')
doc.styles['Normal'].element.get_or_add_rPr().append(idioma)
doc.core_properties.title = 'Manual de la app Control PV'
doc.core_properties.author = 'Área de Sistemas, Lácteos del Cesar SAS'


def limpio(t):
    return ' '.join((t or '').split())


def corridas(p, nodo, negrita=False, color=None):
    """Texto con negritas y saltos; los enlaces internos quedan como texto"""
    def pon(t, n):
        t = (t or '').replace('\n', ' ')
        while '  ' in t:
            t = t.replace('  ', ' ')
        if t:
            r = p.add_run(t)
            r.bold = True if n else None
            if color:
                r.font.color.rgb = RGBColor.from_string(color)
    pon(nodo.text, negrita)
    for h in nodo:
        if h.tag == 'br':
            p.add_run().add_break()
        else:
            corridas(p, h, negrita or h.tag == 'strong', color)
        pon(h.tail, negrita)


def fondo(celda, color):
    sh = OxmlElement('w:shd')
    for k, v in (('val', 'clear'), ('color', 'auto'), ('fill', color)):
        sh.set(qn(f'w:{k}'), v)
    celda._tc.get_or_add_tcPr().append(sh)


def espacio_celda(celda, cm):
    m = OxmlElement('w:tcMar')
    for lado in ('top', 'left', 'bottom', 'right'):
        x = OxmlElement(f'w:{lado}')
        x.set(qn('w:w'), str(int(cm * 567)))
        x.set(qn('w:type'), 'dxa')
        m.append(x)
    celda._tc.get_or_add_tcPr().append(m)


def tabla(filas, anchos, estilo=None):
    t = doc.add_table(filas, len(anchos))
    if estilo:
        t.style = estilo
    t.autofit = False
    t.alignment = WD_TABLE_ALIGNMENT.LEFT
    for i, a in enumerate(anchos):
        t.columns[i].width = Cm(a)
        for f in t.rows:
            f.cells[i].width = Cm(a)
    for f in t.rows:
        f._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
    return t


def separador(pt=4):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = Pt(pt)


def imagen(parrafo, img, ancho):
    global fotos
    forma = parrafo.add_run().add_picture(str(AQUI / img.get('src')), width=Cm(ancho))
    forma._inline.docPr.set('descr', img.get('alt', ''))
    fotos += 1


def caja(texto_nodo, relleno, color):
    c = tabla(1, [ANCHO]).cell(0, 0)
    fondo(c, relleno)
    espacio_celda(c, 0.3)
    p = c.paragraphs[0]
    p.paragraph_format.space_after = Pt(0)
    corridas(p, texto_nodo, color=color)
    separador()


numeracion = 0


def lista_numerada(items):
    """Cada lista empieza en 1: una numeracion nueva sobre la del estilo"""
    parte = doc.part.numbering_part.element
    base = doc.styles['List Number'].element.pPr.numPr.numId.val
    abstracto = next(n for n in parte.findall(qn('w:num')) if n.get(qn('w:numId')) == str(base)).find(qn('w:abstractNumId')).get(qn('w:val'))
    num = parte.add_num(int(abstracto))
    num.add_lvlOverride(0).add_startOverride(1)
    for li in items:
        p = doc.add_paragraph(style='List Number')
        npr = p._p.get_or_add_pPr().get_or_add_numPr()
        npr.get_or_add_ilvl().val = 0
        npr.get_or_add_numId().val = num.numId
        corridas(p, li)


def bloque(n, modo=None):
    clase = n.get('class', '')
    if n.tag in ('h2', 'h3'):
        p = doc.add_paragraph(style='Heading 1' if n.tag == 'h2' else 'Heading 2')
        corridas(p, n, color=modo)
    elif n.tag == 'p':
        corridas(doc.add_paragraph(), n)
    elif n.tag == 'ol':
        lista_numerada(n.findall('li'))
    elif n.tag == 'ul':
        for li in n.findall('li'):
            corridas(doc.add_paragraph(style='List Bullet'), li)
    elif n.tag == 'header':
        c = tabla(1, [ANCHO]).cell(0, 0)
        fondo(c, modo)
        espacio_celda(c, 0.5)
        c.paragraphs[0].style = 'Heading 1'
        c.paragraphs[0].paragraph_format.space_before = Pt(0)
        corridas(c.paragraphs[0], n.find('h2'), color='FFFFFF')
        p = c.add_paragraph()
        p.paragraph_format.space_after = Pt(0)
        corridas(p, n.find('p'), color='FFFFFF')
        separador()
    elif 'fotos' in clase:
        figuras = n.findall('figure')
        t = tabla(1, [ANCHO / 3] * len(figuras))
        for celda, f in zip(t.rows[0].cells, figuras):
            p = celda.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            imagen(p, f.find('img'), 5.3)
            corridas(celda.add_paragraph(style='Caption'), f.find('figcaption'))
        separador()
    elif 'aviso' in clase:
        caja(n, 'FFF4F4' if 'no' in clase.split() else 'FFFAEB', '861717' if 'no' in clase.split() else '6F3905')
    elif 'tabla' in clase:
        filas = n.findall('.//tr')
        columnas = len(filas[0])
        anchos = [3.4, 5.0, 4.0, 5.0] if columnas == 4 else [6.6, 10.8]
        t = tabla(len(filas), anchos, 'Table Grid')
        for i, tr in enumerate(filas):
            for celda, td in zip(t.rows[i].cells, tr):
                p = celda.paragraphs[0]
                p.paragraph_format.space_after = Pt(2)
                corridas(p, td, negrita=i == 0, color=MARINO if i == 0 else None)
                if i == 0:
                    fondo(celda, 'EBF4FF')
        t.rows[0]._tr.get_or_add_trPr().append(OxmlElement('w:tblHeader'))
        separador()
    else:
        raise SystemExit(f'Bloque sin convertir: <{n.tag} class="{clase}">')


pagina = html.fromstring((AQUI / 'manual-control-pv.html').read_text(encoding='utf-8'))

# Portada
portada = pagina.find_class('portada')[0]
t = tabla(1, [8.0, 4.7, 4.7])
for c in t.rows[0].cells:
    fondo(c, AZUL)
    espacio_celda(c, 0.35)
c = t.cell(0, 0)
c.paragraphs[0].paragraph_format.space_before = Pt(40)
r = c.paragraphs[0].add_run(limpio(portada.find('.//h1').text_content()))
r.bold, r.font.size, r.font.color.rgb = True, Pt(30), RGBColor(255, 255, 255)
for p in portada.findall('.//p'):
    corridas(c.add_paragraph(), p, color='FFFFFF')
for celda, img in zip(t.rows[0].cells[1:], portada.findall('.//img')):
    imagen(celda.paragraphs[0], img, 4.0)
separador()

for seccion in pagina.findall('.//section'):
    clases = seccion.get('class', '').split()
    modo = next((COLOR_MODO[c] for c in clases if c in COLOR_MODO), AZUL) if 'modo' in clases else None
    if modo or seccion.get('id') in ('entrar', 'problemas', 'lideres'):
        doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
    for n in seccion:
        bloque(n, modo)

p = doc.add_paragraph(style='Caption')
corridas(p, pagina.find('.//footer'))

esperadas = len(pagina.findall('.//img'))
if fotos != esperadas:
    raise SystemExit(f'Faltan capturas: {fotos} de {esperadas}')
doc.save(AQUI / 'manual-control-pv.docx')
print(f'manual-control-pv.docx con {fotos} capturas')

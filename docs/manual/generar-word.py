"""Genera manual-control-pv.docx a partir de manual-control-pv.html, con las capturas DENTRO del archivo.

    python docs/manual/generar-word.py

El HTML es la fuente: se edita ahi y se vuelve a generar, despues de generar-pdf.py (que arma el indice). Necesita python-docx.
Los numeros del indice los recalcula Word: abrir, Ctrl+E, F9 y guardar.
"""
import re
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT, WD_TAB_LEADER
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
    # Sin tocar el espacio duro, que mantiene junto el $ con su valor
    return re.sub(r'[ \t\r\n]+', ' ', t or '').strip(' ')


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


def campo(p, instruccion, valor=''):
    r = p.add_run()
    for tipo in ('begin', None, 'separate', 'texto', 'end'):
        if tipo is None:
            x = OxmlElement('w:instrText')
            x.set(qn('xml:space'), 'preserve')
            x.text = f' {instruccion} '
        elif tipo == 'texto':
            x = OxmlElement('w:t')
            x.text = valor
        else:
            x = OxmlElement('w:fldChar')
            x.set(qn('w:fldCharType'), tipo)
        r._r.append(x)
    return r


marcas = 0


def marcador(p, nombre):
    """Marcador en el titulo: el indice toma de ahi su numero de pagina"""
    global marcas
    marcas += 1
    for tag in ('bookmarkStart', 'bookmarkEnd'):
        x = OxmlElement(f'w:{tag}')
        x.set(qn('w:id'), str(marcas))
        if tag == 'bookmarkStart':
            x.set(qn('w:name'), nombre)
        p._p.append(x)


def indice(n):
    for a in n.iter('a'):
        titulo, pagina = [limpio(x.text_content()) for x in a.findall('span')]
        capitulo = a.get('class') == 'cap'
        p = doc.add_paragraph()
        f = p.paragraph_format
        f.space_before, f.space_after = Pt(5 if capitulo else 0), Pt(0)
        f.left_indent = Cm(0 if capitulo else 0.6)
        f.tab_stops.add_tab_stop(Cm(ANCHO), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS)
        r = p.add_run(titulo + '\t')
        corrida = campo(p, f"PAGEREF {a.get('href')[1:].replace('-', '_')}", pagina)
        for x in (r, corrida):
            x.font.size, x.bold = Pt(11 if capitulo else 10), capitulo
            if capitulo:
                x.font.color.rgb = RGBColor.from_string(AZUL)


def pantalla(n):
    figura, texto = n
    t = tabla(1, [6.2, ANCHO - 6.2])
    p = t.cell(0, 0).paragraphs[0]
    p.paragraph_format.space_after = Pt(0)
    imagen(p, figura.find('img'), 5.7)
    c = t.cell(0, 1)
    for i, x in enumerate(texto, 1):
        p = c.paragraphs[0] if i == 1 else c.add_paragraph()
        p.paragraph_format.space_after = Pt(5)
        if texto.tag == 'ol':
            p.paragraph_format.left_indent, p.paragraph_format.first_line_indent = Cm(0.8), Cm(-0.8)
            p.paragraph_format.tab_stops.add_tab_stop(Cm(0.8))
            r = p.add_run(f'{i}\t')
            r.bold, r.font.size, r.font.color.rgb = True, Pt(12), RGBColor.from_string('C2410C')
        corridas(p, x)
    separador(8)


def bloque(n, modo=None):
    clase = n.get('class', '')
    if n.tag in ('h2', 'h3'):
        p = doc.add_paragraph(style='Heading 1' if n.tag == 'h2' else 'Heading 2')
        corridas(p, n, color=modo)
        nombre = n.get('id') or (n.getparent().get('id') if n.tag == 'h2' else None)
        if nombre:
            marcador(p, nombre.replace('-', '_'))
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
        marcador(c.paragraphs[0], n.getparent().get('id'))
        p = c.add_paragraph()
        p.paragraph_format.space_after = Pt(0)
        corridas(p, n.find('p'), color='FFFFFF')
        separador()
    elif clase == 'pantalla':
        pantalla(n)
    elif clase == 'indice':
        indice(n)
    elif clase == 'ejemplo':
        caja(n, 'F3F8FF', '1B2540')
    elif 'aviso' in clase:
        caja(n, 'FFF4F4' if 'no' in clase.split() else 'FFFAEB', '861717' if 'no' in clase.split() else '6F3905')
    elif 'tabla' in clase:
        filas = n.findall('.//tr')
        columnas = len(filas[0])
        anchos = {2: [5.6, 11.8], 3: [5.2, 5.4, 6.8], 4: [2.9, 5.6, 5.9, 3.0]}[columnas]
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
    # Cada capitulo empieza en su hoja. Va en el parrafo y no como salto suelto, que dejaba paginas en blanco
    p = doc.add_paragraph()
    p.paragraph_format.page_break_before = True
    p.paragraph_format.space_after, p.paragraph_format.line_spacing = Pt(0), Pt(2)
    for n in seccion:
        if isinstance(n.tag, str):
            bloque(n, modo)

p = doc.add_paragraph(style='Caption')
corridas(p, pagina.find('.//footer'))

s.different_first_page_header_footer = True
p = s.footer.paragraphs[0]
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = p.add_run('Manual de la app Control PV, página ')
for x in (r, campo(p, 'PAGE', '2')):
    x.font.size, x.font.color.rgb = Pt(9), RGBColor.from_string(SUAVE)

esperadas = len(pagina.findall('.//img'))
if fotos != esperadas:
    raise SystemExit(f'Faltan capturas: {fotos} de {esperadas}')
doc.save(AQUI / 'manual-control-pv.docx')
print(f'manual-control-pv.docx con {fotos} capturas')

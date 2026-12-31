"""Rehace el indice de manual-control-pv.html y genera manual-control-pv.pdf con Microsoft Edge.

    python docs/manual/generar-pdf.py

Imprime dos veces: la primera para saber en que pagina cae cada titulo y la segunda con esos numeros en el indice.
Necesita pypdfium2.
"""
import re
import subprocess
import tempfile
from pathlib import Path

import pypdfium2 as pdfium

AQUI = Path(__file__).resolve().parent
HTML, PDF = AQUI / 'manual-control-pv.html', AQUI / 'manual-control-pv.pdf'
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'


def titulos(texto):
    """(nivel, id, titulo) de cada titulo numerado; a los h3 les pone un id si no lo tienen"""
    texto = re.sub(r'<h3(?: id="[^"]*")?>(\d+)\.(\d+) ', r'<h3 id="s\1-\2">\1.\2 ', texto)
    lista = []
    for m in re.finditer(r'<section id="([^"]+)"|<h2>(\d+\. [^<]+)</h2>|<h3 id="([^"]+)">([^<]+)</h3>', texto):
        if m[1]:
            seccion = m[1]
        elif m[2]:
            lista.append((2, seccion, m[2]))
        else:
            lista.append((3, m[3], m[4]))
    return texto, lista


def con_indice(texto, lista, paginas):
    bloques, abierto = [], False
    for nivel, id_, t in lista:
        if nivel == 2:
            bloques.append(('</div>' if abierto else '') + '<div>')
            abierto = True
        clase = ' class="cap"' if nivel == 2 else ''
        bloques.append(f'<a{clase} href="#{id_}"><span>{t}</span><span>{paginas.get(id_, "")}</span></a>')
    cuerpo = '<div class="indice">\n' + '\n'.join(bloques) + '</div>\n</div>'
    return re.sub(r'<!--INDICE-->.*?<!--/INDICE-->', lambda _: f'<!--INDICE-->{cuerpo}<!--/INDICE-->', texto, flags=re.S)


def imprimir():
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as perfil:
        PDF.unlink(missing_ok=True)
        subprocess.run([EDGE, '--headless=new', '--disable-gpu', f'--user-data-dir={perfil}', '--no-pdf-header-footer',
                        f'--print-to-pdf={PDF}', HTML.as_uri()], check=True, timeout=90, capture_output=True)
    if not PDF.exists():
        raise SystemExit('Edge no genero el PDF')


def buscar_paginas(lista):
    doc = pdfium.PdfDocument(PDF)
    textos = [' '.join(p.get_textpage().get_text_range().split()) for p in doc]
    doc.close()
    paginas = {}
    for _, id_, t in lista:
        # La ultima aparicion es el titulo; las anteriores son el indice
        donde = [i for i, x in enumerate(textos, 1) if t in x]
        if not donde:
            raise SystemExit(f'No aparece en el PDF: {t}')
        paginas[id_] = donde[-1]
    return paginas, len(textos)


texto, lista = titulos(HTML.read_text(encoding='utf-8'))
paginas = {id_: '00' for _, id_, _ in lista}
for _ in range(2):
    HTML.write_text(con_indice(texto, lista, paginas), encoding='utf-8', newline='\n')
    imprimir()
    anteriores, (paginas, total) = paginas, buscar_paginas(lista)
if paginas != anteriores:
    raise SystemExit('Los numeros de pagina cambiaron en la segunda vuelta: ejecutalo otra vez')
print(f'{PDF.name}: {total} paginas, {len(lista)} titulos en el indice')

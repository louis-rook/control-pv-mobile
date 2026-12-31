"""Recorta las capturas de img/ y les pone los numeros que explica el manual. Las deja en img/marcadas/.

    python docs/manual/marcar-capturas.py

Las capturas miden 540 x 1200. Cada entrada: tramos (desde, hasta) que se conservan y puntos (x, y) en el orden 1, 2, 3...
Si cambia una pantalla, se reemplaza su captura en img/ y se corrigen aqui sus puntos. Necesita Pillow.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

IMG = Path(__file__).resolve().parent / 'img'
SALIDA = IMG / 'marcadas'
NARANJA = '#c2410c'
R = 18

CAPTURAS = {
    '01-login': ([(170, 930)], [(470, 631), (470, 743), (470, 840)]),
    '27-salir': ([(480, 720)], []),
    '02-inicio': ([(140, 690)], [(508, 227), (508, 283), (220, 360), (490, 609)]),
    '03-vender': ([(130, 1180)], [(364, 185), (187, 229), (290, 308), (490, 366), (422, 440), (170, 610), (232, 572), (110, 1127), (502, 1082)]),
    '04-carrito': ([(470, 860), (1050, 1180)], [(64, 498), (180, 606), (264, 1088), (208, 1130), (502, 1082)]),
    '32c-detalle': ([(815, 1180)], [(192, 889), (330, 889), (180, 1033), (302, 1087)]),
    '05-cobro': ([(320, 900)], [(202, 371), (366, 430), (180, 606), (495, 757), (495, 853)]),
    '06-efectivo': ([(320, 1180)], [(380, 430), (400, 579), (470, 691), (470, 846), (288, 916), (497, 1131)]),
    '09-datafono': ([(320, 1130)], [(364, 430), (470, 691), (470, 873), (364, 955)]),
    '10-transferencia': ([(330, 1120)], [(470, 423), (260, 590), (252, 812), (488, 812), (495, 1069)]),
    '11-foto': ([(330, 1150)], [(420, 640), (162, 819), (497, 1101)]),
    '07-lista': ([(320, 850)], [(422, 387), (390, 504), (495, 611), (495, 707), (252, 766), (508, 766)]),
    '08-comprobante': ([(45, 680), (970, 1160)], [(290, 150), (330, 284), (122, 464), (64, 572), (270, 996), (495, 1111)]),
    '50-compartir': ([(700, 1160)], [(347, 821), (108, 1036)]),
    '13-misventas': ([(270, 990)], [(242, 330), (198, 390), (192, 483), (258, 638), (492, 638), (422, 943)]),
    '14-anular': ([(270, 900)], [(192, 380), (470, 600), (320, 696), (495, 761), (495, 851)]),
    '16-sinsenal': ([(130, 620)], [(244, 216), (502, 236), (504, 584)]),
    '17-puerta': ([(330, 830)], [(498, 484), (480, 760)]),
    '18-contar': ([(330, 1110)], [(200, 413), (470, 674), (470, 830), (480, 1017)]),
    '19-confirma': ([(450, 760)], [(277, 561), (260, 664), (410, 664)]),
    '20-nocuadra': ([(260, 1180)], [(237, 579), (340, 664), (192, 733), (228, 773), (277, 1059)]),
    '21-explica': ([(310, 1130)], [(478, 364), (470, 545), (470, 740), (480, 1070)]),
    '22-reconteo': ([(500, 1130)], [(470, 652), (470, 808), (480, 994), (480, 1081)]),
    '25-cerrado': ([(760, 1130)], [(390, 821), (271, 958), (480, 1070)]),
    '30-sp-abrir': ([(140, 690)], [(422, 227), (498, 340), (485, 619)]),
    '32-sp-carrito': ([(130, 860), (970, 1180)], [(364, 160), (64, 498), (490, 1010), (247, 1130), (502, 1082)]),
    '33-sp-revisa': ([(320, 800)], [(260, 420), (290, 554), (495, 657), (495, 753)]),
    '34-sp-lista': ([(320, 860)], [(482, 494), (495, 626), (495, 721), (270, 782)]),
    '37-sp-cierre': ([(270, 850)], [(287, 518), (327, 609), (480, 787)]),
    '40-qr-inicio': ([(520, 830)], [(485, 754)]),
    '42-qr-lleno': ([(150, 1110)], [(292, 197), (490, 279), (440, 560), (252, 722), (488, 722), (470, 910), (254, 966), (495, 1050)]),
    '43-qr-ok': ([(240, 420)], [(482, 356)]),
    '44-qr-mis': ([(40, 380), (1035, 1160)], [(455, 66), (222, 120), (270, 199), (218, 310), (433, 276), (481, 276), (480, 1110)]),
    '46-qr-editar': ([(255, 365)], [(275, 310), (433, 276), (481, 276)]),
    '48-qr-cierre-lleno': ([(320, 1100)], [(440, 600), (252, 812), (470, 956), (502, 1014)]),
}


def numero(img, x, y, n):
    """Circulo numerado, dibujado al cuadruple y reducido para que el borde quede limpio"""
    lado = (R + 3) * 2
    g = Image.new('RGBA', (lado * 4, lado * 4), (0, 0, 0, 0))
    d = ImageDraw.Draw(g)
    d.ellipse((0, 0, lado * 4 - 1, lado * 4 - 1), fill='white')
    d.ellipse((12, 12, lado * 4 - 13, lado * 4 - 13), fill=NARANJA)
    d.text((lado * 2, lado * 2), str(n), fill='white', font=ImageFont.truetype('arialbd.ttf', 92), anchor='mm')
    g = g.resize((lado, lado), Image.LANCZOS)
    x = min(max(x, R + 4), img.width - R - 4)
    img.paste(g, (x - lado // 2, y - lado // 2), g)


def main():
    SALIDA.mkdir(exist_ok=True)
    for nombre, (tramos, puntos) in CAPTURAS.items():
        img = Image.open(IMG / f'{nombre}.jpg').convert('RGB')
        for i, (x, y) in enumerate(puntos, 1):
            if not any(a <= y - R and y + R <= b for a, b in tramos):
                raise SystemExit(f'{nombre}: el punto {i} queda fuera del recorte')
            numero(img, x, y, i)
        hueco = 14
        alto = sum(b - a for a, b in tramos) + hueco * (len(tramos) - 1)
        hoja = Image.new('RGB', (img.width, alto), 'white')
        y = 0
        for a, b in tramos:
            hoja.paste(img.crop((0, a, img.width, b)), (0, y))
            y += b - a + hueco
        hoja.save(SALIDA / f'{nombre}.jpg', quality=90)
    print(f'{len(CAPTURAS)} capturas marcadas')


if __name__ == '__main__':
    main()

# Genera los iconos y la pantalla de arranque del APK a partir de assets/icon-512.png.
# Se vuelve a lanzar si cambia el icono: python3 scripts/iconos-android.py
from PIL import Image, ImageDraw
import glob, os

FONDO = (18, 22, 28, 255)          # el fondo del icono, #12161c
RES = 'android/app/src/main/res'
DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}

icono = Image.open('assets/icon-512.png').convert('RGBA')

# Primer plano del icono adaptable: las ondas a sangre, sin las esquinas
# redondeadas (las recorta la máscara del lanzador).
lleno = Image.new('RGBA', icono.size, FONDO)
lleno.alpha_composite(icono)

def circulo(img):
    m = Image.new('L', img.size, 0)
    ImageDraw.Draw(m).ellipse((0, 0, img.size[0] - 1, img.size[1] - 1), fill=255)
    out = Image.new('RGBA', img.size, (0, 0, 0, 0))
    out.paste(img, (0, 0), m)
    return out

for d, f in DENS.items():
    carpeta = f'{RES}/mipmap-{d}'
    os.makedirs(carpeta, exist_ok=True)
    lado = round(48 * f)
    icono.resize((lado, lado), Image.LANCZOS).save(f'{carpeta}/ic_launcher.png')
    circulo(lleno.resize((lado, lado), Image.LANCZOS)).save(f'{carpeta}/ic_launcher_round.png')
    lleno.resize((round(108 * f),) * 2, Image.LANCZOS).save(f'{carpeta}/ic_launcher_foreground.png')

# Pantalla de arranque: el fondo de la app con el icono en medio.
for ruta in glob.glob(f'{RES}/drawable*/splash.png'):
    w, h = Image.open(ruta).size
    lienzo = Image.new('RGBA', (w, h), FONDO)
    lado = round(min(w, h) * 0.28)
    lienzo.alpha_composite(icono.resize((lado, lado), Image.LANCZOS), ((w - lado) // 2, (h - lado) // 2))
    lienzo.convert('RGB').save(ruta)
print('iconos y arranque listos')

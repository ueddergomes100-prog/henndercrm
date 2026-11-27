"""Recolore a logo do Hennder CRM: o roxo vira o verde-pasto da identidade Shopping Rural.

Uso:  python brand-source/recolorir-logo-verde.py
Guarda os originais roxos em brand-source/original-roxo/ (uma vez so) e grava por
cima de public/. Rodar de novo e seguro: sempre parte do original guardado.

Como (mesma tecnica do recolore-logo.py do Hennder ERP): cada pixel de matiz
violeta (235 a 295 graus) passa para a matiz do verde da marca (150 graus). So a
saturacao e o brilho sao reescalados, entao serrilhado, degrade e transparencia
ficam como estavam. O grafite e o branco da logo nao mudam.
"""
import os
import shutil

import numpy as np
from PIL import Image

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BACKUP = os.path.join(RAIZ, "brand-source", "original-roxo")
MATIZ_VERDE = 150.0

# brilho: versoes para fundo claro usam o verde #00783d; fundo escuro, um verde mais vivo.
ARQUIVOS = {
    "public/brand/hennder-lockup.png": 0.52,
    "public/brand/hennder-symbol.png": 0.52,
    "public/brand/hennder-lockup-light.png": 0.74,
    "public/brand/hennder-symbol-light.png": 0.74,
    "public/apple-touch-icon.png": 0.74,
    **{f"public/icons/{nome}": 0.74 for nome in sorted(os.listdir(os.path.join(RAIZ, "public", "icons")))},
}


def rgb_para_hsv(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx = rgb.max(-1)
    mn = rgb.min(-1)
    d = mx - mn
    h = np.zeros_like(mx)
    m = d > 1e-6
    rm = m & (mx == r)
    gm = m & (mx == g) & ~rm
    bm = m & ~rm & ~gm
    h[rm] = ((g - b)[rm] / d[rm]) % 6
    h[gm] = (b - r)[gm] / d[gm] + 2
    h[bm] = (r - g)[bm] / d[bm] + 4
    s = np.where(mx > 1e-6, d / np.maximum(mx, 1e-6), 0)
    return h * 60.0, s, mx


def hsv_para_rgb(h, s, v):
    h6 = (h % 360.0) / 60.0
    i = np.floor(h6).astype(int) % 6
    f = h6 - np.floor(h6)
    p = v * (1 - s)
    q = v * (1 - f * s)
    t = v * (1 - (1 - f) * s)
    out = np.zeros(h.shape + (3,))
    for k, (a, b, c) in enumerate([(v, t, p), (q, v, p), (p, v, t), (p, q, v), (t, p, v), (v, p, q)]):
        m = i == k
        out[m, 0], out[m, 1], out[m, 2] = a[m], b[m], c[m]
    return out


def recolorir(relativo, brilho):
    caminho = os.path.join(RAIZ, relativo)
    copia = os.path.join(BACKUP, relativo.replace("/", "__"))
    if not os.path.exists(copia):
        shutil.copy2(caminho, copia)
    img = Image.open(copia).convert("RGBA")
    a = np.asarray(img).astype(np.float64) / 255.0
    h, s, v = rgb_para_hsv(a[..., :3])
    violeta = (h >= 235) & (h <= 295) & (s > 0.10) & (a[..., 3] > 0)
    novo = hsv_para_rgb(
        np.full(h.shape, MATIZ_VERDE),
        np.clip(s * 1.25, 0, 1),
        np.clip(v * brilho, 0, 1),
    )
    saida = a.copy()
    saida[..., :3][violeta] = novo[violeta]
    Image.fromarray(np.round(saida * 255).astype(np.uint8), "RGBA").save(caminho, "PNG", optimize=True)
    print(f"{relativo}: {int(violeta.sum())} pixels recoloridos")


if __name__ == "__main__":
    os.makedirs(BACKUP, exist_ok=True)
    for arquivo, brilho in ARQUIVOS.items():
        recolorir(arquivo, brilho)

# -*- coding: utf-8 -*-
"""Generate the large 16:9 (1600x900) USD Composer screen SVG, from NVIDIA's
reference screenshot. Regions are shared with the interactive overlay (v13_render
positions transparent buttons over the same rects). Output: composer-screen.svg"""
import os, html
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "diagrams")

BG="#0b0c0e"; PANEL="#15181c"; STK="#2a2f36"; ACC="#76B900"; ACCH="#8fd11a"
TXT="#e9ebed"; SUB="#9aa1a8"; FNT="#6b7178"

def esc(s): return html.escape(str(s), quote=False)

# Shared region geometry in 1600x900 user units. Keep in sync with v13_render.
# key: (x, y, w, h, header)
REGIONS = {
    "menu":    (8, 8, 1584, 46, "File   Edit   Create   Window   Layout   Help"),
    "tool":    (8, 60, 54, 600, "Toolbar"),
    "view":    (68, 60, 936, 560, "Viewport"),
    "content": (68, 626, 936, 266, "Content Browser"),
    "stage":   (1010, 60, 582, 300, "Stage"),
    "prop":    (1010, 366, 582, 526, "Property"),
}

def panel(x, y, w, h, header, accent=False):
    s = '<rect x="%d" y="%d" width="%d" height="%d" rx="10" fill="%s" stroke="%s" stroke-width="1.5"/>' % (
        x, y, w, h, PANEL, ACC if accent else STK)
    s += '<rect x="%d" y="%d" width="%d" height="30" rx="10" fill="#171a1e"/>' % (x, y, w)
    s += '<text x="%d" y="%d" fill="%s" font-size="15" font-weight="700">%s</text>' % (x+14, y+20, SUB, esc(header))
    return s

def line(x, y, t, color=SUB, size=14, weight="400"):
    return '<text x="%d" y="%d" fill="%s" font-size="%d" font-weight="%s">%s</text>' % (x, y, color, size, weight, esc(t))

b = '<rect width="1600" height="900" rx="14" fill="%s"/>' % BG
# menu bar
mx,my,mw,mh,mh_t = REGIONS["menu"]
b += '<rect x="%d" y="%d" width="%d" height="%d" rx="9" fill="#171a1e" stroke="%s" stroke-width="1.5"/>' % (mx,my,mw,mh,STK)
b += line(mx+18, my+30, "File    Edit    Create    Window    Layout    Help", TXT, 16, "600")
b += line(mx+mw-300, my+30, "CACHE: ON    LIVE SYNC: OFF", ACCH, 14, "700")
# toolbar
tx,ty,tw,th,_ = REGIONS["tool"]
b += '<rect x="%d" y="%d" width="%d" height="%d" rx="9" fill="%s" stroke="%s" stroke-width="1.5"/>' % (tx,ty,tw,th,PANEL,STK)
for i in range(7):
    b += '<rect x="%d" y="%d" width="26" height="26" rx="6" fill="#1f242a" stroke="%s"/>' % (tx+14, ty+18+i*42, STK)
# viewport
vx,vy,vw,vh,_ = REGIONS["view"]
b += '<rect x="%d" y="%d" width="%d" height="%d" rx="10" fill="#1a1012" stroke="%s" stroke-width="1.5"/>' % (vx,vy,vw,vh,STK)
b += '<defs><radialGradient id="vg" cx="50%" cy="55%" r="60%"><stop offset="0%" stop-color="#3a1c1f"/><stop offset="100%" stop-color="#160d0e"/></radialGradient></defs>'
b += '<rect x="%d" y="%d" width="%d" height="%d" rx="10" fill="url(#vg)"/>' % (vx+1,vy+1,vw-2,vh-2)
# a simple astronaut-ish silhouette so it reads as a 3D viewport
cx = vx+vw/2
b += '<ellipse cx="%d" cy="%d" rx="46" ry="52" fill="#d8d4cf"/>' % (cx, vy+vh/2-70)            # helmet
b += '<ellipse cx="%d" cy="%d" rx="30" ry="34" fill="#b9952f"/>' % (cx, vy+vh/2-70)            # visor
b += '<rect x="%d" y="%d" width="120" height="190" rx="44" fill="#e7e3dd"/>' % (cx-60, vy+vh/2-26)  # body
b += line(vx+16, vy+26, "LongView   ·   RTX – Interactive (Path Tracing)", ACCH, 14, "600")
b += line(vx+vw-220, vy+26, "PathTracing 64/64 spp", SUB, 13)
# stage panel (prim tree) with Stage/Layer/Render Settings tabs
sx,sy,sw,sh,_ = REGIONS["stage"]
b += '<rect x="%d" y="%d" width="%d" height="%d" rx="10" fill="%s" stroke="%s" stroke-width="1.5"/>' % (sx,sy,sw,sh,PANEL,STK)
b += '<rect x="%d" y="%d" width="%d" height="34" rx="10" fill="#171a1e"/>' % (sx,sy,sw)
for i,t in enumerate(["Stage","Layer","Render Settings"]):
    tcol = ACCH if i==0 else SUB
    b += line(sx+16+i*150, sy+23, t, tcol, 14, "700" if i==0 else "500")
b += '<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s"/>' % (sx+16, sy+52, sx+150, sy+52, ACC)
tree=["Root","  defaultPrim","  Astronaut · Xform","    DomeLight","    LongView · Camera","    CloseUp · Camera","  Background · Mesh"]
for i,t in enumerate(tree):
    b += '<text x="%d" y="%d" fill="%s" font-size="14" font-family="monospace">%s</text>' % (sx+18, sy+78+i*28, TXT if i==0 else SUB, esc(t))
# property panel
px,py,pw,ph,_ = REGIONS["prop"]
b += panel(px,py,pw,ph,"Property")
b += line(px+16, py+58, "Prim Path: /Root/Background/Background", SUB, 13)
b += line(px+16, py+92, "Transform", TXT, 14, "700")
for i,r in enumerate(["translate   2.32   1.98   0.0","rotate       0.0   0.0   0.0","scale         1.0   1.0   1.0"]):
    b += '<text x="%d" y="%d" fill="%s" font-size="13" font-family="monospace">%s</text>' % (px+16, py+120+i*26, SUB, esc(r))
b += line(px+16, py+212, "Materials on selected models", TXT, 14, "700")
b += line(px+16, py+238, "/Root/Looks/Backdrop", SUB, 13)
b += line(px+16, py+292, "Geometry · Mesh", TXT, 14, "700")
for i,r in enumerate(["Normals   [...]","Orientation   rightHanded","Points   [...]"]):
    b += '<text x="%d" y="%d" fill="%s" font-size="13" font-family="monospace">%s</text>' % (px+16, py+320+i*26, SUB, esc(r))
# content browser
cx2,cy2,cw2,ch2,_ = REGIONS["content"]
b += panel(cx2,cy2,cw2,ch2,"Content   ·   NVIDIA Assets   ·   Samples   ·   Environments   ·   Materials   ·   Console")
for i,t in enumerate(["Bookmarks","Omniverse  ·  localhost","My Computer  ·  C:  ·  Documents"]):
    b += '<text x="%d" y="%d" fill="%s" font-size="14">%s</text>' % (cx2+18, cy2+62+i*34, SUB, esc(t))

svg = ('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900" '
       'font-family="Arial, Helvetica, sans-serif">\n%s\n</svg>\n' % b)
open(os.path.join(OUT, "composer-screen.svg"), "w").write(svg)
print("wrote composer-screen.svg (1600x900)")
print("REGIONS_PCT =", {k: (round(v[0]/16,3), round(v[1]/9,3), round(v[2]/16,3), round(v[3]/9,3)) for k,v in REGIONS.items()})

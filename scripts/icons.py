"""Draw the original monochrome UI icons and standalone PNG app marks."""
from pathlib import Path
from PIL import Image, ImageDraw

assets = Path(__file__).resolve().parents[1] / "app" / "assets"
scale = 4


def draw_icon(name, strokes=(), circles=(), boxes=()):
    canvas = Image.new("RGBA", (24 * scale, 24 * scale))
    draw = ImageDraw.Draw(canvas)
    width = 1.65 * scale
    color = "white"
    for points in strokes:
        path = [(round(x * scale), round(y * scale)) for x, y in points]
        draw.line(path, fill=color, width=round(width), joint="curve")
        for x, y in (path[0], path[-1]):
            r = width / 2
            draw.ellipse((x-r, y-r, x+r, y+r), fill=color)
    for x, y, r in circles:
        draw.ellipse(((x-r)*scale, (y-r)*scale, (x+r)*scale, (y+r)*scale),
                     outline=color, width=round(width))
    for x0, y0, x1, y1, r in boxes:
        draw.rounded_rectangle((x0*scale, y0*scale, x1*scale, y1*scale), r*scale,
                               outline=color, width=round(width))
    canvas.resize((48, 48), Image.Resampling.LANCZOS).save(assets / f"{name}.png", optimize=True)


draw_icon("brand", (((3, 11), (12, 3), (21, 11)), ((6, 10), (6, 21), (18, 21), (18, 10)),
                    ((9, 15), (15, 15)), ((9, 18), (13, 18))))
draw_icon("calendar", (((7, 3), (7, 7)), ((17, 3), (17, 7)), ((4, 10), (20, 10)),
                       ((8, 14), (9, 14)), ((12, 14), (13, 14)), ((16, 14), (17, 14))),
          boxes=((3, 5, 21, 21, 2),))
draw_icon("home", (((3, 11), (12, 3), (21, 11)), ((6, 10), (6, 21), (18, 21), (18, 10)),
                   ((10, 21), (10, 15), (14, 15), (14, 21))))
draw_icon("clock", (((12, 7), (12, 12), (15.5, 14)),), circles=((12, 12, 9),))
draw_icon("settings", (((4, 6), (8, 6)), ((12, 6), (20, 6)), ((4, 12), (14, 12)),
                       ((18, 12), (20, 12)), ((4, 18), (8, 18)), ((12, 18), (20, 18))),
          circles=((10, 6, 2), (16, 12, 2), (10, 18, 2)))
draw_icon("shield", (((12, 3), (20, 6), (19, 13), (17, 17), (12, 21), (7, 17),
                     (5, 13), (4, 6), (12, 3)), ((8.5, 12), (11, 14.5), (15.5, 10))))
draw_icon("plus", (((12, 5), (12, 19)), ((5, 12), (19, 12))))
draw_icon("check", (((5.5, 12), (10, 16.5), (18.5, 7.5)),))
draw_icon("close", (((6, 6), (18, 18)), ((18, 6), (6, 18))))
draw_icon("arrow", (((4, 12), (20, 12)), ((14, 6), (20, 12), (14, 18))))
draw_icon("chevron", (((9, 6), (15, 12), (9, 18)),))
draw_icon("search", (((15.5, 15.5), (20, 20)),), circles=((10.5, 10.5, 6.2),))
draw_icon("info", (((12, 11), (12, 16)), ((12, 7.7), (12, 7.8))), circles=((12, 12, 9),))
draw_icon("cup", (((4, 7), (15, 7), (15, 15), (13, 17), (6, 17), (4, 15), (4, 7)),
                  ((15, 8), (19, 8), (21, 10), (21, 12), (19, 14), (15, 14)), ((3, 20), (20, 20))))
draw_icon("drop", (((12, 3), (16, 8), (18, 12), (18, 16), (16, 19), (12, 21),
                   (8, 19), (6, 16), (6, 12), (8, 8), (12, 3)), ((9, 15), (10, 17), (12, 18))))
draw_icon("lamp", (((8, 4), (16, 4), (20, 13), (4, 13), (8, 4)),
                   ((12, 13), (12, 20)), ((8, 20), (16, 20))))
draw_icon("moon", (((19.5, 15), (17, 16), (13, 16), (9, 13), (7.5, 9), (8.5, 4),
                   (5, 7), (3.5, 11), (4.5, 16), (8, 19.5), (13, 21), (17, 19), (19.5, 15)),))
draw_icon("door", (((5, 21), (5, 4), (18, 4), (18, 21)), ((3, 21), (21, 21)),
                   ((13.5, 13), (14.5, 13))))
draw_icon("box", (((4, 8), (12, 4), (20, 8), (20, 17), (12, 21), (4, 17), (4, 8)),
                  ((4, 8), (12, 12), (20, 8)), ((12, 12), (12, 21)), ((8, 6), (16, 10))))
draw_icon("book", (((8, 4), (8, 20)), ((11, 9), (16, 9)), ((11, 13), (16, 13))),
          boxes=((4, 3, 20, 21, 2),))
draw_icon("download", (((12, 4), (12, 15)), ((8, 11), (12, 15), (16, 11)),
                       ((4, 15), (4, 20), (20, 20), (20, 15))))
draw_icon("upload", (((12, 16), (12, 5)), ((8, 9), (12, 5), (16, 9)),
                     ((4, 15), (4, 20), (20, 20), (20, 15))))

for size, filename in ((192, "icon-192.png"), (512, "icon-512.png"), (48, "favicon.png")):
    background = Image.new("RGB", (size, size), "#294b3b")
    dim = round(size * 0.54)
    mark = Image.open(assets / "brand.png").resize((dim, dim), Image.Resampling.LANCZOS)
    offset = (size - dim) // 2
    background.paste(mark, (offset, offset), mark)
    background.save(assets / filename, optimize=True)

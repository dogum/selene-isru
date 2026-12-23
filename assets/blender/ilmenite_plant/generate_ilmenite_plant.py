"""Generate the original SELENE ilmenite plant: beneficiation, and hydrogen reduction.

Run from the repository root:
    pnpm asset:ilmenite

or, for an uncompressed preview, with the `bpy` wheel instead of a Blender install:
    uv run --no-project --python 3.13 --with bpy==5.2.* python assets/blender/ilmenite_plant/generate_ilmenite_plant.py

Only Blender primitives and procedural materials are used. No downloaded mesh,
texture, font, paid asset, or restrictively licensed source is required.
"""

from __future__ import annotations

import json
import math
import sys
import tempfile
from collections.abc import Callable
from pathlib import Path

import bpy

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parents[2]
MODEL_DIR = REPO_ROOT / "packages" / "app" / "src" / "assets" / "models"
sys.path.insert(0, str(SCRIPT_DIR.parent))
sys.path.insert(0, str(SCRIPT_DIR.parent / "mre_reactor"))
import generate_mre_reactor as shapes  # noqa: E402
from generate_mre_reactor import (  # noqa: E402
    add_box,
    add_cone,
    add_cylinder,
    add_empty,
    add_strut,
    export_glb,
    make_material,
    reset_scene,
)
from refine_equipment import finish_equipment  # noqa: E402

Point = tuple[float, float, float]
ALONG_X = (0.0, math.pi / 2, 0.0)
ALONG_Y = (math.pi / 2, 0.0, 0.0)


_bevel = shapes.apply_bevel


def light_bevel(obj: bpy.types.Object, width: float, segments: int = 1) -> None:
    """One chamfer an edge, and none where it would not show: this plant has some 700 parts."""
    if width >= 0.02:
        _bevel(obj, width, 2 if width >= 0.08 else 1)


shapes.apply_bevel = light_bevel


def add_torus(
    name: str, major: float, minor: float, location: Point, material: bpy.types.Material, *,
    rotation: Point = (0.0, 0.0, 0.0), parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    """Bands and hoops: as many segments as their size on screen needs."""
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major, minor_radius=minor, major_segments=28 if major > 0.5 else 16 if major > 0.2 else 8,
        minor_segments=5 if minor > 0.03 else 4, location=location, rotation=rotation,
    )
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(material)
    if parent is not None:
        shapes.parent_keep_world(obj, parent)
    return obj


class Kit:
    """Shared coatings and the small assemblies both halves of the plant repeat."""

    def __init__(self, root_name: str, asset_id: str) -> None:
        self.root = add_empty(root_name, (0.0, 0.0, 0.0))
        self.root["selene_asset"] = asset_id
        self.root["generator"] = "assets/blender/ilmenite_plant/generate_ilmenite_plant.py"
        self.root["license"] = "CC0-1.0"
        self.root["units"] = "meters"
        self.foundation = make_material("ILM_Foundation", (0.115, 0.122, 0.128, 1.0), metallic=0.08, roughness=0.9)
        self.frame = make_material("ILM_Frame", (0.09, 0.115, 0.14, 1.0), metallic=0.78, roughness=0.29)
        self.vessel = make_material("ILM_Vessel", (0.30, 0.34, 0.37, 1.0), metallic=0.74, roughness=0.32)
        self.insulation = make_material("ILM_Insulation", (0.56, 0.58, 0.58, 1.0), metallic=0.26, roughness=0.6)
        self.white = make_material("ILM_ThermalWhite", (0.7, 0.72, 0.7, 1.0), metallic=0.0, roughness=0.62)
        self.orange = make_material("ILM_SafetyOrange", (0.82, 0.22, 0.045, 1.0), metallic=0.2, roughness=0.42)
        self.copper = make_material("ILM_Copper", (0.58, 0.18, 0.045, 1.0), metallic=0.86, roughness=0.27)
        self.dark = make_material("ILM_DarkService", (0.025, 0.032, 0.042, 1.0), metallic=0.48, roughness=0.5)
        self.belt = make_material("ILM_Belt", (0.035, 0.035, 0.038, 1.0), metallic=0.0, roughness=0.88)
        self.residue = make_material("ILM_Residue", (0.055, 0.05, 0.05, 1.0), metallic=0.25, roughness=0.9)
        self.water = make_material("ILM_WaterLine", (0.03, 0.17, 0.33, 1.0), metallic=0.25, roughness=0.4)
        self.oxygen = make_material("ILM_OxygenLine", (0.16, 0.42, 0.52, 1.0), metallic=0.2, roughness=0.42)
        self.status = make_material(
            "ILM_StatusLight", (0.025, 0.44, 0.62, 1.0), metallic=0.1, roughness=0.25,
            emission=(0.02, 0.62, 1.0, 1.0), emission_strength=2.8,
        )

    def hot(self) -> bpy.types.Material:
        return make_material(
            "ILM_HotMelt", (0.75, 0.09, 0.02, 1.0), metallic=0.05, roughness=0.35,
            emission=(1.0, 0.13, 0.012, 1.0), emission_strength=1.8,
        )

    def slab(self, width: float, depth: float) -> None:
        add_box("ILM_FoundationPad", (width, depth, 0.34), (0, 0, 0.17), self.foundation, bevel=0.08, parent=self.root)
        for sx in (-1, 1):
            for sy in (-1, 1):
                for turn in (False, True):
                    size = (0.9, 0.14, 0.04) if turn else (0.14, 0.9, 0.04)
                    shift = (0.45, 0.0) if turn else (-0.07, 0.45)
                    add_box(
                        f"ILM_PadMark_{sx}_{sy}_{turn}", size,
                        (sx * (width / 2 - 0.3 - shift[0]), sy * (depth / 2 - 0.3 - shift[1]), 0.35),
                        self.orange, bevel=0.01, parent=self.root,
                    )

    def pipe(self, name: str, points: list[Point], radius: float, material: bpy.types.Material, parent: bpy.types.Object | None = None) -> None:
        """Straight runs with a rounded elbow at every bend."""
        parent = parent or self.root
        for i, (a, b) in enumerate(zip(points, points[1:])):
            add_strut(f"{name}_Run_{i + 1}", a, b, radius, material, parent, vertices=12)
            if i > 0:
                bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=6, location=a, radius=radius * 1.12)
                elbow = bpy.context.object
                elbow.name = f"{name}_Elbow_{i}"
                elbow.data.materials.append(material)
                elbow.parent = parent
                elbow.matrix_parent_inverse = parent.matrix_world.inverted()

    def frame_tower(self, name: str, center: tuple[float, float], size: tuple[float, float], z0: float, z1: float, decks: list[float]) -> None:
        cx, cy = center
        hx, hy = size[0] / 2, size[1] / 2
        corners = [(cx - hx, cy - hy), (cx + hx, cy - hy), (cx + hx, cy + hy), (cx - hx, cy + hy)]
        for i, (x, y) in enumerate(corners):
            add_box(f"{name}_Post_{i}", (0.18, 0.18, z1 - z0), (x, y, (z0 + z1) / 2), self.frame, bevel=0.02, parent=self.root)
            add_box(f"{name}_BasePlate_{i}", (0.44, 0.44, 0.07), (x, y, z0 + 0.03), self.dark, bevel=0.015, parent=self.root)
        levels = [z0 + 0.1, *decks, z1]
        for z in levels[1:]:
            for i in range(4):
                (x0, y0), (x1, y1) = corners[i], corners[(i + 1) % 4]
                add_box(
                    f"{name}_Beam_{z:.1f}_{i}", (abs(x1 - x0) + 0.16 if x1 != x0 else 0.13, abs(y1 - y0) + 0.16 if y1 != y0 else 0.13, 0.16),
                    ((x0 + x1) / 2, (y0 + y1) / 2, z), self.frame, bevel=0.02, parent=self.root,
                )
        # Diagonal bracing on the two long faces, alternating so it reads as a truss.
        for k, (low, high) in enumerate(zip(levels, levels[1:])):
            for side, (a, b) in enumerate(((0, 1), (3, 2))):
                start, end = (a, b) if (k + side) % 2 == 0 else (b, a)
                add_strut(f"{name}_Brace_{k}_{side}", (*corners[start], low), (*corners[end], high), 0.05, self.frame, self.root, vertices=8)

    def deck(self, name: str, center: Point, size: tuple[float, float], open_side: str = "") -> None:
        """Grated platform with a kick plate and two handrails."""
        x, y, z = center
        hx, hy = size[0] / 2, size[1] / 2
        add_box(f"{name}_Grating", (size[0], size[1], 0.06), center, self.dark, bevel=0.01, parent=self.root)
        n = max(2, int(size[0] / 0.3))
        for i in range(n):
            add_box(f"{name}_Bar_{i}", (0.035, size[1], 0.03), (x - hx + (i + 0.5) * size[0] / n, y, z + 0.04), self.frame, bevel=0, parent=self.root)
        edges = {"s": ((-hx, -hy), (hx, -hy)), "n": ((-hx, hy), (hx, hy)), "w": ((-hx, -hy), (-hx, hy)), "e": ((hx, -hy), (hx, hy))}
        for side, ((ax, ay), (bx, by)) in edges.items():
            if side in open_side:
                continue
            for h in (0.55, 1.05):
                add_strut(f"{name}_Rail_{side}_{h}", (x + ax, y + ay, z + h), (x + bx, y + by, z + h), 0.03, self.orange if h > 1 else self.frame, self.root, vertices=8)
            count = max(2, round(math.dist((ax, ay), (bx, by)) / 0.9) + 1)
            for i in range(count):
                u = i / (count - 1)
                px, py = x + ax + (bx - ax) * u, y + ay + (by - ay) * u
                add_strut(f"{name}_Post_{side}_{i}", (px, py, z), (px, py, z + 1.05), 0.028, self.frame, self.root, vertices=8)

    def ladder(self, name: str, x: float, y: float, z0: float, z1: float) -> None:
        for side in (-0.22, 0.22):
            add_strut(f"{name}_Stile_{side}", (x + side, y, z0), (x + side, y, z1), 0.032, self.frame, self.root, vertices=8)
        for i in range(int((z1 - z0) / 0.32)):
            z = z0 + 0.25 + i * 0.32
            add_strut(f"{name}_Rung_{i}", (x - 0.22, y, z), (x + 0.22, y, z), 0.022, self.frame, self.root, vertices=8)

    def cabinet(self, name: str, x: float, y: float, facing: float = -1.0) -> None:
        add_box(f"{name}_ControlCabinet", (1.05, 0.6, 1.4), (x, y, 1.04), self.insulation, bevel=0.06, parent=self.root)
        add_box(f"{name}_CabinetFace", (0.76, 0.05, 0.96), (x, y + facing * 0.31, 1.08), self.dark, bevel=0.03, parent=self.root)
        for i in range(3):
            add_cylinder(
                f"{name}_CabinetLamp_{i}", 0.055, 0.04, (x - 0.2 + i * 0.2, y + facing * 0.35, 1.36),
                self.status if i == 0 else self.orange, vertices=12, bevel=0.01, rotation=ALONG_Y, parent=self.root,
            )

    def motor(self, name: str, center: Point, rotation: Point, scale: float = 1.0, parent: bpy.types.Object | None = None) -> None:
        parent = parent or self.root
        add_cylinder(f"{name}_Motor", 0.2 * scale, 0.52 * scale, center, self.orange, vertices=20, bevel=0.03, rotation=rotation, parent=parent)
        add_cylinder(f"{name}_MotorCap", 0.215 * scale, 0.1 * scale, center, self.dark, vertices=20, bevel=0.015, rotation=rotation, parent=parent)


def pyramid(name: str, top: tuple[float, float], bottom: tuple[float, float], height: float, center: Point, material: bpy.types.Material, parent: bpy.types.Object, *, wall: float = 0.05) -> bpy.types.Object:
    """Open four-sided chute or hopper, wide at the top; `center` is the middle of its lower opening."""
    verts = [
        (sx * w / 2, sy * d / 2, z)
        for (w, d), z in ((bottom, 0.0), (top, height))
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))
    ]
    faces = [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material)
    bpy.context.view_layer.objects.active = obj
    shell = obj.modifiers.new("Plate wall", "SOLIDIFY")
    shell.thickness = wall
    shell.offset = 0
    bpy.ops.object.modifier_apply(modifier=shell.name)
    obj.location = center
    shapes.parent_keep_world(obj, parent)
    return obj


def beneficiation() -> None:
    """Receiving hopper, belt, screens and magnetic drum; a crusher and mill for a rock feed."""
    k = Kit("IlmeniteBeneficiation", "ilmenite-beneficiation")
    root = k.root
    k.slab(10.4, 9.2)

    # The hauler tips here, on the service side.
    hx, hy = -3.95, -3.35
    pyramid("ILM_IntakeBin", (2.3, 2.0), (0.7, 0.7), 1.15, (hx, hy, 0.72), k.frame, root)
    for i in range(7):
        add_box(f"ILM_Grizzly_{i}", (0.06, 1.96, 0.1), (hx - 0.96 + i * 0.32, hy, 1.86), k.orange if i in (0, 6) else k.dark, bevel=0.01, parent=root)
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_strut(f"ILM_BinLeg_{sx}_{sy}", (hx + sx * 1.0, hy + sy * 0.85, 0.34), (hx + sx * 0.95, hy + sy * 0.8, 1.6), 0.07, k.frame, root, vertices=10)
    add_box("ILM_BinRim", (2.44, 0.1, 0.16), (hx, hy - 1.0, 1.84), k.orange, bevel=0.02, parent=root)

    # Covered belt up the front of the plant to the head of the tower.
    a, b = (-3.95, -3.35, 0.72), (2.15, -3.35, 6.0)
    length = math.dist(a, b)
    pitch = math.atan2(b[2] - a[2], b[0] - a[0])
    mid = tuple((p + q) / 2 for p, q in zip(a, b))
    add_box("ILM_BeltDeck", (length, 0.66, 0.05), mid, k.belt, bevel=0.01, rotation=(0, -pitch, 0), parent=root)
    for side in (-0.38, 0.38):
        add_box(f"ILM_BeltStringer_{side}", (length, 0.09, 0.3), (mid[0], mid[1] + side, mid[2]), k.frame, bevel=0.02, rotation=(0, -pitch, 0), parent=root)
    n = 11
    for i in range(n):
        u = (i + 0.7) / (n + 0.4)
        x, z = a[0] + (b[0] - a[0]) * u, a[2] + (b[2] - a[2]) * u
        add_cylinder(f"ILM_BeltIdler_{i}", 0.055, 0.7, (x + 0.06, hy, z - 0.09), k.dark, vertices=10, bevel=0.01, rotation=ALONG_Y, parent=root)
        if i >= 3:
            add_torus(f"ILM_BeltHood_{i}", 0.4, 0.028, (x, hy, z + 0.02), k.white, rotation=(0, math.pi / 2 - pitch, 0), parent=root)
    for i, u in enumerate((0.36, 0.66)):
        x, z = a[0] + (b[0] - a[0]) * u, a[2] + (b[2] - a[2]) * u
        for side in (-0.55, 0.55):
            add_strut(f"ILM_BeltTrestle_{i}_{side}", (x, hy + side * 1.15, 0.34), (x, hy + side * 0.72, z - 0.1), 0.065, k.frame, root, vertices=10)
        add_strut(f"ILM_BeltTie_{i}", (x, hy - 0.5, z * 0.55), (x, hy + 0.5, z * 0.55), 0.045, k.frame, root, vertices=8)
    k.motor("ILM_BeltDrive", (2.2, hy - 0.62, 6.02), ALONG_Y, 1.1)
    add_cylinder("ILM_BeltHeadPulley", 0.2, 0.72, (2.15, hy, 5.98), k.dark, vertices=20, bevel=0.02, rotation=ALONG_Y, parent=root)

    # Sizing and separation tower: screens over a magnetic drum.
    tx, ty = 2.75, -1.55
    k.frame_tower("ILM_Tower", (tx, ty), (3.1, 3.0), 0.34, 7.0, [2.35, 4.35])
    k.deck("ILM_UpperDeck", (tx, ty, 4.45), (3.5, 3.4), open_side="s")
    k.deck("ILM_LowerDeck", (tx - 0.1, ty + 1.95, 2.42), (3.3, 1.1), open_side="s")
    k.ladder("ILM_TowerLadder", tx - 1.2, ty + 1.72, 0.34, 5.4)
    add_box("ILM_TowerRoof", (3.5, 3.4, 0.09), (tx, ty, 7.08), k.white, bevel=0.03, parent=root)
    add_box("ILM_FeedBox", (1.7, 1.1, 0.8), (tx, ty - 1.1, 6.05), k.insulation, bevel=0.05, parent=root)
    add_strut("ILM_FeedChute", (2.35, hy + 0.1, 5.98), (tx, ty - 1.25, 5.95), 0.26, k.vessel, root, vertices=16)

    screens = add_empty("ILM_ScreenDeck", (tx, ty + 0.05, 5.2), root)
    for level, z in enumerate((5.42, 5.0)):
        tilt = 0.2
        add_box(f"ILM_ScreenPan_{level}", (2.3, 2.1, 0.07), (tx, ty + 0.05, z), k.dark, bevel=0.01, rotation=(tilt, 0, 0), parent=screens)
        for side in (-1.18, 1.18):
            add_box(f"ILM_ScreenSide_{level}_{side}", (0.09, 2.2, 0.34), (tx + side, ty + 0.05, z + 0.06), k.orange, bevel=0.02, rotation=(tilt, 0, 0), parent=screens)
        for i in range(8):
            add_box(f"ILM_ScreenWire_{level}_{i}", (0.03, 2.08, 0.03), (tx - 0.98 + i * 0.28, ty + 0.05, z + 0.05), k.vessel, bevel=0, rotation=(tilt, 0, 0), parent=screens)
    k.motor("ILM_ScreenShaker", (tx, ty + 0.05, 5.72), ALONG_X, 1.15, screens)
    for sx in (-1.05, 1.05):
        for sy in (-0.85, 0.85):
            for turn in range(4):
                add_torus(f"ILM_Spring_{sx}_{sy}_{turn}", 0.1, 0.022, (tx + sx, ty + sy, 4.56 + turn * 0.075), k.vessel, parent=root)

    pyramid("ILM_SizedChute", (2.0, 1.7), (1.7, 0.34), 0.9, (tx, ty, 3.42), k.vessel, root)
    # The drum turns inside a fixed yoke; its stripes make the motion legible.
    dz = 2.62
    drum = add_empty("ILM_SeparatorDrum", (tx, ty, dz), root)
    add_cylinder("ILM_DrumShell", 0.62, 2.0, (tx, ty, dz), k.vessel, vertices=28, bevel=0.03, rotation=ALONG_X, parent=drum)
    for i in range(8):
        angle = i * math.tau / 8
        add_box(
            f"ILM_DrumPole_{i}", (1.86, 0.16, 0.05), (tx, ty + math.cos(angle) * 0.62, dz + math.sin(angle) * 0.62),
            k.copper if i % 2 else k.dark, bevel=0.012, rotation=(angle - math.pi / 2, 0, 0), parent=drum,
        )
    for side in (-1, 1):
        add_box(f"ILM_DrumYoke_{side}", (0.14, 1.5, 1.0), (tx + side * 1.14, ty, dz - 0.2), k.orange, bevel=0.05, parent=root)
        add_cylinder(f"ILM_DrumBearing_{side}", 0.2, 0.2, (tx + side * 1.26, ty, dz), k.dark, vertices=20, bevel=0.03, rotation=ALONG_X, parent=root)
    k.motor("ILM_DrumDrive", (tx + 1.62, ty, dz), ALONG_X, 1.1)

    # Concentrate leaves east for the reactor; everything else goes south to the heap.
    pyramid("ILM_ConcentrateChute", (1.7, 0.55), (0.6, 0.5), 0.75, (tx + 0.1, ty - 0.52, 1.18), k.copper, root)
    add_strut("ILM_ConcentrateSpout", (tx + 0.15, ty - 0.5, 1.3), (3.85, -1.75, 1.0), 0.2, k.copper, root, vertices=16)
    pyramid("ILM_TailingsChute", (1.8, 0.7), (0.9, 0.6), 0.75, (tx, ty + 0.5, 1.18), k.dark, root)
    add_strut("ILM_TailingsSpout", (tx - 0.1, ty + 0.45, 1.3), (0.75, -2.9, 0.98), 0.23, k.dark, root, vertices=16)
    add_box("ILM_TailingsBoot", (1.0, 0.9, 0.62), (0.7, -3.15, 0.72), k.frame, bevel=0.05, parent=root)
    add_box("ILM_ConcentrateBoot", (0.8, 0.8, 0.62), (3.95, -1.85, 0.68), k.frame, bevel=0.05, parent=root)

    # Concentrate bin, a day's buffer ahead of the reactor.
    add_cylinder("ILM_BinBarrel", 0.92, 2.1, (3.9, 2.2, 3.05), k.insulation, vertices=24, bevel=0.06, parent=root)
    add_cone("ILM_BinCone", 0.28, 0.9, 0.95, (3.9, 2.2, 1.55), k.vessel, root)
    add_cone("ILM_BinCap", 0.92, 0.35, 0.34, (3.9, 2.2, 4.26), k.white, root)
    for z in (2.2, 3.85):
        add_torus(f"ILM_BinBand_{z}", 0.93, 0.045, (3.9, 2.2, z), k.frame, parent=root)
    for i in range(4):
        angle = i * math.tau / 4 + math.pi / 4
        x, y = 3.9 + math.cos(angle) * 0.86, 2.2 + math.sin(angle) * 0.86
        add_strut(f"ILM_BinLeg_{i}", (x, y, 0.34), (x, y, 2.4), 0.07, k.frame, root, vertices=10)
    k.pipe("ILM_BinFeed", [(tx + 0.9, ty + 1.2, 5.0), (3.7, 0.6, 5.0), (3.9, 2.2, 4.4)], 0.13, k.vessel)

    # Crusher and mill: only a rock feed uses them.
    mill = add_empty("ILM_MillRoot", (-2.0, 1.9, 1.7), root)
    shell = add_empty("ILM_MillShell", (-2.0, 1.9, 1.85), mill)
    add_cylinder("ILM_MillBarrel", 0.98, 2.3, (-2.0, 1.9, 1.85), k.vessel, vertices=28, bevel=0.06, rotation=ALONG_X, parent=shell)
    for i in range(10):
        angle = i * math.tau / 10
        add_box(
            f"ILM_MillLifter_{i}", (2.14, 0.13, 0.07), (-2.0, 1.9 + math.cos(angle) * 0.99, 1.85 + math.sin(angle) * 0.99),
            k.orange if i % 5 == 0 else k.dark, bevel=0.015, rotation=(angle - math.pi / 2, 0, 0), parent=shell,
        )
    add_torus("ILM_MillGear", 1.04, 0.09, (-2.9, 1.9, 1.85), k.dark, rotation=ALONG_X, parent=shell)
    for side in (-1, 1):
        add_box(f"ILM_MillPedestal_{side}", (0.42, 1.2, 1.35), (-2.0 + side * 1.5, 1.9, 1.0), k.frame, bevel=0.07, parent=mill)
        add_cylinder(f"ILM_MillTrunnion_{side}", 0.3, 0.5, (-2.0 + side * 1.42, 1.9, 1.85), k.dark, vertices=24, bevel=0.03, rotation=ALONG_X, parent=mill)
    k.motor("ILM_MillDrive", (-3.1, 0.62, 0.9), ALONG_X, 1.5, mill)
    add_box("ILM_CrusherBody", (1.0, 1.05, 1.3), (-4.3, 1.9, 2.05), k.orange, bevel=0.07, parent=mill)
    pyramid("ILM_CrusherMouth", (1.35, 1.35), (0.85, 0.85), 0.6, (-4.3, 1.9, 2.7), k.frame, mill)
    for sy in (-0.4, 0.4):
        add_box(f"ILM_CrusherLeg_{sy}", (0.8, 0.16, 1.1), (-4.3, 1.9 + sy, 0.88), k.frame, bevel=0.03, parent=mill)
    add_cylinder("ILM_CrusherFlywheel", 0.55, 0.14, (-4.3, 1.28, 2.1), k.dark, vertices=32, bevel=0.03, rotation=ALONG_Y, parent=mill)
    add_strut("ILM_MillDischarge", (-0.35, 1.9, 1.85), (tx - 1.5, ty + 1.1, 4.7), 0.17, k.vessel, mill, vertices=16)

    k.cabinet("ILM_Sizing", -0.4, 3.75, 1.0)
    add_cylinder("ILM_BeaconMast", 0.05, 0.9, (tx + 1.5, ty + 1.4, 7.5), k.frame, vertices=10, bevel=0.01, parent=root)
    add_cylinder("ILM_BeaconLamp", 0.11, 0.24, (tx + 1.5, ty + 1.4, 8.02), k.status, vertices=16, bevel=0.04, parent=root)


def reduction() -> None:
    """Three-stage fluidized bed with its hydrogen loop, condenser, and water electrolyzer."""
    k = Kit("IlmeniteReduction", "ilmenite-reduction")
    root = k.root
    hot = k.hot()
    k.slab(10.4, 7.8)

    # Bucket elevator: concentrate arrives low and enters the bed at the top.
    ex, ey = -4.0, 1.5
    add_box("ILM_ElevatorCasing", (0.72, 0.62, 8.0), (ex, ey, 4.45), k.white, bevel=0.05, parent=root)
    for z in (1.6, 3.1, 4.6, 6.1, 7.6):
        add_box(f"ILM_ElevatorFlange_{z}", (0.84, 0.74, 0.09), (ex, ey, z), k.frame, bevel=0.02, parent=root)
    add_box("ILM_ElevatorHead", (1.0, 0.8, 0.8), (ex + 0.1, ey, 8.65), k.orange, bevel=0.1, parent=root)
    add_box("ILM_ElevatorBoot", (1.15, 1.05, 1.0), (ex, ey, 0.84), k.frame, bevel=0.07, parent=root)
    pyramid("ILM_ElevatorIntake", (1.15, 1.0), (0.7, 0.6), 0.5, (ex + 0.05, ey + 0.55, 1.36), k.frame, root)
    k.motor("ILM_ElevatorDrive", (ex + 0.1, ey - 0.62, 8.65), ALONG_Y, 1.15)

    bx, by = -1.5, 0.35
    k.pipe("ILM_FeedLeg", [(ex + 0.5, ey, 8.55), (bx - 0.35, by + 0.25, 7.75), (bx - 0.2, by + 0.15, 7.2)], 0.17, k.vessel)

    # Three beds, one above the other, in an insulated column.
    add_cone("ILM_GasPlenum", 0.45, 1.12, 0.8, (bx, by, 1.42), k.vessel, root)
    for stage, z in enumerate((2.62, 4.22, 5.82)):
        add_cylinder(f"ILM_BedStage_{stage + 1}", 1.14, 1.46, (bx, by, z), k.insulation, vertices=32, bevel=0.05, parent=root)
        for edge in (-0.75, 0.75):
            add_cylinder(f"ILM_StageFlange_{stage + 1}_{edge}", 1.3, 0.1, (bx, by, z + edge), k.frame, vertices=32, bevel=0.02, parent=root)
        for i in range(16):
            angle = i * math.tau / 16
            add_cylinder(f"ILM_StageBolt_{stage + 1}_{i}", 0.04, 0.24, (bx + math.cos(angle) * 1.23, by + math.sin(angle) * 1.23, z + 0.78), k.dark, vertices=8, bevel=0, parent=root)
        # Sight ports face the service side.
        for i, angle in enumerate((-2.25, -1.57, -0.89)):
            px, py = bx + math.cos(angle) * 1.14, by + math.sin(angle) * 1.14
            add_cylinder(f"ILM_PortRim_{stage + 1}_{i}", 0.25, 0.16, (px, py, z), k.dark, vertices=24, bevel=0.03, rotation=(math.pi / 2, 0, angle + math.pi / 2), parent=root)
            add_cylinder(f"ILM_SightPort_{stage + 1}_{i}", 0.175, 0.2, (px, py, z), hot, vertices=24, bevel=0.02, rotation=(math.pi / 2, 0, angle + math.pi / 2), parent=root)
    add_cone("ILM_Freeboard", 1.14, 0.62, 0.62, (bx, by, 6.98), k.vessel, root)
    add_cylinder("ILM_GasCollar", 0.6, 0.3, (bx, by, 7.38), k.frame, vertices=32, bevel=0.04, parent=root)
    k.frame_tower("ILM_BedFrame", (bx, by), (3.2, 3.2), 0.34, 6.75, [2.0, 3.45, 5.05])
    k.deck("ILM_BedDeckLow", (bx, by - 1.95, 3.52), (3.5, 0.95), open_side="n")
    k.deck("ILM_BedDeckHigh", (bx, by - 1.95, 5.12), (3.5, 0.95), open_side="n")
    k.ladder("ILM_BedLadder", bx + 1.35, by - 2.46, 0.34, 6.1)

    # Off-gas: cyclone, then the condenser that takes the water out.
    cx, cy = 0.95, 1.55
    k.pipe("ILM_OffGas", [(bx, by, 7.5), (bx, by, 7.95), (cx - 0.35, cy, 7.95), (cx - 0.35, cy, 6.3)], 0.2, k.vessel)
    add_cylinder("ILM_CycloneBarrel", 0.52, 1.25, (cx, cy, 5.95), k.vessel, vertices=32, bevel=0.05, parent=root)
    add_cone("ILM_CycloneCone", 0.13, 0.5, 1.35, (cx, cy, 4.65), k.vessel, root)
    add_strut("ILM_CycloneDipleg", (cx, cy, 4.05), (bx + 1.0, by + 0.35, 3.05), 0.1, k.vessel, root, vertices=12)
    for sy in (-0.42, 0.42):
        add_strut(f"ILM_CycloneBrace_{sy}", (bx + 1.6, by + 1.6, 5.05), (cx, cy + sy, 5.6), 0.05, k.frame, root, vertices=8)
    add_cylinder("ILM_CondenserShell", 0.46, 2.6, (3.0, 1.75, 3.05), k.white, vertices=24, bevel=0.08, rotation=ALONG_X, parent=root)
    for x in (1.85, 4.15):
        add_cylinder(f"ILM_CondenserFlange_{x}", 0.56, 0.12, (x, 1.75, 3.05), k.frame, vertices=24, bevel=0.02, rotation=ALONG_X, parent=root)
    for x in (2.25, 3.75):
        add_box(f"ILM_CondenserSaddle_{x}", (0.2, 0.9, 2.3), (x, 1.75, 1.49), k.frame, bevel=0.03, parent=root)
    k.pipe("ILM_WetGas", [(cx, cy, 6.55), (cx, cy, 7.0), (2.1, 1.75, 7.0), (2.1, 1.75, 3.5)], 0.15, k.vessel)
    for i, x in enumerate((1.6, 3.35)):
        add_box(f"ILM_RadiatorPanel_{i + 1}", (1.65, 0.09, 2.5), (x + 0.4, 3.3, 3.2), k.white, bevel=0.02, parent=root)
        add_strut(f"ILM_RadiatorMast_{i + 1}", (x + 0.4, 3.3, 0.34), (x + 0.4, 3.3, 2.0), 0.07, k.frame, root, vertices=10)
    k.pipe("ILM_RadiatorFeed", [(4.3, 1.75, 3.05), (4.75, 1.75, 3.05), (4.75, 3.2, 3.05), (4.55, 3.3, 3.05)], 0.07, k.copper)

    # Condensate drum between the condenser and the stacks.
    add_cylinder("ILM_WaterDrum", 0.55, 1.5, (1.35, -0.25, 1.35), k.vessel, vertices=32, bevel=0.16, parent=root)
    for z in (0.95, 1.75):
        add_torus(f"ILM_WaterBand_{z}", 0.56, 0.035, (1.35, -0.25, z), k.water, parent=root)
    k.pipe("ILM_WaterDown", [(2.6, 1.75, 2.62), (2.6, 0.7, 2.62), (1.35, -0.25, 2.62), (1.35, -0.25, 2.05)], 0.07, k.water)
    k.pipe("ILM_WaterFeed", [(1.35, -0.8, 0.85), (1.35, -1.35, 0.85), (2.0, -1.35, 0.85)], 0.07, k.water)

    # Electrolyzer: six stacks on one skid, shown as the engine's water flow needs them.
    add_box("ILM_StackSkid", (3.5, 2.3, 0.16), (3.3, -1.95, 0.44), k.frame, bevel=0.04, parent=root)
    for i in range(6):
        x = 2.15 + (i % 3) * 1.12
        y = -1.45 if i < 3 else -2.5
        stack = add_empty(f"ILM_Stack_{i + 1:02d}", (x, y, 0.52), root)
        for z in (0.6, 1.72):
            add_box(f"ILM_StackPlate_{i + 1}_{z}", (0.86, 0.72, 0.12), (x, y, z), k.orange, bevel=0.025, parent=stack)
        for j in range(8):
            add_box(f"ILM_StackCell_{i + 1}_{j}", (0.7, 0.58, 0.07), (x, y, 0.75 + j * 0.115), k.copper if j % 2 else k.dark, bevel=0.01, parent=stack)
        for sx in (-0.37, 0.37):
            for sy in (-0.3, 0.3):
                add_strut(f"ILM_StackRod_{i + 1}_{sx}_{sy}", (x + sx, y + sy, 0.55), (x + sx, y + sy, 1.86), 0.024, k.vessel, stack, vertices=8)
        add_cylinder(f"ILM_StackLamp_{i + 1}", 0.05, 0.09, (x + 0.25, y - 0.2, 1.82), k.status, vertices=12, bevel=0.01, parent=stack)
        add_strut(f"ILM_StackRiser_{i + 1}", (x, y, 1.75), (x, y, 2.3), 0.05, k.vessel, stack, vertices=10)
    for y in (-1.45, -2.5):
        add_strut(f"ILM_StackHeader_{y}", (1.85, y, 2.3), (4.75, y, 2.3), 0.08, k.vessel, root, vertices=16)
        for x in (1.9, 4.7):
            add_strut(f"ILM_HeaderPost_{x}_{y}", (x, y, 0.5), (x, y, 2.3), 0.045, k.frame, root, vertices=8)

    # Oxygen leaves north for the tank farm; hydrogen goes back to the bed.
    k.pipe("ILM_OxygenLine", [(4.75, -1.45, 2.3), (4.95, -0.2, 2.3), (4.95, 3.1, 2.3), (4.6, 3.55, 0.75)], 0.09, k.oxygen)
    add_cylinder("ILM_OxygenManifold", 0.24, 0.6, (4.6, 3.55, 0.62), k.frame, vertices=24, bevel=0.05, parent=root)
    k.pipe("ILM_HydrogenReturn", [(1.85, -2.5, 2.3), (0.55, -2.5, 2.3), (0.55, -2.5, 1.35)], 0.09, k.orange)
    blower = (0.35, -2.5, 0.98)
    add_cylinder("ILM_BlowerCasing", 0.46, 0.34, blower, k.vessel, vertices=24, bevel=0.06, rotation=ALONG_X, parent=root)
    add_box("ILM_BlowerBase", (0.95, 0.8, 0.22), (0.2, -2.5, 0.45), k.frame, bevel=0.03, parent=root)
    k.motor("ILM_BlowerDrive", (-0.2, -2.5, 0.98), ALONG_X, 1.3)
    fan = add_empty("ILM_BlowerFan", (0.56, -2.5, 0.98), root)
    for i in range(6):
        angle = i * math.tau / 6
        add_box(f"ILM_BlowerBlade_{i}", (0.05, 0.1, 0.3), (0.56, -2.5 - math.sin(angle) * 0.2, 0.98 + math.cos(angle) * 0.2), k.orange, bevel=0.01, rotation=(angle, 0, 0), parent=fan)
    # Electric heater on the way into the plenum.
    add_cylinder("ILM_GasHeater", 0.34, 1.5, (-0.35, -1.75, 1.5), k.insulation, vertices=28, bevel=0.06, parent=root)
    add_torus("ILM_HeaterBand", 0.35, 0.05, (-0.35, -1.75, 1.75), hot, parent=root)
    k.pipe("ILM_LoopGas", [(0.35, -2.2, 1.35), (0.2, -1.75, 2.55), (-0.35, -1.75, 2.55), (-0.35, -1.75, 2.2)], 0.09, k.vessel)
    k.pipe("ILM_HotGas", [(-0.35, -1.6, 0.85), (-0.7, -0.6, 0.85), (bx, by, 1.05)], 0.12, k.copper)

    # Spent solids: iron, rutile and gangue, cooled and dropped in a skip.
    k.pipe("ILM_SpentLeg", [(bx - 0.5, by - 0.5, 1.7), (-2.75, -1.35, 1.95), (-3.55, -2.35, 1.6)], 0.16, k.dark)
    add_box("ILM_SkipFloor", (1.7, 1.25, 0.1), (-3.75, -2.75, 0.45), k.orange, bevel=0.02, parent=root)
    for side in (-1, 1):
        add_box(f"ILM_SkipSide_{side}", (1.8, 0.07, 0.72), (-3.75, -2.75 + side * 0.62, 0.78), k.orange, bevel=0.02, parent=root)
        add_box(f"ILM_SkipEnd_{side}", (0.07, 1.24, 0.72), (-3.75 + side * 0.87, -2.75, 0.78), k.orange, bevel=0.02, parent=root)
    add_cone("ILM_SkipResidue", 0.72, 0.1, 0.62, (-3.7, -2.72, 1.05), k.residue, root)

    # Conversion gauge on the lower deck, read from the ground.
    gx, gy, gz = bx - 1.0, by - 2.5, 4.15
    add_cylinder("ILM_Gauge", 0.34, 0.1, (gx, gy, gz), k.white, vertices=24, bevel=0.03, rotation=ALONG_Y, parent=root)
    add_torus("ILM_GaugeRim", 0.34, 0.035, (gx, gy - 0.05, gz), k.frame, rotation=ALONG_Y, parent=root)
    needle = add_empty("ILM_GaugeNeedle", (gx, gy - 0.075, gz), root)
    add_box("ILM_GaugeNeedleBlade", (0.035, 0.03, 0.27), (gx, gy - 0.085, gz + 0.11), k.orange, bevel=0.008, parent=needle)

    k.cabinet("ILM_Reduction", 0.55, 3.2, -1.0)
    add_cylinder("ILM_BeaconMast", 0.05, 0.8, (bx + 1.6, by + 1.6, 7.2), k.frame, vertices=10, bevel=0.01, parent=root)
    add_cylinder("ILM_BeaconLamp", 0.11, 0.24, (bx + 1.6, by + 1.6, 7.7), k.status, vertices=16, bevel=0.04, parent=root)


def write(asset_id: str, build: Callable[[], None]) -> dict[str, int]:
    reset_scene()
    build()
    finish_equipment()
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj["selene_cast_shadow"] = True
            obj["selene_receive_shadow"] = True
    bpy.context.scene["selene_license"] = "CC0-1.0"
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.unit_settings.scale_length = 1.0
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    metrics = {
        "meshObjects": len(meshes),
        "vertices": sum(len(obj.data.vertices) for obj in meshes),
        "triangles": sum(len(face.vertices) - 2 for obj in meshes for face in obj.data.polygons),
    }
    blend = SCRIPT_DIR / f"{asset_id}.blend"
    glb = MODEL_DIR / f"{asset_id}.glb"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend), check_existing=False, compress=True)
    with tempfile.TemporaryDirectory(prefix="selene-ilmenite-") as temp_dir:
        raw = Path(temp_dir) / f"{asset_id}.glb"
        export_glb(raw, optimized=False)
        export_glb(glb, optimized=True)
        sizes = {"blendBytes": blend.stat().st_size, "rawGlbBytes": raw.stat().st_size, "optimizedGlbBytes": glb.stat().st_size}
    return {**sizes, **metrics}


def main() -> None:
    bpy.context.preferences.filepaths.save_version = 0
    metrics = {
        "ilmenite-beneficiation": write("ilmenite-beneficiation", beneficiation),
        "ilmenite-reduction": write("ilmenite-reduction", reduction),
    }
    (SCRIPT_DIR / "asset-metrics.json").write_text(json.dumps(metrics, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()

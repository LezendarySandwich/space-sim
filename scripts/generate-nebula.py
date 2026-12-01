"""Regenerate Orbital’s 64³ R8 interstellar dust volume with NumPy and SciPy."""

from argparse import ArgumentParser
from pathlib import Path

import numpy as np
from scipy.ndimage import map_coordinates


SIZE = 64
RNG = np.random.default_rng(389417)
GRID = RNG.uniform(-1, 1, (64, 64, 64)).astype(np.float32)


def smooth(lo, hi, value):
    t = np.clip((value - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def noise(x, y, z, frequency, offset):
    coordinates = np.stack((z, y, x)) * frequency + np.array(offset)[:, None, None, None]
    cell = np.floor(coordinates)
    t = coordinates - cell
    # Quintic interpolation avoids lattice edges after domain warping.
    t = t**3 * (t * (t * 6 - 15) + 10)
    return map_coordinates(GRID, cell + t, order=1, mode="grid-wrap")


def generate():
    axis = np.linspace(-1, 1, SIZE, dtype=np.float32)
    z, y, x = np.meshgrid(axis, axis, axis, indexing="ij")
    xw = x + 0.045 * noise(x, y, z, 2.7, (9, 7, 12))
    yw = y + 0.105 * noise(x, y, z, 2.3, (17, 13, 5))
    zw = z + 0.095 * noise(x, y, z, 2.1, (5, 11, 17))
    grain = (0.65 * noise(xw, yw, zw, 4, (8, 4, 9))
             + 0.30 * noise(xw, yw, zw, 9, (3, 15, 7))
             + 0.14 * noise(xw, yw, zw, 18, (13, 5, 3)))
    spine_y = -0.073 + 0.34 * np.sin(2.73 * xw + 0.15) + 0.11 * np.sin(5.3 * xw - 0.64)
    spine_z = 0.21 * np.sin(2.96 * xw + 0.62)
    taper = 0.20 + 0.80 * smooth(0.03, 0.45, 1 - np.abs(xw))
    breadth = (1.04 + 0.24 * np.sin(4.8 * xw + 0.4)) * taper
    rel_y, rel_z = (yw - spine_y) / breadth, zw - spine_z
    halo = np.exp(-(rel_y / 0.33)**2 - (rel_z / 0.34)**2)
    density = halo * (0.045 + 0.15 * smooth(-0.25, 0.56, grain))
    # Anisotropic turbulence folds fine dust along the flow of the main ribbon.
    flow = noise(xw * 1.6, rel_y * 4.2, rel_z * 0.55, 3.6, (5, 9, 16))
    ridge = np.exp(-((flow + 0.16 * grain - 0.08) / 0.14)**2)
    density += halo * ridge * (0.35 + 0.43 * smooth(-0.4, 0.5, grain))

    # A bent, wispy shell breaks into curls around pockets of clear space.
    shell = np.sqrt(((yw - spine_y) / (0.25 * breadth))**2 + ((zw - spine_z) / 0.31)**2)
    density += 0.29 * np.exp(-((shell - 0.85 - 0.45 * grain) / 0.18)**2) * smooth(-0.63, 0.37, grain)

    # Each thread twists separately in depth. Local envelopes open the gaps.
    strands = [
        (-0.14, 0.44, -0.12, 0.82, 0.037, 0.95),
        (0.04, 2.25, 0.08, 0.71, 0.030, 0.79),
        (0.16, -0.61, -0.44, 0.55, 0.034, 0.61),
        (-0.31, 3.12, 0.46, 0.41, 0.035, 0.50),
        (-0.09, 3.86, 0.02, 0.45, 0.027, 0.60),
    ]
    for offset, phase, center, reach, width, strength in strands:
        thread_y = spine_y + taper * (offset + 0.097 * np.sin(6.0 * xw + phase)) + 0.03 * grain
        thread_z = spine_z + 0.16 * np.cos(4.7 * xw + phase)
        distance = ((yw - thread_y) / width)**2 + ((zw - thread_z) / (4.1 * width))**2
        length = np.exp(-((xw - center) / reach)**4)
        density += strength * np.exp(-distance) * length * (0.74 + 0.35 * grain)

    branch_y = -0.14 + 0.21 * np.sin(2.8 * xw + 1) - 0.30 * np.sin(3.9 * xw - 0.6)
    branch_z = -0.14 - 0.18 * np.cos(3 * xw)
    branch = np.exp(-((yw - branch_y) / 0.095)**2 - ((zw - branch_z) / 0.14)**2)
    density += 0.37 * branch * np.exp(-((xw + 0.45) / 0.39)**4) * (0.68 + 0.46 * grain)

    for cx, cy, cz, rx, ry, rz in [(-0.53, -0.30, -0.05, 0.23, 0.14, 0.29),
                                     (0.05, 0.04, 0.13, 0.28, 0.12, 0.25),
                                     (0.50, 0.29, 0.07, 0.16, 0.10, 0.22)]:
        pocket = ((xw - cx) / rx)**2 + ((yw - cy) / ry)**2 + ((zw - cz) / rz)**2
        density *= 0.10 + 0.90 * smooth(0.22, 1.7, pocket)

    margin = 1 - np.maximum.reduce([np.abs(x), np.abs(y), np.abs(z)])
    density *= smooth(0.02, 0.23, margin) * smooth(0.015, 0.37, 1 - np.abs(xw + 0.09 * yw + 0.07 * grain))
    return np.rint(255 * np.clip((density - 0.012) / 1.13, 0, 1)).astype(np.uint8)



if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Path to the output R8 volume")
    generate().tofile(parser.parse_args().output)

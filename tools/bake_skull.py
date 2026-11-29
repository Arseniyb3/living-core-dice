"""Bake the paired BoneHub STL files into a WebGL distance and occlusion volume.

Usage: python bake_skull.py SKULL_CRANIAL_MAXILLA.stl SKULL_MANDIBLE.stl skull.png
Requires numpy, scipy and Pillow. See assets/skull/CREDITS.md for source and license.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, maximum_filter
from scipy.spatial import cKDTree


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cranium", type=Path)
    parser.add_argument("mandible", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    record = np.dtype([("normal", "<f4", 3), ("p", "<f4", (3, 3)), ("attr", "<u2")])
    cranium, mandible = [np.fromfile(p, dtype=record, offset=84)["p"] for p in (args.cranium, args.mandible)]
    tri = np.concatenate([cranium, mandible])
    # STL is LPS. The volume looks towards +Z and has superior along +Y.
    tri = tri[:, :, [0, 2, 1]].copy()
    tri[:, :, 2] *= -1
    lo, hi = tri.min(axis=(0, 1)), tri.max(axis=(0, 1))
    size = 169  # 13 by 13 slices
    tri = (tri - (lo + hi) / 2) * ((size - 14) / max(hi - lo)) + (size - 1) / 2
    # Open the bite slightly about the condyles to separate the two tooth rows.
    theta = .13
    rotation = np.array([[1, 0, 0], [0, np.cos(theta), -np.sin(theta)], [0, np.sin(theta), np.cos(theta)]])
    hinge = np.array([84, 77, 85])
    jaw = tri[len(cranium):]
    jaw[:] = (jaw-hinge) @ rotation.T + hinge
    tri = (tri-84)*.95 + np.array([84, 86, 84])
    a, b, c = tri[:, 0], tri[:, 1], tri[:, 2]
    normal = np.cross(b-a, c-a)
    normal /= np.maximum(1e-9, np.linalg.norm(normal, axis=1, keepdims=True))
    # Preserve sub-voxel slopes of the CT mesh in the distance gradient.
    points = np.concatenate([(a+b+c)/3, (a*3+b+c)/5, (a+b*3+c)/5, (a+b+c*3)/5])
    tree = cKDTree(points)
    surface = np.zeros((size, size, size), bool)
    x, y, z = np.rint(points).astype(int).T
    surface[z, y, x] = True
    distance = distance_transform_edt(~surface).astype(np.float32)
    occupancy = np.zeros_like(distance)
    for z in range(size):
        y, x = np.where(distance[z] < 13)
        if not len(x):
            continue
        q = np.column_stack((x, y, np.full_like(y, z)))
        dist, idx = tree.query(q, workers=4)
        along = ((q-points[idx]) * normal[idx % len(normal)]).sum(1)
        # Signed near the bone surface, unsigned outside the narrow band. The
        # shader traces from the exterior and stops at the first zero crossing.
        signed = np.copysign(np.maximum(np.abs(along), dist-.72), along)
        distance[z, y, x] = signed
        occupancy[z, y, x] = (signed <= 0)
    distance = gaussian_filter(distance, .54)
    # The source CT merges the exposed enamel into the alveolar ridge. Restore
    # separate incisal edges, pointed canines and broad premolars along that arch.
    zz, yy, xx = np.ogrid[:size, :size, :size]
    px = np.abs((xx-84)/.95)
    sy, sz = (yy-86)/.95+84, (zz-84)/.95+84
    tooth_mask = np.zeros_like(distance, bool)
    for lower in (False, True):
        if lower:
            py = hinge[1]+(sy-hinge[1])*np.cos(theta)+(sz-hinge[2])*np.sin(theta)
            pz = hinge[2]-(sy-hinge[1])*np.sin(theta)+(sz-hinge[2])*np.cos(theta)
        else:
            py, pz = sy, sz
        arch = 144.8-.064*px*px
        centre_y = 35.8 if lower else 44.7
        front = arch - (1.15 if lower else 0)
        band = np.minimum.reduce(np.broadcast_arrays(23.-px, 4.8-np.abs(py-centre_y), pz-front+4.3))
        distance = np.maximum(distance, np.minimum(band, 2.7))
        for i,(cx,cz,width) in enumerate([(2.55,144.9,2.47),(7.4,142.8,2.24),(11.8,139.1,2.25),(15.2,133.6,2.55),(18.2,127.8,2.6),(20.2,120.7,2.8)]):
            cz -= 1.15 if lower else 0
            dx, dz = px-cx, pz-cz
            a = min(1.19, .091*cx)
            u, w = dx*np.cos(a)-dz*np.sin(a), dx*np.sin(a)+dz*np.cos(a)
            v = (py-centre_y) * (-1 if lower else 1)
            taper = np.clip(1.+(.050 if i==2 else .016)*v, .66, 1.04)
            height = (4.7 if lower else 5.3)+(.65 if i==2 else 0)
            field = ((np.abs(u/(width*taper))**3.1+np.abs(w/(2.15+.22*i))**3.1+np.abs(v/height)**3.1)**(1/3.1)-1)*width
            tooth_mask |= field<1.
            distance = np.minimum(distance, field)
    cover = .32*gaussian_filter(occupancy, 2.3) + .68*gaussian_filter(occupancy, 8)
    # Tight recesses contain more nearby bone. Add directional skylight from
    # the front so open orbits retain their actual bowl and orbital rim.
    front = np.zeros_like(cover)
    for step in (4, 10, 19, 32):
        front[:-step] += maximum_filter(occupancy[step:], size=(1, 3, 3)) * .25
    ao = np.clip(1.14 - .86*cover - .46*front, .22, 1.)
    ao[tooth_mask] = np.maximum(.79, ao[tooth_mask])
    tiles = np.empty((size*13, size*13, 3), np.uint8)
    for z in range(size):
        row, col = divmod(z, 13)
        target = tiles[row*size:(row+1)*size, col*size:(col+1)*size]
        target[:, :, 0] = np.rint(np.clip(128 + distance[z]*7, 0, 255))
        target[:, :, 1] = np.rint(ao[z]*255)
        target[:, :, 2] = 0
    args.output.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(tiles).save(args.output, optimize=True)
    print(f"{len(tri):,} triangles -> {size}³ samples, {args.output.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()

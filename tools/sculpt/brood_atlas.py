"""Bake dorsal normal, height and pigment of the Blender mesh for instanced spiderlings."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from common import *
from mathutils.bvhtree import BVHTree
from mathutils import geometry,noise
import numpy as np

obj=next(o for o in bpy.context.scene.objects if o.type=='MESH')
mesh=obj.data;mesh.calc_loop_triangles()
points=[v.co.copy() for v in mesh.vertices];tris=[tuple(t.vertices) for t in mesh.loop_triangles]
bvh=BVHTree.FromPolygons(points,tris,all_triangles=True)
pigment=mesh.attributes['Pigment'];size=256
data=np.zeros((size,size,4),dtype='float32');color=data.copy()
for y in range(size):
    for x in range(size):
        u=(x+.5)/size;v=(y+.5)/size
        start=V(blender_xyz(((u-.5)*1.82,.92,(v-.5)*1.88)))
        hit,normal,idx,_=bvh.ray_cast(start,V((0,0,-1)),1.1)
        if hit is None:continue
        ids=tris[idx];a,b,c=(points[k] for k in ids)
        mapped=geometry.barycentric_transform(hit,a,b,c,V((1,0,0)),V((0,1,0)),V((0,0,1)))
        n=sum((mesh.vertices[k].normal*w for k,w in zip(ids,mapped)),V((0,0,0))).normalized()
        if n.z<0:n=-n
        col=sum((V(pigment.data[k].color[:3])*w for k,w in zip(ids,mapped)),V((0,0,0)))
        shade=.85+.15*noise.noise(hit*133.)
        occ=0
        for direction in [(.5,.3,.6),(-.4,.58,.43),(.12,-.7,.62)]:
            if bvh.ray_cast(hit+normal*.006,V(direction).normalized(),.22)[0] is not None:occ+=1
        n=game_xyz(n);data[y,x]=(.5+.5*n[0],.5+.5*n[2],clamp(hit.z/.58),1.)
        color[y,x]=(*[max(.008,k*shade*(1.-.12*occ)) for k in col],1.)
def write(name,arr,space):
    im=bpy.data.images.new(name,size,size,alpha=True)
    im.colorspace_settings.name=space;im.alpha_mode='STRAIGHT';im.pixels.foreach_set(arr.ravel())
    im.filepath_raw=str(ROOT/'assets'/'brood'/name);im.file_format='PNG';im.save()
write('sculpt-relief.png',data,'Non-Color');write('sculpt-albedo.png',color,'sRGB')

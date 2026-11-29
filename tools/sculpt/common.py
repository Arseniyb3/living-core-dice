"""Blender authoring helpers. Model coordinates use Three's Y-up convention."""
import bpy
import gzip
import json
import math
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
V = Vector
def blender_xyz(v): return (v[0], -v[2], v[1])
def game_xyz(v): return (v[0], v[2], -v[1])
def clamp(n): return max(0., min(1., n))
def smooth(lo, hi, x):
    t=clamp((x-lo)/(hi-lo))
    return t*t*(3-2*t)

def new_mesh(name, verts, faces):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata([blender_xyz(v) for v in verts], [], faces)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    for p in mesh.polygons: p.use_smooth=True
    return obj

def point_attribute(mesh,name,values,kind):
    attr=mesh.attributes.new(name,kind,'POINT')
    prop={'FLOAT_VECTOR':'vector','FLOAT_COLOR':'color','FLOAT':'value'}[kind]
    arr=[x for value in values for x in value] if kind!='FLOAT' else values
    attr.data.foreach_set(prop,arr)
    return attr

def pigment_material(obj,colors,rough=.83):
    point_attribute(obj.data,'Pigment',[(*c,1.) for c in colors],'FLOAT_COLOR')
    mat=bpy.data.materials.new(obj.name);mat.use_nodes=True
    nodes=mat.node_tree.nodes; links=mat.node_tree.links
    shader=nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value=rough
    source=nodes.new('ShaderNodeVertexColor'); source.layer_name='Pigment'
    links.new(source.outputs['Color'],shader.inputs['Base Color'])
    obj.data.materials.append(mat)

def export_mesh(obj,filename,extras,uv_layer=None):
    mesh=obj.data;mesh.calc_loop_triangles()
    def array(values,n):
        return {'itemSize':n,'type':'Float32Array','normalized':False,
                'array':[round(float(k),5) for v in values for k in v]}
    if uv_layer:
        lookup={};source=[];coords=[];index=[]
        for tri in mesh.loop_triangles:
            for loop in tri.loops:
                i=mesh.loops[loop].vertex_index
                uv=tuple(round(x,5) for x in uv_layer.data[loop].uv)
                key=(i,uv)
                if key not in lookup:
                    lookup[key]=len(source);source.append(i);coords.append(uv)
                index.append(lookup[key])
    else:
        source=list(range(len(mesh.vertices)))
        index=[i for t in mesh.loop_triangles for i in t.vertices]
    attrs={'position':array((game_xyz(mesh.vertices[i].co) for i in source),3),
           'normal':array((game_xyz(mesh.vertices[i].normal) for i in source),3)}
    for name,values,size in extras: attrs[name]=array((values[i] for i in source),size)
    if uv_layer:attrs['uv']=array(coords,2)
    data={'data':{'index':{'type':'Uint32Array' if len(source)>65535 else 'Uint16Array','array':index},'attributes':attrs}}
    dest=ROOT/'assets'/'sculpt'/filename
    dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_bytes(gzip.compress(json.dumps(data,separators=(',',':')).encode(),compresslevel=7,mtime=0))
    print(obj.name,len(mesh.vertices),'verts',len(index)//3,'triangles',flush=True)

def tube(verts,faces,points,radii,sides=10,ellipticity=1.,surface=None):
    first=len(verts);last=None
    for i,p in enumerate(points):
        t=i/(len(points)-1);axis=(points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
        if last is None:
            helper=V((0,1,0)) if abs(axis.y)<.85 else V((1,0,0))
            last=axis.cross(helper).normalized()
        side=(last-axis*last.dot(axis)).normalized();up=axis.cross(side).normalized();last=side
        for j in range(sides):
            a=math.tau*j/sides;n=side*math.cos(a)+up*(ellipticity*math.sin(a))
            v=p+n*radii[i]
            verts.append(v)
            if surface: surface(v,n,t,a)
            if i:
                k=first+i*sides+j;kn=first+i*sides+(j+1)%sides
                faces.append((k-sides,kn-sides,kn,k))
    faces.append(tuple(first+j for j in reversed(range(sides))))
    end=first+(len(points)-1)*sides
    faces.append(tuple(end+j for j in range(sides)))

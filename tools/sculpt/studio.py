"""Pack the editable studio files. Grove takes the face geometry and atlas from DSN."""
import json
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from common import *

def material(name,rough):
    m=bpy.data.materials.new(name);m.use_nodes=True;t=m.node_tree
    shader=t.nodes.get('Principled BSDF');shader.inputs['Roughness'].default_value=rough
    return m,t,shader
def vertex_color(t,name='Pigment'):
    n=t.nodes.new('ShaderNodeVertexColor');n.layer_name=name;return n.outputs['Color']
def texture(t,path,linear=False):
    im=bpy.data.images.load(str(path),check_existing=True)
    if linear:im.colorspace_settings.name='Non-Color'
    im.pack();n=t.nodes.new('ShaderNodeTexImage');n.image=im;return n.outputs['Color']
def mix(t,a,b,f):
    m=t.nodes.new('ShaderNodeMixRGB')
    if isinstance(f,(float,int)):m.inputs[0].default_value=f
    else:t.links.new(f,m.inputs[0])
    for i,c in enumerate([a,b],1):
        if isinstance(c,tuple):m.inputs[i].default_value=(*c,1.)
        else:t.links.new(c,m.inputs[i])
    return m.outputs[0]
def channel(t,out,ch):
    n=t.nodes.new('ShaderNodeSeparateColor');t.links.new(out,n.inputs[0]);return n.outputs[ch]
def bind(m,t,bs,c):
    t.links.new(c,bs.inputs['Base Color']);return m

def grove(model,atlas):
    shape=json.loads(Path(model).read_text());rows=shape['points']
    obj=new_mesh('d20 | anemones, gold stamens and bracts',[V(p[:3]) for p in rows],shape['tri'])
    obj.location=next(o.location.copy() for o in bpy.context.scene.objects if o.name.startswith('d20 | living'))
    colors=[]
    for _,_,_,r,g,b,kind,t,k,*_ in rows:
        if kind==3:
            x=smooth(.035,.61,t)
            rgb=[a+(z-a)*x for a,z in zip((.40,.19,.063),(.85,.66,.46))]
            blush=(.10+.63*(1-g)+.31*abs(k)**2)*smooth(.28,1,t)
            colors.append(tuple(a+(z-a)*.54*blush for a,z in zip(rgb,(.72,.32,.28))))
        else:colors.append((r,g,b))
    point_attribute(obj.data,'Pigment',[(*c,1.) for c in colors],'FLOAT_COLOR')
    uv=obj.data.uv_layers.new(name='Petal and native numeral')
    for loop in obj.data.loops:
        row=rows[loop.vertex_index];kind,t,k,u,v=row[6:]
        if kind==2:coords=(u,v if shape['flipY'] else 1-v)
        elif kind==3:coords=(t,(2-row[5]+.016+.968*(.5+.5*k))/3)
        else:coords=(t,.5+.5*k)
        uv.data[loop.index].uv=coords
    def part(kind,name):
        m,t,bs=material(name,.89);c=vertex_color(t)
        if kind==3:
            c=texture(t,ROOT/'assets/anemone/tepal-pigments.jpg')
            bump=t.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.19;bump.inputs['Distance'].default_value=.002
            t.links.new(c,bump.inputs['Height']);t.links.new(bump.outputs['Normal'],bs.inputs['Normal'])
            bs.inputs['Subsurface Weight'].default_value=.057
        if kind==2:
            ink=channel(t,texture(t,Path(atlas),True),2)
            # The radial grid winds inward. Print on the outward side only.
            mask=t.nodes.new('ShaderNodeMath');mask.operation='MULTIPLY'
            t.links.new(ink,mask.inputs[0]);t.links.new(t.nodes.new('ShaderNodeNewGeometry').outputs['Backfacing'],mask.inputs[1])
            c=mix(t,(.78,.47,.15),(.033,.012,.005),mask.outputs[0])
        return bind(m,t,bs,c)
    parts=[(0,'Stems and pollen'),(2,'Golden receptacle with numerals'),(3,'Blush anemone silk'),(4,'Young leaves')]
    for k,name in parts:obj.data.materials.append(part(k,name))
    slots={k:i for i,(k,_) in enumerate(parts)}
    for poly in obj.data.polygons:poly.material_index=slots[int(rows[poly.vertices[0]][6])]
    obj.shape_key_add(name='Rest')
    bend=obj.shape_key_add(name='Petals | outward flex')
    for i,row in enumerate(rows):
        if row[6]==3:bend.data[i].co+=bend.data[i].co.normalized()*(.035*row[7]**2)
    for branch in [o for o in bpy.context.scene.objects if 'living heartwood' in o.name]:
        m,t,bs=material(branch.name+' | damp cambium',.83);growth=vertex_color(t,'Growth')
        moss=channel(t,growth,0);oak=texture(t,ROOT/'assets/oak/Diffuse.jpg')
        wood=mix(t,oak,texture(t,ROOT/'assets/anemone/cambium.jpg'),.64)
        n=t.nodes.new('ShaderNodeNormalMap');n.inputs['Strength'].default_value=.53
        t.links.new(texture(t,ROOT/'assets/oak/nor_gl.jpg',True),n.inputs['Color']);t.links.new(n.outputs['Normal'],bs.inputs['Normal'])
        bind(m,t,bs,mix(t,wood,vertex_color(t),moss));branch.data.materials[0]=m
    for cushion in [o for o in bpy.context.scene.objects if 'moss shoots' in o.name]:
        m,t,bs=material(cushion.name+' | feather moss',.96)
        green=texture(t,ROOT/'assets/anemone/moss-cushion.png')
        t.links.new(green.node.outputs['Alpha'],bs.inputs['Alpha'])
        bind(m,t,bs,green);cushion.data.materials[0]=m
    return obj
def wolf():
    obj=next(o for o in bpy.context.scene.objects if o.type=='MESH');obj.data.materials.clear()
    for name,k,rough in [('Dorsal setae',0,.91),('Banded legs and palps',2,.79),('Cornea and fangs',4,.26),('Guard hairs',5,.97)]:
        m,t,bs=material(name,rough);c=vertex_color(t)
        if k in (0,2):
            file='wolf-velvet.jpg' if k==0 else 'leg-setae.jpg'
            c=mix(t,c,texture(t,ROOT/'assets/brood'/file),.78)
        obj.data.materials.append(bind(m,t,bs,c))
    rig=obj.data.attributes['Gait']
    for f in obj.data.polygons:
        k=round(rig.data[f.vertices[0]].color[0]);f.material_index=0 if k<2 else 1 if k==2 else 2 if k==4 else 3
    return obj
args=sys.argv[sys.argv.index('--')+1:]
obj=grove(*args[2:]) if args[0]=='grove' else wolf()
bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type!='VIEW_3D':continue
        s=area.spaces.active;s.overlay.show_overlays=False;s.shading.type='MATERIAL'
        s.region_3d.view_location=obj.location;s.region_3d.view_distance=3.4
        s.region_3d.view_rotation=V((.52,-1.,.83)).to_track_quat('Z','Y')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=args[1],compress=True)

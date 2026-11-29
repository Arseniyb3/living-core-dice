"""Run with Blender in background. Builds six watertight root cages and their moss."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from common import *
import random
import re
from mathutils import noise
from mathutils.kdtree import KDTree
from mathutils.bvhtree import BVHTree

def hull(shape):
    source=(ROOT/'hulls.js').read_text()
    found=re.search(r'\b'+shape+r': \{\s*vertices: (\[.*?\]),\s*faces: (\[.*?\]),\s*\}',source,re.S)
    return [V(v).normalized() for v in json.loads(found[1])],json.loads(found[2])

def bake(shape):
    rnd=random.Random(92+int(shape[1:]))
    points,polys=hull(shape);verts=[];faces=[];samples=[];edges={};guides=[]
    def sweep(path,width,res=25):
        line=[path(i/res) for i in range(res+1)]
        radii=[width(i/res) for i in range(res+1)]
        tube(verts,faces,line,radii,12)
        guide=len(guides);lengths=[0.]
        for a,b in zip(line,line[1:]):lengths.append(lengths[-1]+(b-a).length)
        guides.append((line,lengths))
        for i,p in enumerate(line):
            direction=(line[min(i+1,res)]-line[max(i-1,0)]).normalized()
            samples.append((p,direction,radii[i],i/res,guide))
    for poly in polys:
        for ia,ib in zip(poly,poly[1:]+poly[:1]):
            key=tuple(sorted((ia,ib)))
            if key in edges:continue
            a,b=(points[k] for k in key);d=b-a;length=d.length
            up=(a+b).normalized();side=d.cross(up).normalized();phase=rnd.uniform(0,math.tau)
            width=min(.057,.043*length)*(1+.17*math.sin(phase))
            def path(t,a=a,b=b,side=side,up=up,w=width,ph=phase):
                sine=math.sin(math.pi*t)
                return a.lerp(b,t)*.970+side*(w*sine*(1.65*math.sin(5.2*t+ph)+.65*math.cos(2.1*t)))+up*(w*.91*sine*math.sin(5*t+ph))
            def radius(t,w=width,ph=phase):
                return w*(.89+.145*math.sin(math.tau*t+ph)+.24*math.cos(math.pi*t)**4)
            edges[key]=(path,radius)
            sweep(path,radius)
            # A cambial ridge winds along this bough, flattening back into its bark.
            def rib(t):
                a=phase+4.7*t;return path(t)+(side*math.cos(a)+up*math.sin(a))*(radius(t)*.86)
            sweep(rib,lambda t:width*(.20+.13*math.sin(math.pi*t)),19)
    def edge_from(start,end,t):
        key=tuple(sorted((start,end)));path,r=edges[key];q=t if key[0]==start else 1-t
        return path(q),r(q)
    for poly in polys:
        center=sum((points[i] for i in poly),V((0,0,0)))/len(poly)
        for j,i in enumerate(poly):
            a=points[i];prev=poly[j-1];nxt=poly[(j+1)%len(poly)]
            lo,hi=(.31+.14*rnd.random() for _ in range(2))
            p0,r0=edge_from(i,prev,lo);p3,r3=edge_from(i,nxt,hi)
            p1=edge_from(i,prev,lo*.34)[0];p2=edge_from(i,nxt,hi*.34)[0]
            bulge=center-a;fork=.19+.14*rnd.random()
            def branch(t):
                u=1-t
                return p0*u**3+p1*(3*t*u*u)+p2*(3*t*t*u)+p3*t**3+bulge*(fork*math.sin(math.pi*t)**2)
            sweep(branch,lambda t:(r0*(1-t)+r3*t)*(.72-.36*math.sin(math.pi*t)**.68),22)
    obj=new_mesh(shape+' | living heartwood',verts,faces)
    bpy.context.view_layer.objects.active=obj;obj.select_set(True)
    obj.data.remesh_voxel_size=.009 if shape in ('d20','d12') else .011
    bpy.ops.object.voxel_remesh()
    smooth_mod=obj.modifiers.new('Grown junctions','SMOOTH');smooth_mod.factor=.74;smooth_mod.iterations=4
    bpy.ops.object.modifier_apply(modifier=smooth_mod.name)
    dec=obj.modifiers.new('Game silhouette','DECIMATE');dec.ratio=min(1.,(1600+len(polys)*106)/max(1,sum(len(f.vertices)-2 for f in obj.data.polygons)))
    bpy.ops.object.modifier_apply(modifier=dec.name)
    for p in obj.data.polygons:p.use_smooth=True
    tree=KDTree(len(samples))
    for i,(p,*_) in enumerate(samples):tree.insert(p,i)
    tree.balance()
    bvh=BVHTree.FromPolygons([v.co for v in obj.data.vertices],[p.vertices[:] for p in obj.data.polygons])
    traits=[];axes=[];colors=[];mverts=[];mfaces=[];mcolors=[]
    for v in obj.data.vertices:
        p=V(game_xyz(v.co));n=V(game_xyz(v.normal)).normalized();radial=p.normalized()
        nearby=tree.find_n(p,7)
        guide=samples[nearby[0][1]][1];align=V((0,0,0))
        for _,idx,dist in nearby:
            axis=samples[idx][1];align+=axis*((1 if axis.dot(guide)>=0 else -1)/(dist+.008)**2)
        align.normalize();axes.append(align[:])
        coarse=noise.fractal(p*5.8,1.05,2.05,3);fine=noise.noise_vector(p*29).x
        tip=smooth(.78,.985,p.length)
        moss=smooth(.26,.81,coarse*.80+tip*.46+n.dot(radial)*.15+fine*.16)
        wet=smooth(.10,.58,noise.noise(p*8.7+V((2.4,1.7,.5))))*(1-moss*.84)
        side=n.cross(V((.3,.94,.16))).normalized();across=side.cross(n)
        hits=0.
        for j in range(8):
            a=j*2.39996;h=.18+.75*((j+.5)/8);r=math.sqrt(1-h*h)
            ray=n*h+side*(r*math.cos(a))+across*(r*math.sin(a))
            _,_,_,depth=bvh.ray_cast(v.co+v.normal*.002,V(blender_xyz(ray)),.23)
            if depth is not None:hits+=1-depth/.23
        ao=1.-.86*hits/8.
        traits.append((moss,ao,wet,1.))
        colors.append(tuple((1-moss)*c*ao+moss*m*ao for c,m in zip((.24,.103,.034),(.095,.126,.032))))
        if moss<.43 or rnd.random()>moss*.115 or n.dot(radial)<-.1:continue
        # Individual leafy moss shoots follow the outside bark and its forks.
        for j in range(rnd.randrange(3,7)):
            a=rnd.random()*math.tau;d=(side*math.cos(a)+across*math.sin(a))
            stem=p+d*(rnd.random()*.017)-n*.002
            height=rnd.uniform(.008,.021)*(.60+.64*moss);sway=d*height*.52+n*height
            hue=rnd.random();tone=(.069+.068*hue,.102+.074*hue,.021+.054*hue)
            for leaf in range(4):
                ang=a+2.39996*leaf;out=side*math.cos(ang)+across*math.sin(ang);w=n.cross(out)*height*.13
                base=stem+sway*(.14*leaf);mid=base+out*height*.28+n*height*.28
                k=len(mverts);mverts.extend([base,mid+w,mid-w,mid+out*height*.22+n*height*.32])
                mfaces.extend([(k,k+1,k+2),(k+2,k+1,k+3)])
                mcolors.extend([tuple(x*c for c in tone) for x in (.43,.88,.72,1.3)])
    pigment_material(obj,colors);point_attribute(obj.data,'Growth',traits,'FLOAT_COLOR');point_attribute(obj.data,'Fiber',axes,'FLOAT_VECTOR')
    # Unwrap each fork along its original centreline, retaining welded normals
    # at the junction. Only texture coordinates split at the bark seam.
    uv=obj.data.uv_layers.new(name='Cambium')
    for poly in obj.data.polygons:
        pos=V(game_xyz(poly.center));_,near,_=tree.find(pos)
        guide=samples[near][4];line,lengths=guides[guide];coords=[]
        for lid in poly.loop_indices:
            p=V(game_xyz(obj.data.vertices[obj.data.loops[lid].vertex_index].co))
            best=1e9
            for i,(a,b) in enumerate(zip(line,line[1:])):
                delta=b-a;t=clamp((p-a).dot(delta)/max(1.e-9,delta.length_squared))
                radial=p-(a+delta*t);gap=radial.length_squared
                if gap>=best:continue
                best=gap;axis=delta.normalized();around=axis.cross(a.lerp(b,t)).normalized()
                angle=math.atan2(radial.dot(axis.cross(around)),radial.dot(around))/math.tau
                st=(angle+.5,(lengths[i]+delta.length*t)*1.37+guide*.321)
            coords.append(st)
        wrap=max(x[0] for x in coords)-min(x[0] for x in coords)>.5
        for lid,(u,v) in zip(poly.loop_indices,coords):
            uv.data[lid].uv=(u+int(wrap and u<.5),v)
    export_mesh(obj,shape+'.json.gz',[('growth',traits,4),('fiber',axes,3)],uv)
    tuft=new_mesh(shape+' | moss shoots',mverts,mfaces);pigment_material(tuft,mcolors,.97)
    export_mesh(tuft,shape+'-moss.json.gz',[('tint',mcolors,3)])
    return obj,tuft

if __name__=='__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for j,shape in enumerate(['d4','d6','d8','d10','d12','d20']):
        for obj in bake(shape):obj.location=(3.05*(j%3),3.05*(j//3),0)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1],compress=True)

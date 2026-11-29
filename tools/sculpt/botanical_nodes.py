"""Editable Blender counterparts of the in-game procedural botanical shaders."""
import math


def put(tree, socket, value):
    if hasattr(value, 'node'):
        tree.links.new(value, socket)
    else:
        socket.default_value = value


def scalar(tree, op, a, b=0):
    node = tree.nodes.new('ShaderNodeMath')
    node.operation = op
    put(tree, node.inputs[0], a)
    put(tree, node.inputs[1], b)
    return node.outputs[0]


def xyz(tree, x, y, z=0):
    node = tree.nodes.new('ShaderNodeCombineXYZ')
    for socket, value in zip(node.inputs, (x, y, z)):
        put(tree, socket, value)
    return node.outputs[0]


def noise(tree, vector, detail=2.):
    node = tree.nodes.new('ShaderNodeTexNoise')
    node.inputs['Scale'].default_value = 1.
    node.inputs['Detail'].default_value = detail
    put(tree, node.inputs['Vector'], vector)
    return node.outputs['Fac']


def ramp(tree, value, stops, label):
    node = tree.nodes.new('ShaderNodeValToRGB')
    node.label = label
    node.color_ramp.interpolation = 'EASE'
    elements = node.color_ramp.elements
    for i, (position, color) in enumerate(stops):
        e = elements[i] if i < 2 else elements.new(position)
        e.position = position
        e.color = (*color, 1.)
    put(tree, node.inputs['Fac'], value)
    return node.outputs[0]


def uv(tree):
    sep = tree.nodes.new('ShaderNodeSeparateXYZ')
    tree.links.new(tree.nodes.new('ShaderNodeTexCoord').outputs['UV'], sep.inputs[0])
    return sep.outputs['X'], sep.outputs['Y']


def bump(tree, shader, height, distance):
    b = tree.nodes.new('ShaderNodeBump')
    b.inputs['Distance'].default_value = distance
    b.inputs['Strength'].default_value = .65
    put(tree, b.inputs['Height'], height)
    tree.links.new(b.outputs['Normal'], shader.inputs['Normal'])


def arrange(tree):
    # Put each input one column upstream of its furthest dependent consumer.
    columns = {}
    def visit(node, depth):
        if columns.get(node, -1) >= depth:
            return
        columns[node] = depth
        for inp in node.inputs:
            for link in inp.links:
                visit(link.from_node, depth+1)
    visit(next(n for n in tree.nodes if n.type=='OUTPUT_MATERIAL'), 0)
    heights = {}
    for node, depth in columns.items():
        node.location = (-255*depth, -heights.get(depth, 0))
        heights[depth] = heights.get(depth, 0) + (360 if node.type in ('TEX_NOISE','TEX_VORONOI') else 230)


def petals(tree, shader, mix):
    t, side = uv(tree)
    def m(op,a,b=0): return scalar(tree,op,a,b)
    w=m('SUBTRACT',m('MULTIPLY',side,2),1)
    seed=tree.nodes.new('ShaderNodeAttribute')
    seed.attribute_name='Tepal seed'
    variation=m('MULTIPLY',seed.outputs['Fac'],19.)
    cloud=noise(tree,xyz(tree,m('MULTIPLY',t,3.1),m('MULTIPLY',w,2.4),variation))
    fan=m('ADD',m('MULTIPLY',w,m('ADD',.38,m('MULTIPLY',.62,m('SINE',m('MULTIPLY',t,1.53))))),m('MULTIPLY',cloud,.105))
    cells=tree.nodes.new('ShaderNodeTexVoronoi')
    cells.voronoi_dimensions='2D'
    cells.feature='DISTANCE_TO_EDGE'
    cells.inputs['Scale'].default_value=1.
    cells.label='Branching capillaries'
    put(tree,cells.inputs['Vector'],xyz(tree,m('MULTIPLY',fan,12.5),m('SUBTRACT',m('MULTIPLY',8,t),m('MULTIPLY',2.6,m('ABSOLUTE',fan)))))
    veins=m('MAXIMUM',0,m('SUBTRACT',1,m('MULTIPLY',cells.outputs['Distance'],24)))
    lengthwise=ramp(tree,t,[(0.,(.58,.27,.068)),(.66,(.83,.66,.465))],'Honey throat to ivory')
    margin=m('MAXIMUM',t,m('MULTIPLY',m('ABSOLUTE',w),m('ADD',.60,m('MULTIPLY',t,.38))))
    edge=ramp(tree,m('ADD',margin,m('MULTIPLY',cloud,.07)),[(.75,(0,0,0)),(1.,(.73,.73,.73))],'Blush at the curled margin')
    tissue=mix(tree,lengthwise,(.78,.366,.357),edge)
    bump(tree,shader,veins,.0007)
    shader.inputs['Subsurface Weight'].default_value=.057
    return mix(tree,tissue,(.97,.84,.655),m('MULTIPLY',veins,.35))


def bark(tree, shader, growth, moss, mix, channel):
    u, length=uv(tree)
    def m(op,a,b=0): return scalar(tree,op,a,b)
    angle=m('MULTIPLY',u,math.tau)
    def cylinder(a,around,along):
        return xyz(tree,m('MULTIPLY',around,m('COSINE',a)),m('MULTIPLY',around,m('SINE',a)),m('MULTIPLY',along,length))
    bend=noise(tree,cylinder(angle,1.7,2.8))
    twist=m('ADD',angle,m('MULTIPLY',.62,m('SUBTRACT',bend,.5)))
    plate=noise(tree,cylinder(twist,4.8,5.1))
    splinters=noise(tree,cylinder(twist,22.,12.),2.8)
    relief=m('ADD',m('MULTIPLY',.67,plate),m('MULTIPLY',.33,splinters))
    wood=ramp(tree,relief,[(.18,(.104,.040,.014)),(.78,(.44,.209,.08))],'Recessed bark and amber grain')
    bump(tree,shader,relief,.009)
    wet=channel(tree,growth,2)
    put(tree,shader.inputs['Roughness'],m('SUBTRACT',.89,m('MULTIPLY',.45,wet)))
    return mix(tree,wood,(.115,.14,.026),moss)

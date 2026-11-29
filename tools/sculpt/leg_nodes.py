"""Editable cylindrical coat for the wolf spider's legs and palps."""
from math import tau
from botanical_nodes import bump, ramp, scalar, uv


def coat(tree, shader, pigment, mix):
    along, turn = uv(tree)
    def m(op, a, b=0): return scalar(tree, op, a, b)
    def mul(a, b): return m('MULTIPLY', a, b)
    def add(a, b): return m('ADD', a, b)
    def wave(theta): return add(.5, mul(.5, m('COSINE', theta)))

    gait = tree.nodes.new('ShaderNodeVertexColor')
    gait.layer_name = 'Gait'
    phase = mul(gait.outputs['Alpha'], .79)
    angle = mul(turn, tau)
    along_warped = add(along, add(mul(.010, m('SINE', add(mul(3, angle), phase))),
                                  mul(.006, m('SINE', add(angle, mul(19, along))))))
    stops = [(0, (0,)*3)]
    for center, width in ((.075,.037), (.273,.026), (.514,.042), (.738,.028)):
        stops.extend((center+offset*width, (value,)*3)
                     for offset, value in ((-1,0), (-.25,1), (.25,1), (1,0)))
    stops.extend([(.89, (0,)*3), (1, (.65,)*3)])
    collars = ramp(tree, along_warped, stops, 'Dark cuticle at the joints')
    nap = add(mul(2,angle), mul(.84,m('SINE',add(mul(15,along),phase))))
    ribbons = wave(add(mul(3,nap),mul(.95,m('SINE',add(mul(26,along),phase)))))
    warm = add(mul(.56,wave(nap)),mul(.44,ribbons))
    down = mix(tree, (.044,.024,.015), (.49,.36,.29), mul(warm,warm))
    silver_stops = [(0,(0,)*3)]
    for center,width in ((.243,.019), (.548,.025), (.776,.020)):
        silver_stops.extend((center+offset*width, (value,)*3)
                            for offset,value in ((-1,0),(-.25,.72),(.25,.72),(1,0)))
    silver_stops.append((1,(0,)*3))
    silver = ramp(tree,along_warped,silver_stops,'Pale cuffs on the shafts')
    down = mix(tree, down, (.53,.43,.36), silver)
    down = mix(tree, down, (.019,.009,.006), collars)
    fleck_phase = add(mul(2.4,m('SINE',add(mul(5,angle),phase))),
                      mul(1.5,m('SINE',m('SUBTRACT',mul(33,along),mul(3,angle)))))
    fleck = m('SINE',add(mul(112,along),fleck_phase))
    grain = tree.nodes.new('ShaderNodeVectorMath')
    grain.operation = 'MULTIPLY'
    grain.inputs[1].default_value = (1.02,.98,.94)
    tree.links.new(down,grain.inputs[0])
    scale = tree.nodes.new('ShaderNodeVectorMath')
    scale.operation = 'SCALE'
    tree.links.new(grain.outputs[0],scale.inputs[0])
    tree.links.new(add(1,mul(.25,fleck)),scale.inputs['Scale'])
    down = scale.outputs[0]

    bend = m('SINE', add(add(mul(3,angle), mul(16,along)), phase))
    sweep = add(add(mul(11,angle), mul(27,along)), add(mul(2.3,bend),phase))
    tips = add(.55, mul(.45,m('SINE',add(m('SUBTRACT',mul(5,angle),mul(68,along)),phase))))
    fibers = mul(m('POWER', wave(sweep), 4), tips)
    pile = mul(fibers, m('SUBTRACT',.82,mul(.55,collars)))
    bump(tree, shader, fibers, .00032)
    shaft = mix(tree, down, (.65,.51,.40), pile)
    return mix(tree, mix(tree,(0,0,0),pigment,.52), shaft, .88)

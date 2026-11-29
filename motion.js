import { Quaternion, Vector3 } from "../dice-so-nice/libs/three.module.min.js";
import { PearlCurrent } from "./pearls.js";

export const GRID = 13;
export const EYE_RADIUS = 0.57;
export const CAPSULE_RADIUS = 1.025;
const COUNT = GRID * GRID;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const relax = (dt, seconds) => -Math.expm1(-dt / seconds);
const array = () => new Float32Array(COUNT);

// World-horizontal columns, in units of the cavity's inscribed radius. A face
// velocity belongs to both adjacent columns: every outgoing flux is its
// neighbour's incoming flux. Rotating walls are intersected in this frame.
export class Reservoir {
  floor = array();
  roof = array();
  height = array();
  previousHeight = array();
  wet = array();
  vx = array();
  vz = array();
  dyeX = array();
  dyeZ = array();
  nextX = array();
  nextZ = array();
  field = new Float32Array(4 * COUNT);
  eye = new Vector3();
  eyeVelocity = new Vector3();
  eyeTurn = new Quaternion();
  eyeSpin = new Vector3();
  eyeAxis = new Vector3();
  eyeStep = new Quaternion();
  previous = new Vector3();
  orientation = new Quaternion();
  delta = new Quaternion();
  speed = new Vector3();
  spin = new Vector3();
  force = new Vector3();
  linear = new Vector3();
  angular = new Vector3();
  wall = new Vector3();
  time = -Infinity;
  quietTime = 0;
  level = 0;

  constructor(chamber, watcher) {
    this.chamber = chamber;
    this.watcher = watcher;
    this.pearls = watcher ? null : new PearlCurrent();
    this.fill = watcher ? 0.93 : 1;
    this.span = watcher ? CAPSULE_RADIUS*1.02 : chamber.span;
    this.dx = 2 * this.span / (GRID - 1);
    this.worldPlanes = new Float32Array(chamber.count * 4);
  }

  measureWalls(rotation) {
    if(this.watcher){
      if(this.volume)return;
      this.volume=0;
      for(let z=0;z<GRID;z++)for(let x=0;x<GRID;x++){
        const wx=x*this.dx-this.span,wz=z*this.dx-this.span;
        const half=Math.sqrt(Math.max(0,CAPSULE_RADIUS*CAPSULE_RADIUS-wx*wx-wz*wz)),i=z*GRID+x;
        this.floor[i]=-half;this.roof[i]=half;this.volume+=2*half;
      }
      return;
    }
    const planes = this.worldPlanes;
    for (let i = 0; i < this.chamber.count; i++) {
      const p = this.chamber.planes[i];
      this.wall.set(p.x,p.y,p.z).applyQuaternion(rotation);
      const k=4*i;
      planes[k]=this.wall.x; planes[k+1]=this.wall.y; planes[k+2]=this.wall.z; planes[k+3]=p.w;
    }
    this.volume = 0;
    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        const wx = x*this.dx-this.span, wz = z*this.dx-this.span;
        let lo = -this.span, hi = this.span;
        for (let p = 0; p < planes.length; p += 4) {
          const gap = planes[p+3] - planes[p]*wx - planes[p+2]*wz;
          const y = planes[p+1];
          if (Math.abs(y) < 0.00001) {
            if (gap < 0) { hi = lo; break; }
          } else if (y > 0) hi = Math.min(hi,gap/y);
          else lo = Math.max(lo,gap/y);
        }
        const i = z*GRID+x;
        this.floor[i] = lo;
        this.roof[i] = Math.max(lo,hi);
        this.volume += this.roof[i]-this.floor[i];
      }
    }
  }

  setLevel() {
    if (!this.watcher) {
      this.level = this.span + 1;
      return;
    }
    // Match the volume even when a tetrahedron turns from tip-up to tip-down.
    // Start at the previous waterline; Newton's slope is the wetted surface area.
    let low = -this.span-1, high = this.span+1;
    for (let pass = 0; pass < 8; pass++) {
      let volume = 0, surface = 0;
      for (let i = 0; i < COUNT; i++) {
        const depth = this.level + this.height[i] - this.floor[i];
        const capacity = this.roof[i] - this.floor[i];
        volume += clamp(depth,0,capacity);
        if (depth > 0 && depth < capacity) surface++;
      }
      const error = this.volume * this.fill - volume;
      if (Math.abs(error) < 0.00015*this.volume) break;
      if (error > 0) low = this.level; else high = this.level;
      const next = this.level + error / Math.max(1,surface);
      this.level = next > low && next < high ? next : (low+high)*0.5;
    }
  }

  reset(position, rotation) {
    for (const a of [this.height,this.vx,this.vz,this.dyeX,this.dyeZ,this.field]) a.fill(0);
    for (const v of [this.speed,this.spin,this.force,this.eyeVelocity]) v.set(0,0,0);
    this.previous.copy(position);
    this.orientation.copy(rotation);
    this.measureWalls(rotation);
    this.setLevel();
    this.eye.set(0,this.restEyeY(),0);
    this.eyeTurn.identity();
    this.eyeSpin.set(0,0,0);
    this.pearls?.reset(this);
    this.quietTime = 0;
  }

  restEyeY() { return clamp(this.level - EYE_RADIUS, -0.14, 0.12); }

  fieldValue(buffer,wx,wz) {
    const x=clamp((wx+this.span)/this.dx,0,GRID-1.001);
    const z=clamp((wz+this.span)/this.dx,0,GRID-1.001);
    return bilerp(buffer,Math.floor(z)*GRID+Math.floor(x),x%1,z%1);
  }

  sample(position, rotation, radius, time) {
    const dt = time - this.time;
    if (dt === 0) return; // normal pass and bloom pass of the same scene frame
    this.time = time;
    if (dt <= 0 || dt > 0.65 || position.distanceTo(this.previous) > radius * 60) {
      this.reset(position,rotation);
      return;
    }
    const moved = this.linear.subVectors(position,this.previous).lengthSq() > radius*radius*1e-10;
    const turned = 1 - Math.abs(rotation.dot(this.orientation)) > 1e-10;
    this.quietTime = moved || turned ? 0 : this.quietTime + dt;
    if (this.quietTime > 6.5 && (!this.pearls || this.pearls.velocity.lengthSq() < 0.00005)) return;
    this.linear.multiplyScalar(1/(radius*dt)).sub(this.speed).multiplyScalar(relax(dt,0.085));
    this.speed.add(this.linear);
    this.linear.multiplyScalar(-0.18 / dt).clampLength(0,18);
    this.force.lerp(this.linear,relax(dt,0.12));
    this.delta.copy(this.orientation).invert().premultiply(rotation);
    this.angular.set(this.delta.x,this.delta.y,this.delta.z)
      .multiplyScalar((this.delta.w < 0 ? -2 : 2)/dt).clampLength(0,21);
    this.spin.lerp(this.angular,relax(dt,0.18));
    if (turned) this.measureWalls(rotation);
    // Bound the computational catch-up on a slow frame; never snap the contents back.
    const elapsed = Math.min(dt,0.20);
    const steps = Math.ceil(elapsed*90), h = elapsed/steps;
    this.setLevel();
    for (let k = 0; k < steps; k++) this.advance(h);
    this.setLevel();
    this.pearls?.advance(this,elapsed);
    for (let i = 0; i < COUNT; i++) {
      this.field[4*i] = this.height[i];
      this.field[4*i+1] = this.dyeX[i];
      this.field[4*i+2] = this.dyeZ[i];
    }
    this.previous.copy(position);
    this.orientation.copy(rotation);
  }

  advance(dt) {
    const dx = this.dx, gravity = 11.5, damping = Math.exp(-2.35*dt);
    const pushX = this.force.x + 0.72*this.spin.z;
    const pushZ = this.force.z - 0.72*this.spin.x;
    const swirl = 0.42*this.spin.y;
    this.previousHeight.set(this.height);
    for (let i = 0; i < COUNT; i++) {
      this.wet[i] = clamp(this.level + this.height[i] - this.floor[i], 0, this.roof[i]-this.floor[i]);
    }
    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        const i = z*GRID+x, wx = x*dx-this.span, wz = z*dx-this.span;
        const kick = -0.21*this.force.y; // vertical impact pushes liquid toward the walls
        if (x < GRID-1) this.exchange(this.vx,i,i+1,pushX + swirl*wz + kick*wx,dt,gravity,damping);
        if (z < GRID-1) this.exchange(this.vz,i,i+GRID,pushZ - swirl*wx + kick*wz,dt,gravity,damping);
      }
    }
    const smooth = Math.exp(-(0.34 + 0.88*Math.min(1,this.quietTime))*dt);
    const dryRelax = Math.exp(-3.0*dt);
    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        const i=z*GRID+x;
        this.height[i] = clamp(this.height[i]*smooth*(this.wet[i] < 0.015 ? dryRelax : 1),-0.95,0.95);
        const u = 0.5*(this.vx[i] + (x ? this.vx[i-1] : 0));
        const v = 0.5*(this.vz[i] + (z ? this.vz[i-GRID] : 0));
        // Trace pigment back through its velocity field. Persisting these coordinates
        // carries a streak around the chamber and lets it drift after the die stops.
        const sx = clamp(x-u*dt/dx,0,GRID-1.001), sz = clamp(z-v*dt/dx,0,GRID-1.001);
        const j = Math.floor(sz)*GRID+Math.floor(sx), fx = sx%1, fz = sz%1;
        this.nextX[i] = bilerp(this.dyeX,j,fx,fz) - u*dt;
        this.nextZ[i] = bilerp(this.dyeZ,j,fx,fz) - v*dt;
      }
    }
    let old = this.dyeX; this.dyeX=this.nextX; this.nextX=old;
    old = this.dyeZ; this.dyeZ=this.nextZ; this.nextZ=old;
    if (this.watcher) this.floatEye(dt);
  }

  exchange(velocity, a, b, forcing, dt, gravity, damping) {
    const overlap = Math.min(this.roof[a],this.roof[b]) - Math.max(this.floor[a],this.floor[b]);
    const depth = Math.min(1.35,overlap,(this.wet[a]+this.wet[b])*0.5);
    if (depth <= 0) { velocity[a]=0; return; }
    const gradient = (this.previousHeight[b]-this.previousHeight[a])/this.dx;
    const u = clamp((velocity[a]+dt*(forcing-gravity*gradient))*damping,-3.1,3.1);
    velocity[a] = u;
    const flux = u*depth*dt/this.dx;
    this.height[a] -= flux;
    this.height[b] += flux;
  }

  floatEye(dt) {
    // Integrate angular momentum relative to the camera-facing equilibrium.
    // The same spring runs in flight, on impact and at rest.
    const turn=this.eyeTurn, omega=this.eyeSpin, axis=this.eyeAxis;
    const activity=Math.min(1,this.spin.length()*0.14);
    const k=15-12*activity;
    axis.set(turn.x,turn.y,turn.z);
    const sinHalf=axis.length();
    if(sinHalf>1e-7) {
      const angle=2*Math.atan2(sinHalf,Math.abs(turn.w)) * (turn.w<0?-1:1);
      omega.addScaledVector(axis,-k*angle*dt/sinHalf);
    }
    omega.addScaledVector(this.spin,dt*(1.7+1.2*activity));
    omega.x+=dt*0.20*this.force.z; omega.z-=dt*0.20*this.force.x;
    omega.multiplyScalar(Math.exp(-(4.15-2.4*activity)*dt)).clampLength(0,9);
    const speed=omega.length();
    if(speed>1e-7) turn.premultiply(this.eyeStep.setFromAxisAngle(axis.copy(omega).multiplyScalar(1/speed),speed*dt)).normalize();

    const e=this.eye, v=this.eyeVelocity;
    const x=(e.x+this.span)/this.dx, z=(e.z+this.span)/this.dx;
    const i=Math.floor(z)*GRID+Math.floor(x);
    const waterX=bilerp(this.vx,i,x%1,z%1), waterZ=bilerp(this.vz,i,x%1,z%1);
    const heave=bilerp(this.height,i,x%1,z%1);
    const radius=e.length();
    const spring=9 + 120*Math.max(0,radius-0.27);
    v.x += dt*(1.35*this.force.x + 4.2*waterX - spring*e.x - 4.4*v.x);
    v.z += dt*(1.35*this.force.z + 4.2*waterZ - spring*e.z - 4.4*v.z);
    v.y += dt*(11*(this.restEyeY()+0.45*heave-e.y) + 0.43*this.force.y - 4.8*v.y);
    e.addScaledVector(v,dt);
    // The inscribed sphere is inside every face at every orientation.
    const limit=1-EYE_RADIUS-0.025;
    if (e.lengthSq() > limit*limit) {
      e.setLength(limit);
      const out=v.dot(e)/(limit*limit);
      if (out>0) v.addScaledVector(e,-1.08*out);
    }
  }
}

function bilerp(a,i,x,z) {
  return (a[i]*(1-x)+a[i+1]*x)*(1-z)+(a[i+GRID]*(1-x)+a[i+GRID+1]*x)*z;
}

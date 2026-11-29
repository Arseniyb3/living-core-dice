import { Quaternion, Vector3 } from "../dice-so-nice/libs/three.module.min.js";

export const FLAKES = 36;
const random = n => {const x=Math.sin(n*91.731+17.28)*43758.5453; return x-Math.floor(x);};

// Four scalars per platelet fit in the spare W channels of the surface grid.
export class PearlCurrent {
  velocity = new Vector3();
  rotor = new Quaternion();
  phase = 0;
  axis = new Vector3();
  point = new Vector3();
  drift = new Vector3();
  delta = new Quaternion();
  particles = new Float32Array(FLAKES*4);

  reset(state) {
    this.velocity.set(0,0,0);
    this.rotor.identity();
    this.phase=0;
    for (let i=0; i<FLAKES; i++) {
      const k=4*i;
      // Reject samples outside the actual polyhedron to seed its tips as well as its middle.
      for (let j=0;j<100;j++) {
        const seed=k+j*149;
        this.point.set(2*random(seed+1)-1,2*random(seed+2)-1,2*random(seed+3)-1).multiplyScalar(state.span);
        const before=this.axis.copy(this.point);
        this.confine(state,this.point);
        if (this.point.distanceToSquared(before)<1e-9) break;
      }
      this.point.toArray(this.particles,k);
      this.particles[k+3]=random(k+4)*Math.PI*2;
    }
    this.pack(state.field);
  }

  confine(state,p) {
    const planes=state.worldPlanes;
    for(let pass=0;pass<2;pass++) {
      for(let j=0;j<planes.length;j+=4) {
        const excess=p.x*planes[j]+p.y*planes[j+1]+p.z*planes[j+2]-planes[j+3]+0.028;
        if(excess>0) {p.x-=excess*planes[j];p.y-=excess*planes[j+1];p.z-=excess*planes[j+2];}
      }
    }
  }

  advance(state,dt) {
    this.drift.copy(state.spin).multiplyScalar(0.9);
    this.drift.x+=0.19*state.force.z; this.drift.z-=0.19*state.force.x;
    this.drift.y+=0.24*(state.force.x-state.force.z);
    this.velocity.addScaledVector(this.drift,dt).multiplyScalar(Math.exp(-0.63*dt)).clampLength(0,3.6);
    const speed=this.velocity.length();
    if(speed>0.0001) {
      this.axis.copy(this.velocity).multiplyScalar(1/speed);
      this.rotor.premultiply(this.delta.setFromAxisAngle(this.axis,speed*dt)).normalize();
    }
    this.phase+=speed*dt;
    for(let i=0;i<FLAKES;i++){
      const k=i*4,p=this.point.fromArray(this.particles,k);
      const u=state.fieldValue(state.vx,p.x,p.z), v=state.fieldValue(state.vz,p.x,p.z);
      this.drift.crossVectors(this.velocity,p).multiplyScalar(0.65+0.24*Math.sin(2*p.y+p.z));
      const eddy=Math.sin(2.8*p.z+1.4*p.x+this.phase*.38);
      this.drift.x+=0.73*u+0.14*speed*eddy;
      this.drift.y+=0.14*speed*Math.sin(2*p.x-2*p.z+this.phase*.3);
      this.drift.z+=0.73*v-0.14*speed*eddy;
      p.addScaledVector(this.drift,dt);
      this.confine(state,p);
      p.toArray(this.particles,k);
      this.particles[k+3]+=dt*(speed*(0.93+0.52*Math.sin(i*3.6))+0.46*(u-v));
    }
    this.pack(state.field);
  }

  pack(grid) {
    for(let i=0;i<this.particles.length;i++) grid[4*i+3]=this.particles[i];
  }
}

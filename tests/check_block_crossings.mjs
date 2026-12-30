import assert from 'node:assert/strict';
import { Resvg } from '@resvg/resvg-js';
import { crossingPath, planCrossings } from '../src/block-crossings.mjs';

const route = (id,points) => ({edge:{id},points,segments:[points]});
const h = [{x:-30,y:0},{x:30,y:0}];
const v = [{x:0,y:-30},{x:0,y:30}];
const style = {crossing:'bridge',lineWidth:2};
for (const [upper,lower,peak] of [[h,v,{x:0,y:-5}],[v,h,{x:5,y:0}]]) {
  for (const reversed of [false,true]) {
    const over = route('over',reversed ? upper.toReversed() : upper);
    const geometry = {nodes:[],labels:[],lines:[over,route('under',lower)]};
    const [bridge,gap] = planCrossings(geometry,[],style);
    assert.match(crossingPath(over,bridge.jumps),new RegExp(`A5 5 0 0 ${reversed?0:1} `));
    assert.deepEqual({x:gap.holes[0].x,y:gap.holes[0].y},peak);
    assert.deepEqual(bridge.holes,[]);
    const legacy = planCrossings(geometry,[],{...style,crossing:'gap'});
    assert.equal(legacy[0].jumps.size,0);
    assert.equal(legacy[1].holes[0].x,0);
    assert.equal(legacy[1].holes[0].y,0);
  }
}

const over = route('over',h);
const crossed = route('under',v);
const ordinary = {nodes:[],labels:[],lines:[over,crossed]};
const [avoidsLabel] = planCrossings({...ordinary,labels:[{box:{x:-2,y:-8,right:2,bottom:-2}}]},[],style);
assert.equal(avoidsLabel.jumps.get(0)[0].side,-1);
const [avoidsDot,gapNearDot] = planCrossings(ordinary,[{p:{x:1,y:1}}],style);
assert.equal(avoidsDot.jumps.size,0);
assert.equal(gapNearDot.holes.length,1);
const tight = route('over',[{x:-2,y:0},{x:30,y:0}]);
assert.equal(planCrossings({...ordinary,lines:[tight,crossed]},[],style)[0].jumps.size,0);
assert.ok(planCrossings({...ordinary,lines:[over,route('connected',[{x:0,y:0},v[1]])]},[],style)
  .every(item => !item.holes.length && !item.jumps.size));

const nearby = route('nearby',[{x:8,y:-2},{x:8,y:25}]);
nearby.edge.role = 'main';
const cluster = planCrossings({...ordinary,lines:[nearby,over,crossed]},[],style);
assert.ok(!crossingPath(over,cluster[1].jumps).includes('A'));
assert.equal(cluster[2].holes[0].y,0);

for (const [mode,expected] of [
  ['sharp','M-30 0L-5 0L0 -5L5 0L30 0'],
  ['square','M-30 0L-5 0L-5 -5L5 -5L5 0L30 0'],
  ['none','M-30 0L30 0']
]) {
  const [top,bottom] = planCrossings(ordinary,[],{...style,crossing:mode});
  assert.equal(crossingPath(over,top.jumps),expected);
  assert.equal(bottom.holes.length,mode === 'none' ? 0 : 1);
  if (mode === 'none') continue;
  assert.equal(bottom.holes[0].y,-5);
  const reverse = route('over',h.toReversed());
  const [right] = planCrossings({...ordinary,lines:[reverse,crossed]},[],{...style,crossing:mode});
  assert.equal(crossingPath(reverse,right.jumps),mode === 'sharp'
    ? 'M30 0L5 0L0 -5L-5 0L-30 0' : 'M30 0L5 0L5 -5L-5 -5L-5 0L-30 0');
  assert.equal(planCrossings({...ordinary,lines:[tight,crossed]},[],{...style,crossing:mode})[1].holes[0].y,0);
}

const thick = {...style,crossing:'sharp',lineWidth:6,lineJoin:'miter'};
const [thickOver,thickUnder] = planCrossings(ordinary,[],thick);
const hole = thickUnder.holes[0];
const raster = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-24 -24 48 48" width="192" height="192">
  <mask id="gap" maskUnits="userSpaceOnUse" x="-30" y="-30" width="60" height="60">
    <rect x="-30" y="-30" width="60" height="60" fill="white"/>
    <circle cx="${hole.x}" cy="${hole.y}" r="${hole.radius}" fill="black"/>
  </mask>
  <path d="M0 -30V30" fill="none" stroke="red" stroke-width="6" mask="url(#gap)"/>
  <path d="${crossingPath(over,thickOver.jumps)}" fill="none" stroke="blue" stroke-width="6"/>
</svg>`).render();
const pixels = raster.pixels;
const pixel = (x,y) => pixels.subarray(((y+24)*4*raster.width+(x+24)*4)*4).subarray(0,4);
assert.deepEqual([...pixel(0,-11)],[0,0,255,255]);
assert.equal(pixel(2,-4)[3],0);
assert.deepEqual([...pixel(0,2)],[255,0,0,255]);

const hookedPoints = [{x:30,y:-20},{x:0,y:-20},{x:0,y:20},{x:30,y:20}];
const hooked = {edge:{id:'hooked'},points:hookedPoints,
  segments:hookedPoints.slice(1).map((end,i) => [hookedPoints[i],end])};
const crowded = planCrossings({...ordinary,lines:[over,hooked]},[],thick);
assert.equal(crowded[0].jumps.size,0);
assert.equal(crowded[1].holes[0].y,0);

const arrows = route('under',[{x:0,y:-14},{x:0,y:14}]);
Object.assign(arrows,{source:true,target:true});
arrows.edge.bidirectional = true;
for (const crossing of ['sharp','square']) {
  const nearMarker = planCrossings({...ordinary,lines:[over,arrows]},[],{...style,crossing,arrowLength:9});
  assert.equal(nearMarker[0].jumps.size,0);
  assert.equal(nearMarker[1].holes[0].y,0);
}

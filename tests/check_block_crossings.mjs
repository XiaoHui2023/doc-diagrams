import assert from 'node:assert/strict';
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
    assert.match(crossingPath(over,bridge.arcs),new RegExp(`A5 5 0 0 ${reversed?0:1} `));
    assert.deepEqual({x:gap.holes[0].x,y:gap.holes[0].y},peak);
    assert.deepEqual(bridge.holes,[]);
    const legacy = planCrossings(geometry,[],{...style,crossing:'gap'});
    assert.equal(legacy[0].arcs.size,0);
    assert.equal(legacy[1].holes[0].x,0);
    assert.equal(legacy[1].holes[0].y,0);
  }
}

const over = route('over',h);
const crossed = route('under',v);
const ordinary = {nodes:[],labels:[],lines:[over,crossed]};
const [avoidsLabel] = planCrossings({...ordinary,labels:[{box:{x:-2,y:-8,right:2,bottom:-2}}]},[],style);
assert.equal(avoidsLabel.arcs.get(0)[0].side,-1);
const [avoidsDot,gapNearDot] = planCrossings(ordinary,[{p:{x:1,y:1}}],style);
assert.equal(avoidsDot.arcs.size,0);
assert.equal(gapNearDot.holes.length,1);
const tight = route('over',[{x:-2,y:0},{x:30,y:0}]);
assert.equal(planCrossings({...ordinary,lines:[tight,crossed]},[],style)[0].arcs.size,0);
assert.ok(planCrossings({...ordinary,lines:[over,route('connected',[{x:0,y:0},v[1]])]},[],style)
  .every(item => !item.holes.length && !item.arcs.size));

const nearby = route('nearby',[{x:8,y:-2},{x:8,y:25}]);
nearby.edge.role = 'main';
const cluster = planCrossings({...ordinary,lines:[nearby,over,crossed]},[],style);
assert.ok(!crossingPath(over,cluster[1].arcs).includes('A'));
assert.equal(cluster[2].holes[0].y,0);

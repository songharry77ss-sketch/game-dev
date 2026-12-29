"""Convert a local OpenStreetMap 0.6 JSON extract to metres around Gangnam Station.
Source https://api.openstreetmap.org/api/0.6/map.json?bbox=127.018,37.490,127.038,37.507
© OpenStreetMap contributors. Database licensed ODbL 1.0. Run with Shapely 2.
"""
import json, math, re, random
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union, polygonize
import shapely
from pathlib import Path
extract=Path('tools/gangnam.json')
raw=json.loads(extract.read_text(encoding='utf8'))['elements']
def to_local(n):
 x,z=(n['lon']-127.027601)*88423,(37.497956-n['lat'])*110993
 return (x*.9362-z*.3515,x*.3515+z*.9362)
points={n['id']:to_local(n) for n in raw if n['type']=='node'}
W=[(w.get('tags',{}),[points[k] for k in w['nodes']]) for w in raw if w['type']=='way']
B=[(t,Polygon(l).buffer(0)) for t,l in W if 'building' in t and len(l)>=3]
# Mapped towers may be a multipolygon relation with untagged segments.
# Keep the same signed, closed street outlines for rendering and contact.
ways={w['id']:[points[k] for k in w['nodes']] for w in raw if w['type']=='way'}
for item in raw:
 tags=item.get('tags',{})
 if item['type']!='relation' or tags.get('type')!='multipolygon' or not tags.get('building'): continue
 def boundaries(role):
  lines=[LineString(ways[m['ref']]) for m in item['members'] if m['role']==role and m['ref'] in ways]
  return unary_union(list(polygonize(unary_union(lines)))) if lines else Polygon()
 geom=boundaries('outer').difference(boundaries('inner'))
 if not geom.is_empty: B.append((tags,geom))
def compact(l):
 return [round(n,2) for pt in l for n in pt]
def ring(r):
 return compact(list(r.coords)[:-1])
def parts(g):
 return [i for i in shapely.get_parts(g) if i.geom_type=='Polygon' and i.area>2]
def positive(s):
 m=re.search(r'\d+(\.\d+)?',str(s))
 return float(m[0]) if m else 0
def main():
 rng=random.Random(217)
 roads=[]
 land=box(-640,-910,800,710)
 def road(points,w,name):
  roads.append([w,name,compact(points)])
 road([(0,-1100),(0,900)],36,'강남대로')
 road([(-1000,0),(0,0)],29,'서초대로')
 road([(0,0),(1000,0)],29,'테헤란로')
 road([(-900,-774),(0,-774)],24,'사평대로')
 road([(0,-774),(900,-774)],24,'봉은사로')
 road([(-900,586),(0,586)],19,'사임당로')
 road([(0,586),(900,586)],19,'역삼로')
 for t,l in W:
  kind=t.get('highway')
  if kind not in ('residential','service','unclassified','living_street','tertiary','secondary','primary','primary_link','secondary_link'):continue
  if t.get('name') in ('강남대로','서초대로','테헤란로','봉은사로','역삼로','사임당로','사평대로'):continue
  if t.get('tunnel')=='yes' or t.get('service') in ['driveway','parking_aisle'] or t.get('layer','').startswith('-'):continue
  width={'residential':6.5,'service':4,'living_street':5,'tertiary':11,'secondary':14,'primary':17}.get(kind,6.5)
  r=LineString(l).simplify(.4)
  if r.intersects(land):road(r.coords,width,t.get('name',''))
 strips=[LineString(list(zip(c[::2],c[1::2]))).buffer(w/2,quad_segs=3) for w,n,c in roads]
 paved=land.difference(unary_union(strips)).buffer(-1.8,quad_segs=2).buffer(1.8,quad_segs=2).simplify(.22)
 blocks=[[ring(g.exterior)]+[ring(i) for i in g.interiors] for g in parts(paved)]
 buildings=[]
 keep=land.difference(unary_union(strips[:7]).buffer(3))
 actual=0
 for t,g in B:
  if t.get('layer','').startswith('-') or t.get('location')=='underground' or t['building'] in ('roof','shed','construction','subway_entrance') or not g.intersects(keep):continue
  if g.area<20:continue
  for p in parts(g.intersection(keep)):
   if p.area<20:continue
   center=p.centroid
   frontage=min(abs(center.x),abs(center.y))<65
   height=positive(t.get('height')) or positive(t.get('building:levels'))*3.85
   actual+=int(bool(height))
   if not height: height=rng.choice([22,27,35,40,48,57,64] if frontage and p.area>260 else [8,11,14,15,16,18,20,22,26,28,30])
   name=t.get('name','')
   buildings.append([ring(p.simplify(.34).exterior),round(height,1),name])
 exits=[]
 for n in raw:
  t=n.get('tags',{})
  if t.get('railway')!='subway_entrance' or not t.get('ref','').isdigit() or n['type']!='node':continue
  x,z=to_local(n)
  if math.hypot(x,z)>340:continue
  if abs(x)<abs(z):
   nx,nz=math.copysign(1,x),0
   x=nx*18
  else:
   nx,nz=0,math.copysign(1,z)
   z=nz*14.5
  exits.append(dict(x=round(x,1),z=round(z,1),nx=nx,nz=nz,number=int(t['ref'])))
 world=dict(attribution='© OpenStreetMap contributors, ODbL 1.0 https://www.openstreetmap.org/copyright',roads=roads,blocks=blocks,buildings=buildings,exits=exits)
 Path('public/seoul.json').write_text(json.dumps(world,ensure_ascii=False,separators=(',',':')),encoding='utf8')
 print('buildings, mapped heights/levels, roads, plots, exits',len(buildings),actual,len(roads),len(blocks),len(exits))
if __name__=='__main__':main()

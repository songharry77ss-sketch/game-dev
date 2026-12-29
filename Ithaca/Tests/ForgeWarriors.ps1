$ErrorActionPreference='Stop'
# Export the same procedural meshes and FK/IK joint tracks used in the Unity player.
# The API shim below is for generation only. No Unity assemblies or third-party downloads.
$src= 'using System;using System.Collections.Generic;using UnityEngine;'
foreach($f in (Get-ChildItem -Path (Join-Path $PSScriptRoot '..\Unity\Assets\Scripts\Crew*.cs'))){
$src += [Environment]::NewLine + ((Get-Content -Raw -LiteralPath $f.FullName) -replace '(?m)^using .*?;','')
}
$api = @'
namespace UnityEngine.Rendering { public enum IndexFormat { UInt32 } }
namespace UnityEngine {
 public class GameObject { public Transform transform; public string name; public GameObject(string s){name=s;transform=new Transform{gameObject=this};} public T AddComponent<T>() where T:new() => new T(); }
 public class Transform {
 public string name=>gameObject.name;
 public Transform parent; public Vector3 localPosition;public Quaternion localRotation=Quaternion.identity;
 public Quaternion rotation=>parent==null?localRotation:parent.rotation*localRotation;
 public Vector3 position=>parent==null?localPosition:parent.position+parent.rotation*localPosition;
 public GameObject gameObject;public void SetParent(Transform p, bool b){parent=p;}
 public Vector3 InverseTransformPoint(Vector3 p)=>Quaternion.Inverse(rotation)*(p-position);
 public Matrix4x4 localToWorldMatrix=>default;public Matrix4x4 worldToLocalMatrix=>default;
 }
 public struct Vector2{public float x,y;public Vector2(float a,float b){x=a;y=b;}}
 public struct Vector3 {
 public float x,y,z; public Vector3(float a,float b,float c){x=a;y=b;z=c;}
 public static Vector3 right=>new Vector3(1,0,0); public static Vector3 up=>new Vector3(0,1,0);public static Vector3 forward=>new Vector3(0,0,1);public static Vector3 zero=>default;public static Vector3 down=>new Vector3(0,-1,0);
 public static Vector3 operator +(Vector3 a,Vector3 b)=>new Vector3(a.x+b.x,a.y+b.y,a.z+b.z);
 public static Vector3 operator -(Vector3 a,Vector3 b)=>new Vector3(a.x-b.x,a.y-b.y,a.z-b.z);
 public static Vector3 operator *(Vector3 a,float b)=>new Vector3(a.x*b,a.y*b,a.z*b);
 public static Vector3 operator *(float a,Vector3 b)=>b*a;
 public static float Dot(Vector3 a,Vector3 b)=>a.x*b.x+a.y*b.y+a.z*b.z;
 public static Vector3 Cross(Vector3 a,Vector3 b)=>new Vector3(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
 public float sqrMagnitude=>Dot(this,this); public float magnitude=>MathF.Sqrt(sqrMagnitude);public Vector3 normalized=>magnitude>.00001f?this*(1/magnitude):zero;
 public static Vector3 ProjectOnPlane(Vector3 a,Vector3 b)=>a-Dot(a,b)*b;
 public static Vector3 Lerp(Vector3 a,Vector3 b,float t)=>a*(1-t)+b*t;
 public override string ToString()=>$"({x:F3}, {y:F3}, {z:F3})";
 }
 public struct Matrix4x4{public static Matrix4x4 operator *(Matrix4x4 a,Matrix4x4 b)=>a;}
 public struct Quaternion {
 public System.Numerics.Quaternion q;
 public static Quaternion identity=>new Quaternion{q=System.Numerics.Quaternion.Identity};
 public static Quaternion Euler(float a,float b,float c)=>new Quaternion{q=System.Numerics.Quaternion.CreateFromYawPitchRoll(b*.017453292f,a*.017453292f,c*.017453292f)};
 public static Quaternion FromToRotation(Vector3 a,Vector3 b){a=a.normalized;b=b.normalized;var v=Vector3.Cross(a,b);float w=1+Vector3.Dot(a,b);return w<=.00001f ? Euler(180,0,0):new Quaternion{q=System.Numerics.Quaternion.Normalize(new System.Numerics.Quaternion(v.x,v.y,v.z,w))};}
 public static Quaternion operator *(Quaternion a,Quaternion b)=>new Quaternion{q=a.q*b.q};
 public static Vector3 operator *(Quaternion a,Vector3 b){var v=System.Numerics.Vector3.Transform(new System.Numerics.Vector3(b.x,b.y,b.z),a.q);return new Vector3(v.X,v.Y,v.Z);}
 public static Quaternion Inverse(Quaternion a)=>new Quaternion{q=System.Numerics.Quaternion.Inverse(a.q)};
 public static Quaternion Slerp(Quaternion a,Quaternion b,float t)=>new Quaternion{q=System.Numerics.Quaternion.Slerp(a.q,b.q,t)};
 public static Quaternion LookRotation(Vector3 a,Vector3 b){if(a.sqrMagnitude<.000001f)throw new Exception("zero direction");return Euler(-MathF.Asin(a.normalized.y)*57.29578f,MathF.Atan2(a.x,a.z)*57.29578f,0);}
 }
 public static class Mathf {
 public static float Pow(float x,float y)=>MathF.Pow(x,y);public static float Exp(float x)=>MathF.Exp(x);public const float PI=MathF.PI; public static float Cos(float x)=>MathF.Cos(x);public static float Sin(float x)=>MathF.Sin(x);public static float Abs(float x)=>MathF.Abs(x);public static float Sqrt(float x)=>MathF.Sqrt(x);public static float Lerp(float x,float y,float t)=>x+(y-x)*Clamp01(t);public static float Clamp(float x,float a,float b)=>Math.Clamp(x,a,b);public static float Clamp01(float x)=>Clamp(x,0,1);public static int RoundToInt(float x)=>(int)MathF.Round(x);public static float Max(float x,float y)=>MathF.Max(x,y);
 public static float InverseLerp(float a,float b,float x)=>Clamp01((x-a)/(b-a)); public static float SmoothStep(float a,float b,float t)=>Lerp(a,b,t*t*(3-2*t));
 }
 public class Shader {public static Shader Find(string s)=>new Shader();}
 public struct Color32 {public byte r,g,b,a;public Color32(byte r,byte g,byte b,byte a){this.r=r;this.g=g;this.b=b;this.a=a;}}
 public enum TextureFormat{RGBA32}
 public class Texture2D{public string name;public int anisoLevel;public Texture2D(int w,int h, TextureFormat fmt,bool mip,bool lin){}public static List<Color32[]> maps=new List<Color32[]>();public void SetPixels32(Color32[] colors){maps.Add(colors);} public void Apply(bool a,bool b){}}
 public class Material {public string name;public Texture2D mainTexture;public Material(Shader s){} public bool HasProperty(string s)=>true;public void SetFloat(string s,float v){} public void SetTexture(string s,Texture2D t){} public void EnableKeyword(string s){} public static bool operator !(Material m)=>m==null;}
 public struct Bounds {public Bounds(Vector3 c,Vector3 size){}}
 public enum SkinQuality{Bone2}
 public struct BoneWeight{public int boneIndex0,boneIndex1;public float weight0,weight1;}
 public class SkinnedMeshRenderer {public Mesh sharedMesh;public Transform rootBone;public Transform[] bones;public SkinQuality quality;public Material sharedMaterial;public Bounds localBounds;public static SkinnedMeshRenderer last;public SkinnedMeshRenderer(){last=this;}}
 public class Mesh {
 public string name;public Rendering.IndexFormat indexFormat; public BoneWeight[] boneWeights;public Matrix4x4[] bindposes;
 public List<Vector3> verts;public List<int> inds;
 public void SetVertices(List<Vector3> l){verts=l;}
 public List<Vector2> uv;public void SetUVs(int i,List<Vector2> l){uv=l;foreach(var q in l)if(q.x<0||q.y<0||q.x>1||q.y>1)throw new Exception("UV");}
 public void SetTriangles(List<int> a,int b){inds=a;foreach(var i in a)if(i<0||i>=verts.Count)throw new Exception("index out of bounds");}
 public void RecalculateNormals(){} public void RecalculateTangents(){} public void RecalculateBounds(){}public static bool operator !(Mesh m)=>m==null;}
}
public sealed partial class Crew {
 static void Position(System.IO.BinaryWriter w,Vector3 p) {
  if(!float.IsFinite(p.sqrMagnitude))throw new Exception("invalid vector");
  w.Write((short)MathF.Round(p.x*10000));w.Write((short)MathF.Round(p.y*10000));w.Write((short)MathF.Round(p.z*10000));
 }
 static void Quat(System.IO.BinaryWriter w,Quaternion q){
  var r=System.Numerics.Quaternion.Normalize(q.q);
  foreach(var f in new[]{r.X,r.Y,r.Z,r.W}){
   if(!float.IsFinite(f))throw new Exception("invalid rotation");
   w.Write((short)MathF.Round(f*32767));
  }
 }
 static string Payload(Action<System.IO.BinaryWriter> bake){
  using(var ms=new System.IO.MemoryStream()){
   using(var w=new System.IO.BinaryWriter(ms))bake(w);
   return Convert.ToBase64String(ms.ToArray());
  }
 }
 void Body(System.IO.BinaryWriter w,Mesh body){
  w.Write(body.verts.Count); w.Write(body.inds.Count);
  if(body.verts.Count>65535)throw new Exception("16-bit vertex limit exceeded");
  for(int i=0;i<body.verts.Count;i++){
   Position(w,body.verts[i]);
   w.Write((ushort)MathF.Round(body.uv[i].x*65535));
   w.Write((ushort)MathF.Round(body.uv[i].y*65535));
   var b=body.boneWeights[i];
   if(b.boneIndex0>=rig.Length || b.boneIndex1>=rig.Length ||
     MathF.Abs(1-b.weight0-b.weight1)>.00001f)throw new Exception("invalid weights");
   w.Write((byte)b.boneIndex0);w.Write((byte)b.boneIndex1);w.Write((byte)MathF.Round(b.weight1*255));
  }
  foreach(int index in body.inds)w.Write((ushort)index);
 }
 void Hierarchy(System.IO.BinaryWriter w){
  w.Write((byte)rig.Length);
  for(int i=0;i<rig.Length;i++){
   w.Write((sbyte)Array.IndexOf(rig,rig[i].parent));
   Position(w,i==Pelvis?V(0,HipHeight,0):rig[i].localPosition);
  }
 }
 void Track(System.IO.BinaryWriter w,string action,int ticks){
  w.Write((ushort)(ticks+1));
  bool locomotion=action=="walk" || action=="sprint";
  for(int i=0;i<=ticks;i++){
   float t=(float)i/ticks;
   stride=locomotion ? t*2*MathF.PI : 0;
   breath=action=="idle"?t*2*MathF.PI/2.55f : locomotion?t*.52f:t*.82f;
   if(action=="seated")Pose(0,0,true);
   else FightPose(action=="walk"?2.6f:action=="sprint"?6.35f:0,0,action=="walk"?"idle":action,t);
   Position(w,rig[Pelvis].localPosition);
   foreach(var j in rig)Quat(w,j.localRotation);
   if(i*100==ticks*54 && (action=="light"||action=="returnCut"||action=="finisher"||action=="heavy"||action=="enemy")){
    var tip=rig[14].position+rig[14].rotation*Vector3.forward*.95f;
    if(tip.z<1.65f || MathF.Abs(tip.x)>.145f || tip.y<.73f || tip.y>1.52f)
     throw new Exception(action+" misses contact line: "+tip);
   }
   if(action=="dead" && (rig[5].position.y<.075f || rig[8].position.y<.075f))
    throw new Exception("heel below deck");
  }
 }
 static void Surface(System.IO.BinaryWriter w){
  // Downsample once, retaining the C# forge's actual metallic and gloss masks.
  var pigment=Texture2D.maps[0];var gloss=Texture2D.maps[1];
  for(int y=0;y<384;y+=2)for(int x=0;x<1024;x+=2){
   int index=x+y*1024;
   int r=0,g=0,b=0,m=0,s=0;
   for(int k=0;k<4;k++){
     int p=index+(k%2)+(k/2)*1024;
     r+=pigment[p].r;g+=pigment[p].g;b+=pigment[p].b;
     m+=gloss[p].r;s+=gloss[p].a;
   }
   w.Write((byte)(r/4));w.Write((byte)(g/4));w.Write((byte)(b/4));
   w.Write((byte)(m/4));w.Write((byte)(255-s/4));
  }
 }
 public static string Export(string destination){
  string report="";
  var colors=new Dictionary<int,Material>();
  using(var stream=new System.IO.StreamWriter(destination,false,new System.Text.UTF8Encoding(false))){
   stream.WriteLine("// Generated by Tests/ForgeWarriors.ps1 from Crew*.cs. Unity +Z and bind space are preserved.");
   stream.WriteLine("export const forgings = {");
   for(int i=0;i<3;i++){
    var c=new Crew(new GameObject("root").transform,i==0,colors,i==1);
    var m=SkinnedMeshRenderer.last.sharedMesh;
    report+=$"{m.name}: {m.verts.Count} vertices, {m.inds.Count/3} triangles\n";
    void Record(string key,Action<System.IO.BinaryWriter> write)=>
     stream.WriteLine("  "+key+": '"+Payload(write)+"',");
    Record(i==0?"hero":i==1?"enemy":"damon",w=>c.Body(w,m));
    if(i==0){
     Record("joints",c.Hierarchy);
     Record("maps",Surface);
     foreach(var action in new[]{"idle","walk","sprint","light","returnCut","finisher","heavy","enemy","parry","block","dodge","hit","dead"})
       Record("motion_"+action,w=>c.Track(w,action,action=="idle"?60:50));
    }
    if(i==2)foreach(var action in new[]{"idle","walk","seated"})
       Record("damon_"+action,w=>c.Track(w,action,action=="idle"?60:40));
   }
   stream.WriteLine("};");
  }
  return report;
 }
}
'@
Add-Type -TypeDefinition ($src + [Environment]::NewLine + $api)
$outputFolder=[System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\Arena'))
[System.IO.Directory]::CreateDirectory($outputFolder) | Out-Null
[Crew]::Export((Join-Path $outputFolder 'warriorData.mjs'))


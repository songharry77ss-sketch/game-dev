# Export the authored C# meshes without opening Unity. The shim covers only construction.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$src = [string](Get-Content -LiteralPath (Join-Path $root 'Unity/Assets/Scripts/BeachStage.cs') -Raw)
$src += [Environment]::NewLine + [string]((Get-Content -LiteralPath (Join-Path $root 'Unity/Assets/Scripts/BeachGrain.cs') -Raw).Replace('using UnityEngine;',''))
$src += [Environment]::NewLine + [string]((Get-Content -LiteralPath (Join-Path $root 'Unity/Assets/Scripts/BeachMotion.cs') -Raw).Replace('using UnityEngine;','').Replace('using System.Collections.Generic;',''))
$stub = @'
namespace UnityEngine.Rendering { public enum AmbientMode {Flat,Trilight} public enum IndexFormat{UInt32} public enum ShadowCastingMode {Off} }
namespace UnityEngine {
using V=System.Numerics.Vector3;
using Q=System.Numerics.Quaternion;
using System;
public enum LightType {Directional,Point}
public enum LightShadows {Hard,None}
public enum FogMode {Linear}
public static class Mathf{
public static float Sqrt(float f)=>MathF.Sqrt(f);
public static float Abs(float f)=>MathF.Abs(f);
public static float Clamp01(float f)=>Math.Clamp(f,0,1);
public static int Clamp(int a,int b,int c)=>Math.Clamp(a,b,c);
public static float PI = MathF.PI;
public static float Cos(float f)=>MathF.Cos(f);
public static float Sin(float f)=>MathF.Sin(f);
public static float Lerp(float x,float y,float t)=>x+(y-x)*t;
public static float Max(float x,float y)=>MathF.Max(x,y);
}
public struct Vector3 {
internal V v;
public override string ToString()=>v.ToString();
public Vector3(float x,float y,float z){v=new V(x,y,z);}
public Vector3(V a){v=a;}
public float x=>v.X;public float y=>v.Y;public float z=>v.Z;
public static Vector3 right=>new Vector3(V.UnitX);
public static Vector3 up=>new Vector3(V.UnitY);
public static Vector3 forward=>new Vector3(V.UnitZ);
public static Vector3 operator +(Vector3 a,Vector3 b)=>new Vector3(a.v+b.v);
public static Vector3 operator -(Vector3 a,Vector3 b)=>new Vector3(a.v-b.v);
public static Vector3 operator *(float s, Vector3 a)=>new Vector3(a.v*s);
public static Vector3 operator *(Vector3 a,float s)=>new Vector3(a.v*s);
public static Vector3 Scale(Vector3 a, Vector3 b)=>new Vector3(a.v*b.v);
public static Vector3 Lerp(Vector3 a,Vector3 b,float t)=>new Vector3(V.Lerp(a.v,b.v,t));
public Vector3 normalized=>new Vector3(V.Normalize(v));
}
public struct Quaternion {
internal Q q;
public Quaternion(Q v){q=v;}
public static Vector3 operator *(Quaternion a,Vector3 v)=>new Vector3(V.Transform(v.v,a.q));
public static Quaternion Euler(float x,float y,float z)=>new Quaternion(Q.CreateFromYawPitchRoll(y*MathF.PI/180,x*MathF.PI/180,z*MathF.PI/180));
public static Quaternion LookRotation(Vector3 p)=>new Quaternion(Q.Identity);
public static Quaternion FromToRotation(Vector3 a,Vector3 b){
var c=V.Normalize(a.v); var d=V.Normalize(b.v);
return new Quaternion(Q.Normalize(new Q(V.Cross(c,d),V.Dot(c,d)+1)));
}
}
public class Object {public static void Destroy(Object o){}}
public class MonoBehaviour:Object {}
public struct Vector4 { public float x,y,z,w; public Vector4(float a,float b,float c,float d){x=a;y=b;z=c;w=d;}}
public static class Time {public static float time;}
public static class Resources {public static T Load<T>(string path) where T:class=>typeof(T)==typeof(Shader) ? new Shader() as T : null;}
public enum TextureFormat {RGBA32}
public enum FilterMode {Trilinear}
public enum TextureWrapMode {Repeat}
public class Texture2D:Object{public string name;public FilterMode filterMode; public TextureWrapMode wrapMode;public int anisoLevel; public Texture2D(int x,int y,TextureFormat f,bool a,bool b){}public static Color32[] field; public void SetPixels32(Color32[] d){field=d;}public void Apply(bool mip,bool free){}}
public class Bounds {public void Expand(int i){}}
public class Color{}
public class Color32:Color{public byte r,g,b,a; public Color32(byte r,byte g,byte b,byte a){this.r=r;this.g=g;this.b=b;this.a=a;}}
public class Transform {public GameObject gameObject=>new GameObject("Parent");public Quaternion localRotation; public Vector3 localPosition; public void SetParent(Transform parent,bool worldPositionStays){}}
public class GameObject{
public string name;
public GameObject(string n){name=n;}
public Transform transform=new Transform();
public T AddComponent<T>() where T:new()=>new T();
}
public class Material:Object {public void SetColor(string name,Color c){}public int renderQueue;public void SetVector(string n,Vector4 v){}public void SetTexture(string n,Texture2D t){}
public Color color;public string name; public Material(Shader s){}
public bool HasProperty(string s)=>true;public void SetFloat(string s,float v){}
}
public class Shader {public bool isSupported=true;public static Shader Find(string s)=>new Shader();}
public class Mesh:Object {public Bounds bounds=new Bounds(); public UnityEngine.Rendering.IndexFormat indexFormat;
List<Vector4> cards; public void SetUVs(int a,List<Vector4> b){cards=b;}
static System.IO.MemoryStream bytes=new System.IO.MemoryStream();
public static string Pack(){
 var writer=new System.IO.BinaryWriter(bytes);
 foreach(var p in Texture2D.field){writer.Write(p.r);writer.Write(p.g);writer.Write(p.b);writer.Write(p.a);}
 writer.Flush();
 return Convert.ToBase64String(bytes.ToArray());
}
public void SetTriangles(List<int> ix,int sub)=>SetTriangles(ix.ToArray(),sub);
public static int total,largest;
List<Vector3> orig;
public string name;
public static List<List<Vector3>> all=new List<List<Vector3>>();
public void SetVertices(List<Vector3> vs){orig=vs; total+=vs.Count; largest=Math.Max(largest,vs.Count);}
public void SetTriangles(int[] ix,int sub){
var w=new System.IO.BinaryWriter(bytes);
V lo=new V(float.MaxValue),hi=new V(float.MinValue);
foreach(var p in orig){lo=V.Min(lo,p.v);hi=V.Max(hi,p.v);}
var step=V.Max(hi-lo,new V(.00001f))/65535f;
bool include=orig.Count!=ix.Length;
w.Write(orig.Count);w.Write(include?ix.Length:0);
w.Write(lo.X);w.Write(lo.Y);w.Write(lo.Z);
w.Write(step.X);w.Write(step.Y);w.Write(step.Z);
foreach(var p in orig){
 var d=(p.v-lo)/step;
 w.Write((ushort)Math.Clamp(MathF.Round(d.X),0,65535));
 w.Write((ushort)Math.Clamp(MathF.Round(d.Y),0,65535));
 w.Write((ushort)Math.Clamp(MathF.Round(d.Z),0,65535));}
if(include)foreach(int item in ix) w.Write((ushort)item);
if(cards!=null)foreach(var p in cards){w.Write(p.x);w.Write(p.y);w.Write(p.z);w.Write(p.w);}
w.Flush();
var expanded=new List<Vector3>();
foreach(int i in ix)expanded.Add(orig[i]);
all.Add(expanded);
}
public void RecalculateNormals(){}
public void UploadMeshData(bool t){}
public static string Report(){
int verts=0,degen=0,max=0,bad=0;
foreach(var vs in all){
verts+=vs.Count;max=Math.Max(vs.Count,max);
for (int j=0;j<vs.Count;j+=3) {
var a=vs[j].v;var b=vs[j+1].v;var c=vs[j+2].v;
var area=V.Cross(b-a,c-a).Length();
if (!float.IsFinite(area)) bad++;
if(area<1e-8 && all.IndexOf(vs)<14) degen++;
}}
return $"meshes={all.Count} triangles={verts/3} total vtx={total} biggest vtx={largest} bad={bad} degenerate={degen}";
}
}
public class MeshFilter {public Mesh sharedMesh;}
public class MeshRenderer {public bool receiveShadows;public Material sharedMaterial; public UnityEngine.Rendering.ShadowCastingMode shadowCastingMode;}
public static class RenderSettings {public static UnityEngine.Rendering.AmbientMode ambientMode; public static Color ambientLight,fogColor,ambientSkyColor,ambientEquatorColor,ambientGroundColor; public static bool fog; public static FogMode fogMode; public static float fogStartDistance, fogEndDistance;}
public class Light {public Transform transform=new Transform();public LightType type; public Color color; public float intensity,shadowStrength,range; public LightShadows shadows;}
}
'@
Add-Type -TypeDefinition ($src + [Environment]::NewLine + $stub)
[BeachStage]::Build([UnityEngine.Transform]::new())
[UnityEngine.Mesh]::Report()

$payload = [UnityEngine.Mesh]::Pack()
$banner = "// Quantized mesh positions, local indices, card attributes and one 256 px tile. Generated by Tests/CoastExport.ps1."
[IO.File]::WriteAllText((Join-Path $root 'Arena/coast-data.mjs'),$banner + [Environment]::NewLine + "export default '" + $payload + "';" + [Environment]::NewLine,[System.Text.UTF8Encoding]::new($false))

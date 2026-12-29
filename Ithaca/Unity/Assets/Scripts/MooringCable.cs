using UnityEngine;

// One draw for the three twisted strands. Both cut ends share the same knot
// until the blade is level with the rope. The hitch on the post stays put.
sealed class MooringCable
{
    const int Sides=5, Segments=32, Strands=3;
    static readonly Vector3 Post=new Vector3(-4.53f,.564f,26.08f);
    static readonly Vector3 Cut=new Vector3(-4.71f,.56f,26.11f);
    static readonly Vector3 Ship=new Vector3(-6.28f,.52f,26.35f);
    readonly Vector3[] vertices=new Vector3[(Segments+1)*Sides*Strands*2];
    readonly Vector3[] normals=new Vector3[(Segments+1)*Sides*Strands*2];
    readonly Mesh mesh;
    float previous=-1;
    public MooringCable(Transform parent)
    {
        var go=new GameObject("Cast off | hawser");
        go.transform.SetParent(parent,false);
        mesh=parent.GetComponent<BeachMotion>().Keep(new Mesh { name="Cast off | rope" });
        mesh.MarkDynamic();
        SetCut(0);
        int[] triangles=new int[Segments*Sides*Strands*2*6];
        int count=0;
        for(int i=0;i<2*Strands;i++)
        for(int j=0;j<Segments;j++)
        for(int k=0;k<Sides;k++)
        {
            int start=(i*(Segments+1)+j)*Sides;
            int a=start+k,b=start+(k+1)%Sides;
            triangles[count++]=a;triangles[count++]=b;triangles[count++]=a+Sides;
            triangles[count++]=b;triangles[count++]=b+Sides;triangles[count++]=a+Sides;
        }
        mesh.triangles=triangles;
        mesh.bounds=new Bounds(new Vector3(-5.5f,.36f,26.2f),new Vector3(3,2,2));
        go.AddComponent<MeshFilter>().sharedMesh=mesh;
        var rigging=parent.Find("Coast | Rigging");
        var fixedRope=parent.GetComponent<BeachMotion>().Keep(
            new Material(rigging.GetComponent<MeshRenderer>().sharedMaterial){ name="Bollard hawser" });
        if(fixedRope.HasProperty("_Finish"))fixedRope.SetVector("_Finish",new Vector4(.77f,0,4.75f,1.78f));
        go.AddComponent<MeshRenderer>().sharedMaterial=fixedRope;
    }

    public void SetCut(float fraction)
    {
        float t=Mathf.InverseLerp(.775f,1,fraction);
        if(Mathf.Abs(t-previous)<.0005f)return;
        previous=t;
        float release=1-(1-t)*(1-t);
        Vector3 whiplash=new Vector3(-.525f*release,.105f*Mathf.Sin(4.8f*t)-.32f*t*t,.133f*t);
        for(int end=0;end<2;end++)
        {
            for(int j=0;j<=Segments;j++)
            {
                float u=(float)j/Segments;
                Vector3 center=end==0 ?
                    Vector3.Lerp(Post,Cut+new Vector3(.05f,-.18f,.046f)*release,u) :
                    Vector3.Lerp(Cut+whiplash,Ship,u)-Vector3.up*(.215f*Mathf.Sin(Mathf.PI*u)*(1-t*.87f));
                float twist=end==0 ? (u-1)*6 : 48*u;
                for(int strand=0;strand<Strands;strand++)
                {
                    float theta=twist+strand*(Mathf.PI*2/Strands);
                    Vector3 axis=new Vector3(0,Mathf.Cos(theta),-Mathf.Sin(theta));
                    float tease=release*(end==0?u*u*u:Mathf.Pow(1-u,9));
                    Vector3 core=center+axis*(.018f+.032f*tease);
                    int start=(((end*Strands+strand)*(Segments+1))+j)*Sides;
                    for(int k=0;k<Sides;k++)
                    {
                        float a=k*(Mathf.PI*2/Sides);
                        Vector3 n=new Vector3(0,Mathf.Cos(a),-Mathf.Sin(a));
                        normals[start+k]=n;
                        vertices[start+k]=core+n*.018f;
                    }
                }
            }
        }
        mesh.vertices=vertices;
        mesh.normals=normals;
    }
}

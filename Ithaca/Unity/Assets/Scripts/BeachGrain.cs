using UnityEngine;

/// <summary>One periodic, linear RGBA field for rock, sand, woven cloth, smoke and surf.</summary>
static class BeachGrain
{
    const int Size = 256;

    static float Hash(int a, int b, int seed)
    {
        unchecked
        {
            uint h = (uint)a*0x9e3779b1u + (uint)b*0x85ebca6bu + (uint)seed;
            h = (h ^ (h >> 16)) * 0x7feb352du;
            h = (h ^ (h >> 15)) * 0x846ca68bu;
            return (h & 65535u) / 65535f;
        }
    }

    static float Noise(float x, float z, int size, int seed)
    {
        x *= size; z *= size;
        int a = (int)x, b = (int)z;
        x -= a; z -= b;
        x = x*x*(3-2*x); z = z*z*(3-2*z);
        int c = (a+1)%size, d = (b+1)%size;
        float row0 = Hash(a,b,seed)*(1-x)+Hash(c,b,seed)*x;
        float row1 = Hash(a,d,seed)*(1-x)+Hash(c,d,seed)*x;
        return row0*(1-z)+row1*z;
    }

    static float Pebble(float u, float v)
    {
        const int cells = 28;
        float x = u*cells, y = v*cells;
        int ix = (int)x, iy = (int)y;
        float first = 10, second = 10;
        for (int j = iy-1; j <= iy+1; j++)
        for (int i = ix-1; i <= ix+1; i++)
        {
            int a = (i+cells)%cells, b = (j+cells)%cells;
            float dx = i+.12f+.76f*Hash(a,b,13)-x;
            float dy = j+.12f+.76f*Hash(a,b,97)-y;
            float d = dx*dx+dy*dy;
            if (d < first) { second = first; first = d; }
            else if (d < second) second = d;
        }
        return Mathf.Sqrt(Mathf.Clamp01((second-first)*2)) * Mathf.Clamp01(1-first);
    }

    static byte Byte(float value) => (byte)(255*Mathf.Clamp01(value));

    public static Texture2D Generate()
    {
        var texture = new Texture2D(Size,Size,TextureFormat.RGBA32,true,true)
        {
            name="Coast | basalt, tide and ash", wrapMode=TextureWrapMode.Repeat,
            filterMode=FilterMode.Trilinear, anisoLevel=2
        };
        var data = new Color32[Size*Size];
        for (int y = 0; y < Size; y++)
        for (int x = 0; x < Size; x++)
        {
            float u = (x+.5f)/Size, v = (y+.5f)/Size;
            float ridges = .55f*Noise(u,v,8,77)+.25f*Noise(u,v,16,7)
                         + .14f*Noise(u,v,32,83)+.06f*Noise(u,v,64,11);
            float broad = .68f*Noise(u,v,4,66)+.32f*Noise(u,v,9,33);
            data[x+y*Size] = new Color32(Byte(ridges),Byte(broad),Byte(Pebble(u,v)),Byte(Hash(x,y,57)));
        }
        texture.SetPixels32(data);
        texture.Apply(true,true);
        return texture;
    }
}

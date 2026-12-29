using System;
using static System.Math;

// Bake facial relief against the neutral pose, in millimetres.
// Run from Ithaca in a fresh PowerShell 7 process:
// Add-Type -Path ./Tests/MarinerSurface.cs
// [MarinerSurface]::Bake((Join-Path $PWD 'Unity/Assets/Resources/Mariner.bytes'))
public static class MarinerSurface
{
    static double Sat(double x)=>Max(0,Min(1,x));
    static double Curve(double x){x=Sat(x);return x*x*(3-2*x);}
    static double G(double x,double width)=>Exp(-x*x/(width*width));
    static double Patch(double x,double y,double a,double b)=>G(x,a)*G(y,b);
    static byte Encode(double value)=>(byte)(Sat(value)*255+.5);
    static double Grain(int x,int y)
    {
        unchecked {
            uint p=(uint)(91363*x+y*1782659);
            p^=p>>17;p*=0x3ac05635;p^=p>>12;p*=0xbac6e125;p^=p>>19;
            return (p&65535)/32768.0-1;
        }
    }
    static double Dapple(double x,double y,double scale)
    {
        x/=scale;y/=scale;
        int i=(int)Floor(x), j=(int)Floor(y);
        double u=Curve(x-i),v=Curve(y-j);
        return (1-v)*((1-u)*Grain(i,j)+u*Grain(i+1,j))
              +v*((1-u)*Grain(i,j+1)+u*Grain(i+1,j+1));
    }
    public static void Bake(string path)
    {
        const int dim=512;
        var pixels=new byte[dim*dim*4];
        int k=0;
        for(int row=0;row<dim;row++)
        for(int col=0;col<dim;col++)
        {
            double side=(col+.5)*192/dim-96, y=(row+.5)*192/dim-104;
            double x=Abs(side), r=x-32;
            double spot=Grain(col,row), grain=Dapple(side,y,.64);
            double fleck=Dapple(side,y,1.6),mid=Dapple(side,y,4.5);
            double broad=Dapple(side,y,13)+mid*.57+fleck*.23;
            double pore=.058*spot+.054*grain+.027*fleck+.025*broad;
            double copper=.46+.08*broad+.052*fleck;
            double relief=.5+.12*grain+.16*spot+.062*fleck;
            double light=1+pore;
            double line=0;
            // Brow overhang, soft under-eye bags and crow's feet.
            double socket=Patch(r,y-5,20,12);
            double lid=y-2-.045*r;
            light-=.54*socket+.21*Patch(r+8,lid-5,13,6)+.14*Patch(r,lid+8,17,6);
            light-=.27*Patch(r+1,y-17-.75*Sin(.2*r)-side*.027,22,4);
            line+=.19*Patch(r+1,y+10-.016*r*r,14,.89);
            light+=.11*Patch(r+1,y+11.3-.016*r*r,15,1.34);
            copper+=.19*Patch(r+4,y+8,18,7);
            for(int n=-1;n<=1;n++)
                line+=.17*Patch(x-52,lid+3-(x-44)*(.30*n-.18)+.26*mid,7,.49);
            double cheek=Patch(x-46,y+20,21,13);
            light+=.13*cheek-.20*Patch(x-53,y+40,16,11);
            copper+=.25*cheek+.31*Patch(x,y+32,17,11);
            // Curved forehead creases with a brighter bank underneath.
            for(int n=0;n<4;n++)
            {
                double d=y-28-6*n-1.55*Sin(side*.113+n*.41)-.0009*x*x+.41*mid+.19*fleck;
                double taper=G(x-20,23)*(.62+.38*Sin(side*.157+1.65*n));
                line+=.19*taper*G(d,.69);
                light+=.11*taper*G(d+1,.8);
            }
            line+=.22*Patch(x-4-.26*(y-22)+.31*mid,y-20,1,9);
            light-=.34*Curve((y-32+.0025*x*x+mid*2)/24);
            // Nose, philtrum, smile folds and the tiny shadow under the lip.
            light+=.095*Patch(x-2,y+14,5,20);
            light-=.21*Patch(x-12,y+18,4.6,17);
            light-=.44*Patch(x,y+41,14,4.7)+.39*Patch(x-11,y+39,6,3);
            line+=.21*Patch(x-17-.37*(y+37),y+37,1.55,5);
            double fold=x-19+.55*(y+43)-1.3*Sin(.22*y);
            line+=.31*Patch(fold,y+52,1.9,15);
            light+=.1*Patch(fold-2.8,y+54,2.6,16);
            light-=.24*Patch(x,y+51,2.8,6.4)+.35*Patch(x,y+69,16,3);
            copper+=.3*Patch(x,y+62,27,4.6);
            light-=.32*Patch(x-24,y+62,5,4);
            // Weathered spots, small cuts, mottled stubble under the 3D locks.
            light-=.28*Curve((fleck+grain*.6+mid*.28-.81)*3.5)*(cheek+.28);
            double root=-78+8*G(x,9)+48*Curve((x-16)/64)+2.7*mid+fleck;
            double beard=Curve((root-y+15)/17);
            double moustache=G(y+49+.015*x*x,6)*Curve((35-x)/11)*(.69+.31*Curve(x/4));
            double stubble=Max(beard,moustache);
            stubble=Sat(stubble*(.85+.27*Dapple(side+Sign(side)*y*.24,y*.38,.47)+.22*spot));
            relief-=line*.65;
            pixels[k++]=Encode((light-line)/1.4);
            pixels[k++]=Encode(copper);
            pixels[k++]=Encode(stubble);
            pixels[k++]=Encode(relief);
        }
        System.IO.File.WriteAllBytes(path,pixels);
    }
}

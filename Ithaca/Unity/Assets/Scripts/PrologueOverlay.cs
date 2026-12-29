using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering.Universal;
using UnityEngine.UI;

// Screen-space canvas with the same layout code, fonts and element pool in
// both the live player and the isolated camera used for input verification.
public sealed partial class Prologue
{
    Canvas overlay;
    Camera proofCamera;
    RenderTexture proofFrame;
    // The overlay owns these transforms exclusively. Remember the last
    // layout in logical pixels to avoid reading every RectTransform each
    // frame just to find that a label or key cap has not moved.
    sealed class OverlaySlot<T> where T:Graphic
    {
        public T graphic;
        public RectTransform rect;
        public int sibling=-1;
        public Vector2 center,size;
        public float degrees;
        public int requestedSize;
        public float measuredWidth,measuredScale;

        public void Hide()
        {
            graphic.gameObject.SetActive(false);
            sibling=-1;
        }
    }
    readonly List<OverlaySlot<Text>> typePool=new List<OverlaySlot<Text>>(44);
    readonly List<OverlaySlot<RawImage>> inkPool=new List<OverlaySlot<RawImage>>(88);
    Texture2D whiteInk;
    bool orderChanged;
    int textUsed,inkUsed,lastText,lastInk,order;
    float uiScale;

    void PrepareOverlay()
    {
        var root=new GameObject("Voyage | interface",typeof(RectTransform),typeof(Canvas));
        root.layer=5;
        root.transform.SetParent(transform,false);
        overlay=root.GetComponent<Canvas>();
        overlay.renderMode=RenderMode.ScreenSpaceOverlay;
        overlay.pixelPerfect=false;
        whiteInk=Texture2D.whiteTexture;
        if(!CompositeHud)return;
        // When the player is hidden Windows may skip the swap chain and all
        // OnGUI repaints. Composite this exact canvas over the isolated camera.
        proofFrame=new RenderTexture(Screen.width,Screen.height,24,RenderTextureFormat.ARGB32,RenderTextureReadWrite.sRGB);
        proofFrame.Create();
        proofCamera=Group("UI capture").gameObject.AddComponent<Camera>();
        proofCamera.enabled=false;
        proofCamera.orthographic=true;
        proofCamera.orthographicSize=Screen.height*.5f;
        proofCamera.clearFlags=CameraClearFlags.SolidColor;
        proofCamera.backgroundColor=Color.black;
        proofCamera.allowHDR=false;
        proofCamera.allowMSAA=false;
        // The world, including shadows, is already in playbackFrame.
        // Only unlit canvas graphics inhabit this camera's layer.
        var proofData=proofCamera.GetUniversalAdditionalCameraData();
        proofData.renderShadows=false;
        proofData.requiresDepthTexture=false;
        proofData.requiresColorTexture=false;
        proofData.volumeLayerMask=0;
        proofCamera.cullingMask=1<<5;
        proofCamera.targetTexture=proofFrame;
        proofCamera.transform.position=Vector3.back*1500;
        lens.cullingMask&=~(1<<5);
        overlay.renderMode=RenderMode.ScreenSpaceCamera;
        overlay.worldCamera=proofCamera;
        overlay.planeDistance=8;
    }

    void DrawOverlay()
    {
        if(!overlay)PrepareOverlay();
        uiScale=Scale;
        if(overlay.scaleFactor!=uiScale)overlay.scaleFactor=uiScale;
        textUsed=inkUsed=order=0;
        orderChanged=false;
        if(CompositeHud)Picture(playbackFrame,0,0,Screen.width/uiScale,Screen.height/uiScale);
        DrawStoryHud();
        for(int i=textUsed;i<lastText;i++)typePool[i].Hide();
        for(int i=inkUsed;i<lastInk;i++)inkPool[i].Hide();
        lastText=textUsed;lastInk=inkUsed;
        if(CompositeHud)
        {
            Canvas.ForceUpdateCanvases();
            proofCamera.Render();
            hudFrames++;
        }
    }

    OverlaySlot<T> Element<T>(List<OverlaySlot<T>> pool,ref int used,Rect area,float degrees=0) where T:Graphic
    {
        if(used==pool.Count)
        {
            var node=new GameObject(typeof(T)==typeof(Text)?"Type":"Ink",typeof(RectTransform));
            node.layer=5;
            node.transform.SetParent(overlay.transform,false);
            T graphic=node.AddComponent<T>();
            graphic.raycastTarget=false;
            // Every element is a direct child of this unmasked canvas.
            if(graphic is MaskableGraphic surface)surface.maskable=false;
            var transformRect=graphic.rectTransform;
            transformRect.anchorMin=transformRect.anchorMax=Vector2.up;
            if(graphic is Text line)
            {
                line.supportRichText=false;
                line.horizontalOverflow=HorizontalWrapMode.Overflow;
                line.verticalOverflow=VerticalWrapMode.Overflow;
                line.resizeTextForBestFit=false;
            }
            // Pixel snapping is disabled. Keeping a unit quad for images
            // lets stamina and enemy bars animate by transform alone, without
            // asking uGUI to regenerate their geometry or recalculate layout.
            else transformRect.sizeDelta=Vector2.one;
            pool.Add(new OverlaySlot<T>{graphic=graphic,rect=transformRect});
        }
        var item=pool[used++];
        var rect=item.rect;
        if(item.sibling<0)rect.gameObject.SetActive(true);
        // A moved sibling can shift every later item. The unchanged prefix
        // is already in draw order, even if the old tail has been hidden.
        if(item.sibling!=order)orderChanged=true;
        if(orderChanged&&rect.GetSiblingIndex()!=order)rect.SetSiblingIndex(order);
        item.sibling=order++;
        Vector2 center=new Vector2(area.center.x,-area.center.y);
        if(item.center!=center)
        {
            item.center=center;
            rect.anchoredPosition=center;
        }
        if(item.size!=area.size)
        {
            item.size=area.size;
            if(item.graphic is RawImage)rect.localScale=new Vector3(area.width,area.height,1);
            else rect.sizeDelta=item.size;
        }
        if(item.degrees!=degrees)
        {
            item.degrees=degrees;
            rect.localRotation=degrees==0?Quaternion.identity:Quaternion.Euler(0,0,-degrees);
        }
        return item;
    }
    void Picture(Texture texture,float x,float y,float w,float h,bool cover=false)
    {
        var image=Element(inkPool,ref inkUsed,new Rect(x,y,w,h)).graphic;
        image.color=Color.white;
        if(!ReferenceEquals(image.texture,texture))image.texture=texture;
        float ratio=cover?(texture.width*h)/(texture.height*w):1;
        float u=ratio>1?1/ratio:1,v=ratio<1?ratio:1;
        image.uvRect=new Rect(.5f-.5f*u,.5f-.5f*v,u,v);
    }
    void Bar(float x,float y,float w,float h,Color c,float degrees=0)
    {
        // RawImage packs the tint into an 8-bit vertex colour. Skip the
        // transparent tail of a full-screen damage flash before it is drawn.
        if(w<=0||h<=0||(c.a<1f/255f&&((Color32)c).a==0))return;
        var image=Element(inkPool,ref inkUsed,new Rect(x,y,w,h),degrees).graphic;
        image.color=c;
        if(!ReferenceEquals(image.texture,whiteInk))
        {
            image.texture=whiteInk;
            image.uvRect=new Rect(0,0,1,1);
        }
    }
    void Label(float x,float y,float w,float h,string value,int size,Color c,
               TextAnchor alignment=TextAnchor.MiddleCenter,Font face=null)
    {
        if(string.IsNullOrEmpty(value))return;
        var item=Element(typePool,ref textUsed,new Rect(x,y,w,h));
        Text line=item.graphic;
        line.alignment=alignment;
        line.color=c;
        // preferredWidth runs a separate text generator. Moving or fading a
        // cue does not affect its fit. Retain the fitted font size, including
        // Korean fallback glyphs, until the text or its metrics change.
        Font font=face!=null?face:ui;
        if(item.requestedSize==size&&item.measuredScale==uiScale&&item.measuredWidth==w
            &&ReferenceEquals(line.font,font)&&line.text==value)return;
        line.font=font;
        line.fontSize=size;
        line.text=value;
        float span=line.preferredWidth;
        if(span>w-1)line.fontSize=Mathf.Max(11,Mathf.FloorToInt(size*(w-1)/span));
        item.requestedSize=size;
        item.measuredWidth=w;
        item.measuredScale=uiScale;
    }
}

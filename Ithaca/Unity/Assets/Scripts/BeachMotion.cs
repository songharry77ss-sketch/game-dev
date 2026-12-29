using System.Collections.Generic;
using UnityEngine;

/// <summary>Owns procedural assets for one scene. The sea and all particle motion run on the GPU.</summary>
public sealed class BeachMotion : MonoBehaviour
{
    readonly List<Object> owned = new List<Object>(40);
    Light wreck, jetty;

    public T Keep<T>(T item) where T : Object
    {
        owned.Add(item);
        return item;
    }

    public void Lamps(Light nearWreck, Light nearJetty)
    {
        wreck = nearWreck;
        jetty = nearJetty;
    }

    void Update()
    {
        float t = Time.time;
        if (wreck != null) wreck.intensity = 5.12f + .31f*Mathf.Sin(11.6f*t) + .36f*Mathf.Sin(19.4f*t);
        if (jetty != null) jetty.intensity = 4.85f + .33f*Mathf.Sin(13.5f*t) + .21f*Mathf.Sin(22.1f*t);
    }

    void OnDestroy()
    {
        foreach (var item in owned) if (item != null) Destroy(item);
        owned.Clear();
    }
}

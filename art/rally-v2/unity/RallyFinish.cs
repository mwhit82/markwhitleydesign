// Place in Assets/Editor in a built-in pipeline Unity project.
using System.IO;
using UnityEngine;
using UnityEditor;
public static class RallyFinish {
    public static void Render() {
        string output = System.Environment.GetEnvironmentVariable("RALLY_OUT");
        var shader = Shader.Find("Hidden/PocketRally/Season");
        if (!shader || !shader.isSupported || ShaderUtil.ShaderHasError(shader))
            throw new System.Exception("Season shader unavailable");
        var mat = new Material(shader);
        int season=0;
        foreach (var key in new[]{"spring","summer","autumn","winter"}) {
            var src = new Texture2D(2,2,TextureFormat.RGBA32,false,true);
            if(!src.LoadImage(File.ReadAllBytes("/private/tmp/"+key+"-plate.png"))) throw new IOException(key);
            src.wrapMode = TextureWrapMode.Clamp;
            var target=RenderTexture.GetTemporary(src.width,src.height,0,RenderTextureFormat.ARGB32,RenderTextureReadWrite.Linear);
            mat.SetFloat("_Season",season++);
            GL.sRGBWrite=false;
            Graphics.Blit(src,target,mat);
            RenderTexture.active=target;
            var image=new Texture2D(src.width,src.height,TextureFormat.RGB24,false,true);
            image.ReadPixels(new Rect(0,0,src.width,src.height),0,0);
            image.Apply();
            File.WriteAllBytes(Path.Combine(output,key+".png"),image.EncodeToPNG());
            Debug.Log("Rendered "+key+" "+image.width+" x "+image.height);
            RenderTexture.active=null;
            RenderTexture.ReleaseTemporary(target);
            Object.DestroyImmediate(src);
            Object.DestroyImmediate(image);
        }
        Object.DestroyImmediate(mat);
    }
}

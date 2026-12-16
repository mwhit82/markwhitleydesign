Shader "Hidden/PocketRally/Season" {
 Properties { _MainTex("Cycles lighting",2D)="white"{} }
 SubShader { Cull Off ZWrite Off ZTest Always
 Pass {
 CGPROGRAM
 #pragma vertex vert_img
 #pragma fragment frag
 #pragma target 3.5
 #include "UnityCG.cginc"
 sampler2D _MainTex;
 float _Season;
 float hash21(float2 p) {
   float3 p3=frac(p.xyx*float3(.1031,.1030,.0973));
   p3+=dot(p3,p3.yzx+33.33);
   return frac((p3.x+p3.y)*p3.z);
 }
 float particles(float2 uv,float n,float size,float limit) {
   float2 q=uv*float2(1.778,1)*n;
   float2 k=floor(q);
   float2 pos=float2(hash21(k),hash21(k+23.71));
   float2 d=frac(q)-lerp(.12,.88,pos);
   if(_Season==0) d=float2(d.x+d.y*.2,d.y*.15);
   if(_Season==2) d=float2(d.x+d.y*.6,d.y*.63);
   return (1-smoothstep(.001,size*lerp(.3,1,pos.x),length(d)))*step(limit,hash21(k+3.4));
 }
 float field(float2 p) {
   float2 f=frac(p),q=floor(p);
   f=f*f*(3-2*f);
   return lerp(lerp(hash21(q),hash21(q+float2(1,0)),f.x),
      lerp(hash21(q+float2(0,1)),hash21(q+1),f.x),f.y);
 }
 float4 frag(v2f_img i):SV_Target {
   float2 uv=i.uv;
   float2 delta=uv-float2(.5,.52);
   float3 sharp=tex2D(_MainTex,uv).rgb;
   float radius=smoothstep(.23,.59,abs(delta.y));
   float3 focus=0, bloom=0;
   for (int j=0;j<24;j++) {
      float a=j*2.399963;
      float2 v=float2(.5625*cos(a),sin(a))*sqrt((j+.5)/24.);
      focus+=tex2D(_MainTex,uv+v*(.00017+.0045*radius)).rgb;
      float3 glow=tex2D(_MainTex,uv+v*.012).rgb;
      bloom+=max(0,glow-.79);
   }
   float3 c=lerp(sharp,focus/24,saturate(radius*1.7));
   c+=bloom/24*.28;
   float grey=dot(c,float3(.21,.72,.07));
   c=lerp(grey.xxx,c,1.085);
   c=(c-.43)*1.08+.43;
   c*=1-.38*dot(delta,delta);
   c+=float3(.018,.025,.04)*(1-grey);
   float fog=field(uv*22)*.49+field(uv*49)*.28+field(uv*114)*.14+field(uv*219)*.09;
   if(_Season==1 || _Season==3) {
     float t=.32-uv.y;
     float trail=abs(uv.x-.55-t*.43);
     float opacity=smoothstep(-.012,.17,t)*(1-smoothstep(.03,.13+t*.38,trail));
     float3 dust=_Season==1?float3(.91,.66,.402):float3(.95,.98,1);
     c=lerp(c,dust,opacity*smoothstep(.22,.83,fog));
   }
   if(_Season==0 && sharp.b>sharp.r && abs(sharp.r-.36)<.04 && abs(sharp.g-.41)<.05) {
     float waves=field(uv*float2(82,291));
     c=lerp(c,float3(.69,.78,.84),.48*waves+.32*fog);
   }
   if(_Season==3) c+=float3(.83,.92,1)*(particles(uv,31,.058,.52)*.43+particles(uv,10,.067,.76)*.37);
   if(_Season==0) c+=particles(uv,18,.029,.62)*.16;
   if(_Season==2) c=lerp(c,float3(.98,.44,.05),particles(uv,9,.044,.79)*.71);
   c+=(hash21(floor(uv*float2(3840,2160)))-.5)*.012;
   return float4(saturate(c),1);
 }
 ENDCG
 }
 }
}

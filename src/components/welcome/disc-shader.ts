export const VERTEX = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

export const TRACKS = 5;

export const FRAGMENT = `#version 300 es
precision highp float;
out vec4 ink;
uniform vec2 S;
uniform vec2 P;
uniform float R,A,B,W;
uniform float T,G,H,Q;
uniform vec3 C[${TRACKS}];
uniform float K[${TRACKS}];
uniform float L[${TRACKS}];
uniform float D[${TRACKS}];
uniform sampler2D N;
const float F=2.6,PI=3.14159265;

float dot2(vec2 v){return dot(v,v);}
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h(vec2(i,7.)),h(vec2(i+1.,7.)),f);}
float n2(vec2 p,float wrap){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  float a=mod(i.y,wrap),b=mod(i.y+1.,wrap);
  return mix(mix(h(vec2(i.x,a)),h(vec2(i.x+1.,a)),f.x),mix(h(vec2(i.x,b)),h(vec2(i.x+1.,b)),f.x),f.y);}
vec3 turnZ(vec3 v,float c,float s){return vec3(c*v.x-s*v.y,s*v.x+c*v.y,v.z);}
vec3 lamp(int i){float q=.75+float(i)*2.*PI/${TRACKS}.;return vec3(cos(q)*1.9,sin(q)*1.5,1.5);}

void main(){
  vec2 p=(gl_FragCoord.xy*2.-S)/S.y;
  vec3 col=vec3(.0021,.0019,.0028);
  float side=smoothstep(-S.x/S.y,S.x/S.y*.35,p.x);
  for(int i=0;i<${TRACKS};i++){
    vec2 q=P*.72+lamp(i).xy*vec2(.62,.6);
    col+=C[i]*L[i]*G*(.006+.04*side)*exp(-dot2((p-q)*vec2(.62,.8))*1.5);
  }

  float ca=cos(A),sa=sin(A),cb=cos(B),sb=sin(B);
  vec3 X=turnZ(vec3(1.,0.,0.),cb,sb),Y=turnZ(vec3(0.,ca,-sa),cb,sb),n=turnZ(vec3(0.,sa,ca),cb,sb);
  vec3 O=vec3(0.,0.,F/R),d=normalize(vec3(p-P,-F));
  float facing=dot(d,n),t=-dot(O,n)/facing;
  vec3 w=O+d*t;
  float x=dot(w,X),y=dot(w,Y),r=length(vec2(x,y));
  float e=max(fwidth(r),1e-5);
  float on=(facing<0.&&t>0.)?1.-smoothstep(1.-e*1.2,1.+e*.4,r):0.;
  float alpha=1.;
  if(facing<0.&&t>0.)col*=mix(1.,.45+.55*smoothstep(1.,1.32,r),.8);

  if(on>0.){
    vec3 V=-d,U=(x*X+y*Y)/max(r,1e-4),Tn=cross(n,U);
    float turn=atan(y,x)-W;
    float a=fract(turn/(2.*PI));
    float u=(.968-r)/(.968-.402)*${TRACKS}.;
    int k=clamp(int(floor(u)),0,${TRACKS - 1});
    float f=fract(u),inside=step(0.,u)*step(u,${TRACKS}.);
    float gap=smoothstep(0.,.045,f)*smoothstep(1.,.955,f)*inside;
    float cut=smoothstep(a-.006,a+.002,K[k]*1.01)*step(.0015,K[k])*gap;
    float hot=exp(-abs(K[k]-a)*42.)*step(.002,K[k])*step(K[k],.996)*gap;

    float loud=.35+.45*n1(r*34.+float(k)*9.)+.35*n1(r*132.);
    float lines=mix(.5,.5+.5*sin(r*1500.),1.-smoothstep(.12,.34,e*1500./(2.*PI)));
    float shimmer=n2(vec2(r*230.,a*96.),96.);
    float groove=(.5+.6*lines)*loud*(.66+.68*shimmer);

    vec3 lit=vec3(0.),gloss=vec3(0.),flat_=vec3(0.);
    float edge=smoothstep(.986,.998,r);
    vec3 ne=normalize(n+U*edge*1.5);
    for(int i=-1;i<${TRACKS};i++){
      vec3 at=i<0?vec3(-1.1,2.3,2.1):lamp(i);
      vec3 c=i<0?vec3(.86,.9,1.)*.62*G:C[i]*L[i]*G;
      vec3 l=at*1.25-w;float far=dot(l,l);l/=sqrt(far);
      float fall=4.2/(1.6+far);
      vec3 Hh=normalize(l+V);
      float th=dot(Tn,Hh),rh=dot(U,Hh),nh=max(dot(ne,Hh),0.);
      float wedge=exp(-th*th*620.)+.3*exp(-th*th*46.)+.055*exp(-th*th*5.);
      lit+=c*wedge*(.3+.7*exp(-rh*rh*3.))*fall;
      gloss+=c*(pow(nh,900.)*(i<0?.5:3.2)+pow(nh,70.)*(i<0?.05:.2)+pow(nh,14.)*.012)*fall;
      flat_+=c*max(dot(n,l),0.)*fall;
      gloss+=c*edge*pow(nh,26.)*.55*fall;
    }
    float rim=pow(1.-max(dot(n,V),0.),4.);
    vec3 own=C[k];
    float over=dot(vec2(x,y),vec2(.86,.51))-.16+A*.22;
    float sheen=exp(-pow(over/.3,2.))+.7*exp(-pow((over+.62)/.13,2.));
    gloss+=sheen*vec3(.0125,.013,.0165)*G*(.35+.65*smoothstep(1.02,.2,r));
    vec3 disc=vec3(.0014,.0013,.0018)+gloss+rim*vec3(.03,.032,.04)*G;
    vec3 tint=mix(vec3(1.),own*1.35,.62);
    vec3 track=vec3(.0024)+lit*groove*tint*1.9+own*(.006+.045*loud*groove+.022*D[k])*(.35+.65*L[k])*G+gloss*.2;
    disc=mix(disc,track,cut);
    disc+=own*hot*(1.3+.9*shimmer)+vec3(1.,.95,.88)*hot*hot*1.4;
    float wax=smoothstep(.352,.356,r)*smoothstep(.402,.398,r);
    disc=mix(disc,vec3(.006)+lit*.13+gloss*.7,wax*.8);

    float lab=1.-smoothstep(.334-e,.334+e,r);
    if(lab>0.){
      float c=cos(-W),s=sin(-W);
      vec2 q=vec2(c*x-s*y,s*x+c*y)/.334;
      vec3 paper=texture(N,vec2(.5+.5*q.x,.5-.5*q.y)).rgb;
      paper*=paper;
      paper*=.94+.1*h(floor(q*340.));
      vec3 lamps=vec3(.11)*G+flat_*.42;
      vec3 face=paper*lamps*mix(1.,.05,smoothstep(1.6,9.,R));
      face*=.55+.45*smoothstep(.33,.318,r);
      disc=mix(disc,face,lab);
    }
    disc*=1.-.75*exp(-pow((r-.341)/.006,2.));
    float hole=1.-smoothstep(.0238-e,.0238+e,r);
    disc+=vec3(.5)*G*exp(-pow((r-.0262)/.0016,2.))*(1.-hole)*(1.-smoothstep(3.,14.,R));
    float near=smoothstep(5.,24.,R);
    disc*=1.-.5*near*smoothstep(.06,.026,r);
    disc+=(flat_*.5+vec3(.05))*near*(exp(-pow((r-.0241)/.00042,2.))*1.5+.3*exp(-pow((r-.0238)/.0022,2.)))*(1.-hole);
    disc=mix(disc,vec3(.004),hole);
    alpha=1.-hole*H;
    col=mix(col,disc,on);
  }
  float words=smoothstep(-.62,.34,p.x/(S.x/S.y));
  col*=mix(1.,.09+.91*words*words*(3.-2.*words),Q);
  col=1.-exp(-col*1.75);
  col=pow(col,vec3(1./2.2));
  col+=(h(gl_FragCoord.xy+fract(T)*61.)-.5)/170.;
  ink=vec4(col*alpha,alpha);
}`;

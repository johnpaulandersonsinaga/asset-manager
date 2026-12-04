import { useEffect, useRef } from "react";
import noiseUrl from "./assets/noise.png";


const VERTEX_SHADER = `
precision highp float;
attribute vec3 position;
void main() {
  gl_Position = vec4( position, 1.0 );
}
`;


const FRAGMENT_SHADER = `
precision highp float;
uniform vec2 u_resolution;
uniform vec2 u_mouse;
uniform float u_time;
uniform sampler2D u_noise;

#define PI 3.141592653589793
#define TAU 6.

const float multiplier = 15.5;
const float zoomSpeed = 10.;
const int layers = 10;
const int octaves = 5;

vec2 hash2(vec2 p) {
  vec2 o = texture2D( u_noise, (p+0.5)/256.0, -100.0 ).xy;
  return o;
}

mat2 rotate2d(float _angle){
    return mat2(cos(_angle),sin(_angle),
                -sin(_angle),cos(_angle));
}

vec3 hsb2rgb( in vec3 c ){
  vec3 rgb = clamp(abs(mod(c.x*6.0+vec3(0.0,4.0,2.0),
                           6.0)-3.0)-1.0,
                   0.0,
                   1.0 );
  rgb = rgb*rgb*(3.0-2.0*rgb);
  return c.z * mix( vec3(1.0), rgb, c.y);
}

float hash(vec2 p) {
  float o = texture2D( u_noise, (p+0.5)/256.0, -100.0 ).x;
  return o;
}

float noise(vec2 uv) {
  vec2 id = floor(uv);
  vec2 subuv = fract(uv);
  vec2 u = subuv * subuv * (3. - 2. * subuv);
  float a = hash(id);
  float b = hash(id + vec2(1., 0.));
  float c = hash(id + vec2(0., 1.));
  float d = hash(id + vec2(1., 1.));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(in vec2 uv) {
  float s = .0;
  float m = .0;
  float a = .5;
  for(int i = 0; i < octaves; i++) {
    s += a * noise(uv);
    m += a;
    a *= .5;
    uv *= 2.;
  }
  return s / m;
}

vec3 domain(vec2 z){
  return vec3(hsb2rgb(vec3(atan(z.y,z.x)/TAU,1.,1.)));
}

vec3 colour(vec2 z) {
    return domain(z);
}


vec3 render(vec2 uv, float scale, vec3 colour) {
  vec2 id = floor(uv);
  vec2 subuv = fract(uv);
  vec2 rand = hash2(id);
  float bokeh = abs(scale) * 1.;
  float particle = 0.;
  if(length(rand) > 1.3) {
    vec2 pos = subuv-.5;
    float field = length(pos);
    particle = smoothstep(.3, 0., field);
    particle += smoothstep(.4 * bokeh, 0.34 * bokeh, field);
  }
  return vec3(particle*2.);
}

vec3 renderLayer(int layer, int layers, vec2 uv, inout float opacity, vec3 colour, float n) {
  vec2 _uv = uv;



  float scale = mod((u_time + zoomSpeed / float(layers) * float(layer)) / zoomSpeed, -1.);
  uv *= 20.;
  uv *= scale*scale;
  uv = rotate2d(u_time / 10.) * uv;
  uv += vec2(25. + sin(u_time*.1)) * float(layer);

  vec3 pass = render(uv * multiplier, scale, colour) * .2;

  opacity = 1. + scale;
  float _opacity = opacity;

  float endOpacity = smoothstep(0., 0.4, scale * -1.);
  opacity += endOpacity;
  return pass * _opacity * endOpacity;
}

void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution.xy);
    if(u_resolution.y < u_resolution.x) {
      uv /= u_resolution.y;
    } else {
      uv /= u_resolution.x;
    }
    float n = fbm((uv + vec2(sin(u_time*.1), u_time*.1)) * 2. - 2.);
    float opacity = 1.;
    float opacity_sum = 1.;
    vec3 flakes = vec3(0.);
    for(int i = 1; i <= layers; i++) {
      flakes += renderLayer(i, layers, uv, opacity, vec3(0.), n);
      opacity_sum += opacity;
    }
    flakes /= opacity_sum;
    vec3 mist = vec3(.012, .02, .034) + vec3(.26, .36, .50) * n * n * 1.5;
    vec3 colour = mist + flakes * vec3(.92, .96, 1.) * 20.;
    gl_FragColor = vec4(clamp(colour, 0., 1.), 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

interface SnowfallRenderer {
  stop: () => void;
}


function startSnowfall(host: HTMLElement, onLost: () => void): SnowfallRenderer | null {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
  });
  if (!gl) return null;

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  host.appendChild(canvas);


  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]),
    gl.STATIC_DRAW,
  );
  const positionLoc = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(positionLoc);
  gl.vertexAttribPointer(positionLoc, 3, gl.FLOAT, false, 0, 0);

  const uTime = gl.getUniformLocation(program, "u_time");
  const uResolution = gl.getUniformLocation(program, "u_resolution");
  const uMouse = gl.getUniformLocation(program, "u_mouse");
  const uNoise = gl.getUniformLocation(program, "u_noise");
  gl.uniform2f(uMouse, 0, 0);


  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);

  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([128, 128, 128, 255]),
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.uniform1i(uNoise, 0);
  const noiseImage = new Image();
  noiseImage.onload = () => {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, noiseImage);
  };
  noiseImage.src = noiseUrl;

  const resize = () => {


    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.max(1, Math.round(window.innerWidth * ratio));
    const height = Math.max(1, Math.round(window.innerHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
    gl.uniform2f(uResolution, canvas.width, canvas.height);
  };
  resize();
  window.addEventListener("resize", resize);
  const handleLost = (e: Event) => {
    e.preventDefault();
    onLost();
  };
  canvas.addEventListener("webglcontextlost", handleLost);

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let raf = 0;
  let stopped = false;
  const frame = (delta: number) => {
    if (stopped) return;

    gl.uniform1f(uTime, -10000 + delta * 0.0005);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!reducedMotion) raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return {
    stop: () => {
      stopped = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("webglcontextlost", handleLost);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}

export function SnowfallField() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: SnowfallRenderer | null = null;
    const isActive = () => document.documentElement.classList.contains("bg-snowfall");
    const start = () => {
      renderer = startSnowfall(host, () => {

        renderer?.stop();
        renderer = null;
        window.setTimeout(sync, 50);
      });
    };
    function sync() {
      const active = isActive();
      if (active && !renderer) {
        start();
      } else if (!active && renderer) {
        renderer.stop();
        renderer = null;
      }
    }
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => {
      observer.disconnect();
      renderer?.stop();
      renderer = null;
    };
  }, []);

  return <div className="snowfall-field" aria-hidden="true" ref={hostRef} />;
}
